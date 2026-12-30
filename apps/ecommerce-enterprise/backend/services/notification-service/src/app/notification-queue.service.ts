import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as nodemailer from 'nodemailer';
import { Notification, NotificationStatus, NotificationType } from './notification.entity';
import { CrearNotificacionDto } from './dto/crear-notificacion.dto';
import { NotificationResponseDto } from './dto/notification-response.dto';
import { RedisService, EventChannels, StreamMessage } from '@project/redis';
import { ConfigService } from '@nestjs/config';
import { GmailApiProvider } from './gmail-api.provider';

const MAX_INTENTOS_NOTIFICACION = 5;
type EmailProvider = 'smtp' | 'gmail-api';

@Injectable()
export class NotificationQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationQueueService.name);
  private transporter!: nodemailer.Transporter;
  private gmailProvider!: GmailApiProvider;
  private emailProvider: EmailProvider;

  constructor(
    @InjectRepository(Notification)
    private readonly notifRepo: Repository<Notification>,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {
    this.emailProvider = this.config.get<EmailProvider>('SMTP_PROVIDER', 'smtp');
    this.initMailer();
  }

  // ─── Email Transporter ─────────────────────────────────────────────

  private initMailer() {
    if (this.emailProvider === 'gmail-api') {
      this.initGmailApi();
    } else {
      this.initSmtp();
    }
  }

  private initGmailApi() {
    const clientId = this.config.get<string>('GMAIL_CLIENT_ID', '');
    const clientSecret = this.config.get<string>('GMAIL_CLIENT_SECRET', '');
    const refreshToken = this.config.get<string>('GMAIL_REFRESH_TOKEN', '');

    if (!clientId || !clientSecret || !refreshToken) {
      this.logger.error('GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET y GMAIL_REFRESH_TOKEN son obligatorios con SMTP_PROVIDER=gmail-api');
      // Fallback a SMTP
      this.emailProvider = 'smtp';
      this.initSmtp();
      return;
    }

    this.gmailProvider = new GmailApiProvider({ clientId, clientSecret, refreshToken });
    this.logger.log('📧 Provider: Gmail API (REST/OAuth 2.0)');

    this.gmailProvider.verify().then((ok) => {
      if (ok) {
        this.logger.log('✅ Conexión Gmail API verificada (token obtenido)');
      } else {
        this.logger.warn('⚠️ No se pudo verificar conexión Gmail API');
      }
    });
  }

  private initSmtp() {
    const smtpHost = this.config.get<string>('SMTP_HOST', 'micasa.smtp.cu');
    const smtpPort = this.config.get<number>('SMTP_PORT', 25);
    const smtpUser = this.config.get<string>('SMTP_USER', '');
    const smtpPass = this.config.get<string>('SMTP_PASS', '');
    const smtpSecure = this.config.get<string>('SMTP_SECURE', '');
    const smtpTls = this.config.get<string>('SMTP_TLS', 'auto');
    const rejectUnauthorized = this.config.get<string>('SMTP_REJECT_UNAUTHORIZED') !== 'false';

    const port = Number(smtpPort);

    // Determinar modo seguro: explícito por env, o auto por puerto
    const secure =
      smtpSecure === 'true' ? true :
      smtpSecure === 'false' ? false :
      port === 465;

    // STARTTLS: requerir si puerto 587 (Gmail, Outlook, etc.) o si SMTP_TLS=starttls
    const requireTLS =
      smtpTls === 'starttls' || port === 587;

    const transportOptions: nodemailer.SendMailOptions & Record<string, any> = {
      host: smtpHost,
      port,
      secure,
      tls: {
        rejectUnauthorized,
        ...(requireTLS ? { requireTLS: true } : {}),
      },
    };

    if (smtpUser) {
      transportOptions.auth = { user: smtpUser, pass: smtpPass };
    }

    this.transporter = nodemailer.createTransport(transportOptions as any);

    const modo = secure ? 'SSL/TLS' : requireTLS ? 'STARTTLS' : 'plain';
    this.logger.log(`📧 Provider: SMTP ${smtpHost}:${smtpPort} modo=${modo} (SMTP_SECURE=${smtpSecure || 'auto'}, SMTP_TLS=${smtpTls})`);

    // Verificar conexión SMTP al arrancar (no bloquea el inicio)
    this.transporter.verify().then(() => {
      this.logger.log(`✅ Conexión SMTP verificada: ${smtpHost}:${smtpPort}`);
    }).catch((err) => {
      this.logger.warn(`⚠️ No se pudo verificar conexión SMTP ${smtpHost}:${smtpPort}: ${err.message}`);
    });
  }

  // ─── Redis Stream Subscriptions ──────────────────────────────────

  async onModuleInit() {
    // Suscribirse via Redis Streams con consumer group "notification-service"
    await this.redis.subscribeStream(
      EventChannels.PAYMENT_COMPLETED,
      'notification-service',
      (msg) => this.handlePaymentCompleted(msg),
    );

    await this.redis.subscribeStream(
      EventChannels.ORDER_PAID,
      'notification-service',
      (msg) => this.handleOrderPaid(msg),
    );

    await this.redis.subscribeStream(
      EventChannels.INVENTORY_FAILED,
      'notification-service',
      (msg) => this.handleInventoryFailed(msg),
    );

    await this.redis.subscribeStream(
      EventChannels.USER_REGISTERED,
      'notification-service',
      (msg) => this.handleUserRegistered(msg),
    );

    await this.redis.subscribeStream(
      EventChannels.USER_INVITED,
      'notification-service',
      (msg) => this.handleUserInvited(msg),
    );

    // Ciclo logístico: avisar al cliente cuando la orden se envía y se entrega.
    await this.redis.subscribeStream(
      EventChannels.ORDER_SHIPPED,
      'notification-service',
      (msg) => this.handleOrderShipped(msg),
    );

    await this.redis.subscribeStream(
      EventChannels.ORDER_DELIVERED,
      'notification-service',
      (msg) => this.handleOrderDelivered(msg),
    );

    this.logger.log('NotificationQueueService suscrito a streams Redis');
  }

  onModuleDestroy() {
    this.logger.log('NotificationQueueService limpió suscripciones');
  }

  // ─── Stream Handlers ──────────────────────────────────────────────

  private async handlePaymentCompleted(msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    this.logger.log(`Evento payment.completed recibido`);
    // El payload de payment.completed no incluye email; sin destinatario real
    // el envío al literal 'cliente' fallaría y terminaría en la DLQ.
    if (!payload.email) {
      this.logger.warn(
        `payment.completed sin email para la orden #${payload.orderId}: no se envía correo`,
      );
      return;
    }
    this.encolarNotificacion({
      tipo: 'email',
      destinatario: payload.email,
      asunto: 'Pago confirmado',
      cuerpo: `Su pago ha sido procesado exitosamente. Orden #${payload.orderId}`,
      dedupKey: `payment:${payload.orderId}:${payload.transactionId}`,
    });
  }

  private async handleOrderPaid(msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    if (payload.email) {
      this.encolarNotificacion({
        tipo: 'in_app',
        destinatario: 'admin',
        asunto: 'Orden pagada',
        cuerpo: `Orden #${payload.orderId} marcada como pagada.`,
        dedupKey: `order_paid:${payload.orderId}`,
      });
    }

    // Confirmación al cliente: un solo correo por orden (la dedupKey protege
    // contra webhooks/polling duplicados) y se respeta la preferencia del usuario.
    if (payload.email && payload.notificacionesEmail !== false) {
      this.encolarNotificacion({
        tipo: 'email',
        destinatario: payload.email,
        asunto: `Pago confirmado — orden #${payload.orderId}`,
        cuerpo: `Tu pago fue procesado exitosamente. Orden #${payload.orderId}.`,
        dedupKey: `order_paid_email:${payload.orderId}`,
      });
    }
  }

  /**
   * La orden salió hacia el cliente: se le avisa con la mensajería, el
   * número de guía y, si existe, el enlace público de rastreo.
   */
  private async handleOrderShipped(msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    if (!payload.email || payload.notificacionesEmail === false) {
      this.logger.warn(
        `order.shipped de la orden #${payload.orderId} sin email o con notificaciones desactivadas: no se envía correo`,
      );
      return;
    }

    const lineas = [
      `Hola${payload.nombre ? ` ${payload.nombre}` : ''},`,
      '',
      `Tu orden #${payload.orderId} ya fue enviada.`,
    ];
    if (payload.carrier) lineas.push(`Mensajería: ${payload.carrier}`);
    if (payload.trackingNumber) lineas.push(`Número de guía: ${payload.trackingNumber}`);
    if (payload.trackingUrl) lineas.push(`Rastrea tu envío: ${payload.trackingUrl}`);
    lineas.push('', 'Gracias por tu compra.');

    this.encolarNotificacion({
      tipo: 'email',
      destinatario: payload.email,
      asunto: `Tu orden #${payload.orderId} fue enviada`,
      cuerpo: lineas.join('\n'),
      dedupKey: `order_shipped:${payload.orderId}`,
    });
  }

  /** La orden fue entregada al cliente: cierre del ciclo con enlace al pedido. */
  private async handleOrderDelivered(msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    if (!payload.email || payload.notificacionesEmail === false) {
      this.logger.warn(
        `order.delivered de la orden #${payload.orderId} sin email o con notificaciones desactivadas: no se envía correo`,
      );
      return;
    }

    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:4200');
    this.encolarNotificacion({
      tipo: 'email',
      destinatario: payload.email,
      asunto: `Tu orden #${payload.orderId} fue entregada`,
      cuerpo: [
        `Hola${payload.nombre ? ` ${payload.nombre}` : ''},`,
        '',
        `Tu orden #${payload.orderId} fue entregada correctamente.`,
        `Puedes ver el detalle en: ${frontendUrl}/orders/${payload.orderId}`,
        '',
        'Gracias por tu compra.',
      ].join('\n'),
      dedupKey: `order_delivered:${payload.orderId}`,
    });
  }

  private async handleInventoryFailed(msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    this.encolarNotificacion({
      tipo: 'in_app',
      destinatario: 'admin',
      asunto: 'Inventario insuficiente',
      cuerpo: `No hay stock suficiente para completar la orden #${payload.orderId}. ${payload.error ?? ''}`,
    });
  }

  private async handleUserRegistered(msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    this.logger.log(`Evento user.registered recibido para ${payload.email}`);

    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:4200');
    const verifyUrl = `${frontendUrl}/auth/verify?token=${payload.activationToken}`;

    this.encolarNotificacion({
      tipo: 'email',
      destinatario: payload.email,
      asunto: 'Verifica tu cuenta',
      cuerpo: `Hola ${payload.nombre},\n\nGracias por registrarte. Para activar tu cuenta, haz clic en el siguiente enlace:\n\n${verifyUrl}\n\nSi no creaste esta cuenta, ignora este email.`,
      dedupKey: `user_registered:${payload.userId}:${payload.activationToken}`,
    });
  }

  /**
   * Invitación al panel de administración: el usuario invitado recibe un enlace
   * para definir su propia contraseña (no la elige el administrador).
   */
  private async handleUserInvited(msg: StreamMessage): Promise<void> {
    const payload = JSON.parse(msg.payload);
    this.logger.log(`Evento user.invited recibido para ${payload.email}`);

    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:4200');
    const invitacionUrl = `${frontendUrl}/invitacion?token=${payload.activationToken}`;

    this.encolarNotificacion({
      tipo: 'email',
      destinatario: payload.email,
      asunto: 'Invitación al panel de administración',
      cuerpo: `Hola ${payload.nombre},\n\nHas sido invitado al panel de administración${payload.rol ? ` con el rol "${payload.rol}"` : ''}.\n\nPara activar tu cuenta y definir tu contraseña, haz clic en el siguiente enlace:\n\n${invitacionUrl}\n\nEl enlace caduca en 72 horas. Si no esperabas esta invitación, ignora este email.`,
      dedupKey: `user_invited:${payload.userId}:${payload.activationToken}`,
    });
  }

  // ─── Encolar ────────────────────────────────────────────────────────

  async encolarNotificacion(dto: CrearNotificacionDto): Promise<NotificationResponseDto> {
    if (dto.dedupKey) {
      const existing = await this.notifRepo.findOneBy({ dedupKey: dto.dedupKey });
      if (existing) {
        this.logger.warn(`Notificación con dedupKey=${dto.dedupKey} ya existe (${existing.id}), se ignora`);
        return this.toResponse(existing);
      }
    }

    const notif = this.notifRepo.create({
      tipo: dto.tipo,
      destinatario: dto.destinatario,
      asunto: dto.asunto,
      cuerpo: dto.cuerpo,
      status: 'pending',
      intentos: 0,
      dedupKey: dto.dedupKey ?? null,
    });
    await this.notifRepo.save(notif);
    this.logger.log(`Notificación ${notif.id} encolada: ${notif.asunto}`);
    return this.toResponse(notif);
  }

  // ─── Procesar pendientes (cron cada 30s) ───────────────────────────

  @Cron('*/30 * * * * *')
  async procesarPendientes(): Promise<number> {
    const pendientes = await this.notifRepo.findBy({ status: 'pending' });
    if (!pendientes.length) return 0;

    let procesadas = 0;
    for (const notif of pendientes) {
      try {
        await this.enviarNotificacion(notif);
        notif.status = 'sent' as NotificationStatus;
        notif.enviadoEn = new Date();
        procesadas++;
      } catch (error: any) {
        notif.intentos++;
        notif.error = String(error.message ?? error);

        if (notif.intentos >= MAX_INTENTOS_NOTIFICACION) {
          notif.status = 'dead_lettered' as NotificationStatus;
          notif.deadLetteredEn = new Date();
          this.logger.error(
            `Notificación ${notif.id} movida a DLQ tras ${MAX_INTENTOS_NOTIFICACION} intentos fallidos`,
          );
        } else {
          notif.status = 'failed' as NotificationStatus;
          this.logger.warn(
            `Error enviando notificación ${notif.id} (intento ${notif.intentos}/${MAX_INTENTOS_NOTIFICACION}): ${notif.error}`,
          );
        }
      }
      await this.notifRepo.save(notif);
    }

    if (procesadas > 0) {
      this.logger.log(`Procesadas ${procesadas} notificaciones`);
    }
    return procesadas;
  }

  // ─── Reintentar notificaciones fallidas (cron cada 2 min) ─────────

  @Cron('0 */2 * * * *')
  async reintentarFallidas(): Promise<number> {
    const fallidas = await this.notifRepo.findBy({ status: 'failed' });
    if (!fallidas.length) return 0;

    let reencoladas = 0;
    for (const notif of fallidas) {
      if (notif.intentos >= MAX_INTENTOS_NOTIFICACION) {
        notif.status = 'dead_lettered' as NotificationStatus;
        notif.deadLetteredEn = new Date();
        await this.notifRepo.save(notif);
        this.logger.error(`Notificación ${notif.id} movida a DLQ (agotados reintentos)`);
        continue;
      }
      notif.status = 'pending' as NotificationStatus;
      await this.notifRepo.save(notif);
      reencoladas++;
    }

    if (reencoladas > 0) {
      this.logger.log(`Reencoladas ${reencoladas} notificaciones fallidas para reintento`);
    }
    return reencoladas;
  }

  // ─── Envío real ────────────────────────────────────────────────────

  private async enviarNotificacion(notif: Notification): Promise<void> {
    switch (notif.tipo) {
      case 'email':
        await this.enviarEmail(notif);
        break;
      case 'in_app':
        this.logger.log(`[IN_APP] a=${notif.destinatario} asunto="${notif.asunto}" cuerpo="${notif.cuerpo}"`);
        break;
      case 'push':
        this.logger.log(`[PUSH] a=${notif.destinatario} asunto="${notif.asunto}"`);
        break;
      case 'sms':
        this.logger.log(`[SMS] a=${notif.destinatario} cuerpo="${notif.cuerpo}"`);
        break;
      default:
        this.logger.warn(`Tipo de notificación no soportado: ${notif.tipo}`);
    }
  }

  private async enviarEmail(notif: Notification): Promise<void> {
    const smtpFrom = this.config.get<string>('SMTP_FROM', 'alexis@tienda.com');

    if (this.emailProvider === 'gmail-api') {
      const result = await this.gmailProvider.send({
        from: smtpFrom,
        to: notif.destinatario,
        subject: notif.asunto,
        text: notif.cuerpo,
      });
      if (!result.success) {
        throw new Error((result as { success: false; error: string }).error);
      }
    } else {
      await this.transporter.sendMail({
        from: smtpFrom,
        to: notif.destinatario,
        subject: notif.asunto,
        text: notif.cuerpo,
      });
    }

    this.logger.log(`[EMAIL] enviado a=${notif.destinatario} asunto="${notif.asunto}" provider=${this.emailProvider}`);
  }

  // ─── Consultas ──────────────────────────────────────────────────────

  async findAll(status?: NotificationStatus): Promise<NotificationResponseDto[]> {
    const where = status ? { status } : {};
    const items = await this.notifRepo.find({ where, order: { creadoEn: 'DESC' } });
    return items.map((n) => this.toResponse(n));
  }

  async findById(id: string): Promise<NotificationResponseDto | null> {
    const notif = await this.notifRepo.findOneBy({ id });
    return notif ? this.toResponse(notif) : null;
  }

  // ─── Dead Letter Queue ─────────────────────────────────────────────

  async obtenerDeadLettered(): Promise<NotificationResponseDto[]> {
    const items = await this.notifRepo.find({
      where: { status: 'dead_lettered' },
      order: { deadLetteredEn: 'DESC' },
    });
    return items.map((n) => this.toResponse(n));
  }

  async reintentarDeadLettered(id: string): Promise<boolean> {
    const notif = await this.notifRepo.findOneBy({ id });
    if (!notif || notif.status !== 'dead_lettered') return false;

    notif.status = 'pending' as NotificationStatus;
    notif.intentos = 0;
    notif.error = undefined;
    notif.deadLetteredEn = undefined;
    await this.notifRepo.save(notif);
    this.logger.log(`Notificación ${id} reencolada desde DLQ`);
    return true;
  }

  // ─── Cleanup: eliminar notificaciones enviadas > 7 días ────────────

  @Cron('0 3 * * *')
  async cleanupOldNotifications(): Promise<void> {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const result = await this.notifRepo
      .createQueryBuilder()
      .delete()
      .where('status IN (:...statuses)', { statuses: ['sent'] })
      .andWhere('enviadoEn < :date', { date: sevenDaysAgo })
      .execute();
    if (result.affected && result.affected > 0) {
      this.logger.log(`Cleanup: eliminadas ${result.affected} notificaciones antiguas`);
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const dlqResult = await this.notifRepo
      .createQueryBuilder()
      .delete()
      .where('status = :dlqStatus', { dlqStatus: 'dead_lettered' })
      .andWhere('deadLetteredEn < :date', { date: thirtyDaysAgo })
      .execute();
    if (dlqResult.affected && dlqResult.affected > 0) {
      this.logger.log(`Cleanup DLQ: eliminadas ${dlqResult.affected} notificaciones dead_lettered > 30 días`);
    }
  }

  // ─── Mapper ─────────────────────────────────────────────────────────

  private toResponse(n: Notification): NotificationResponseDto {
    return {
      id: n.id,
      tipo: n.tipo,
      destinatario: n.destinatario,
      asunto: n.asunto,
      cuerpo: n.cuerpo,
      status: n.status,
      intentos: n.intentos,
      creadoEn: n.creadoEn,
      enviadoEn: n.enviadoEn,
      error: n.error,
      deadLetteredEn: n.deadLetteredEn,
    };
  }
}
