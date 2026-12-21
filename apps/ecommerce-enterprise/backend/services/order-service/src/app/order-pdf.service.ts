import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Order } from './order.entity';
import { TipoDocumentoOrden } from './order-document.entity';

@Injectable()
export class OrderPdfService {
  private readonly logger = new Logger(OrderPdfService.name);

  generarHtmlOrden(orden: Order): string {
    const fecha = orden.createdAt.toLocaleDateString('es-CU', {
      year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    const estadoMap: Record<string, string> = {
      draft: 'Borrador',
      confirmed: 'Confirmada',
      pending_verification: 'Pendiente de verificación',
      paid: 'Pagada',
      shipped: 'Enviada',
      delivered: 'Entregada',
      cancelled: 'Cancelada',
      refunded: 'Reembolsada',
    };
    const moneda = orden.currency || 'CUP';
    const formatoMoneda = (n: number) => Number(n).toLocaleString('es-CU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const redondear = (n: number) => Math.round(n * 100) / 100;

    const items = orden.items || [];
    const itemsRows = items.map(item => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #eee;">${item.nombre || `Producto #${item.productId}`}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;text-align:center;">${item.quantity}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">${formatoMoneda(Number(item.price))} ${moneda}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">${formatoMoneda(Number(item.price) * Number(item.quantity))} ${moneda}</td>
      </tr>`).join('');

    // El subtotal se deriva de las líneas para que siempre cuadre con la tabla.
    // Las órdenes antiguas lo tienen guardado en 0 (la columna se añadió después).
    const subtotal = items.length
      ? redondear(items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0))
      : Number(orden.subtotal);
    const descuento = Number(orden.discountAmount) || 0;
    const total = Number(orden.total);
    const envioGuardado = Number(orden.shippingCost) || 0;

    // En órdenes legacy el envío quedó guardado en 0 aunque el total sí lo
    // incluía; en ese caso la diferencia hasta el total se muestra como envío.
    const diferencia = redondear(total - (subtotal - descuento));
    const envio = envioGuardado > 0
      ? envioGuardado
      : !orden.freeShipping && diferencia > 0
        ? diferencia
        : 0;

    const descuentoRow = items.length && descuento > 0 ? `
      <div class="row" style="color:#e53e3e;"><span>Descuento (${orden.discountPercent}%):</span><span>-${formatoMoneda(descuento)} ${moneda}</span></div>` : '';

    const envioRow = !items.length ? '' : orden.freeShipping ? `
      <div class="row" style="color:#38a169;"><span>Envío:</span><span>GRATIS</span></div>` : envio > 0 ? `
      <div class="row"><span>Envío:</span><span>${formatoMoneda(envio)} ${moneda}</span></div>` : '';

    const direccion = orden.direccionEnvio ? `
      <p>${orden.direccionEnvio.calle || ''} ${orden.direccionEnvio.numero || ''}</p>
      ${orden.direccionEnvio.entreCalles ? `<p>Entre: ${orden.direccionEnvio.entreCalles}</p>` : ''}
      <p>${orden.direccionEnvio.municipio || ''}, ${orden.direccionEnvio.provincia || ''} ${orden.direccionEnvio.codigoPostal || ''}</p>
      <p>${orden.direccionEnvio.pais || 'Cuba'}</p>
      ${orden.direccionEnvio.nombreDestinatario ? `<p><strong>Destinatario:</strong> ${orden.direccionEnvio.nombreDestinatario}</p>` : ''}
      ${orden.direccionEnvio.telefono ? `<p><strong>Tel:</strong> ${orden.direccionEnvio.telefono}</p>` : ''}
    ` : '<p>No especificada</p>';

    const fechaLogistica = (d: Date | null) =>
      d
        ? new Date(d).toLocaleString('es-CU', {
            day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
          })
        : '';

    // Bloque de logística / etiqueta de seguimiento: solo se muestra cuando hay
    // datos de envío (tracking, mensajería, fechas de envío/entrega).
    const logistica =
      orden.trackingNumber || orden.carrier || orden.shippedAt || orden.deliveredAt
        ? `
    <div class="details" style="grid-template-columns:1fr;">
      <div class="section" style="border:1px dashed #cbd5e0;">
        <h3>Logística / Seguimiento</h3>
        ${orden.trackingNumber ? `<p><strong>N.º de tracking:</strong> ${orden.trackingNumber}</p>` : ''}
        ${orden.carrier ? `<p><strong>Mensajería:</strong> ${orden.carrier}</p>` : ''}
        ${Number(orden.shippingCost) > 0 ? `<p><strong>Costo de envío:</strong> ${formatoMoneda(Number(orden.shippingCost))} ${moneda}</p>` : ''}
        ${orden.shippedAt ? `<p><strong>Enviada el:</strong> ${fechaLogistica(orden.shippedAt)}</p>` : ''}
        ${orden.deliveredAt ? `<p><strong>Entregada el:</strong> ${fechaLogistica(orden.deliveredAt)}</p>` : ''}
      </div>
    </div>`
        : '';

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Orden #${orden.id}</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1a202c; margin: 0; padding: 20px; }
    .container { max-width: 800px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #3182ce; padding-bottom: 16px; margin-bottom: 24px; }
    .header h1 { margin: 0; font-size: 24px; color: #2d3748; }
    .header .order-info { text-align: right; }
    .header .order-info p { margin: 4px 0; color: #4a5568; font-size: 14px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; }
    .badge-paid { background: #c6f6d5; color: #22543d; }
    .badge-confirmed { background: #bee3f8; color: #2a4365; }
    .badge-draft { background: #feebc8; color: #744210; }
    .badge-cancelled { background: #fed7d7; color: #742a2a; }
    .badge-shipped { background: #e9d8fd; color: #44337a; }
    .badge-delivered { background: #c6f6e5; color: #234e52; }
    .badge-pending_verification { background: #fefcbf; color: #744210; }
    .details { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px; }
    .details .section { background: #f7fafc; padding: 16px; border-radius: 8px; }
    .details .section h3 { margin: 0 0 8px; font-size: 14px; color: #718096; text-transform: uppercase; letter-spacing: 0.05em; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    thead th { padding: 10px 8px; background: #edf2f7; text-align: left; font-size: 13px; color: #4a5568; border-bottom: 2px solid #cbd5e0; }
    thead th:nth-child(2), thead th:nth-child(3), thead th:nth-child(4) { text-align: right; }
    .totals { margin-left: auto; width: 300px; }
    .totals .row { display: flex; justify-content: space-between; padding: 6px 0; }
    .totals .row.total { border-top: 2px solid #2d3748; margin-top: 8px; padding-top: 10px; font-size: 18px; font-weight: 700; }
    .footer { margin-top: 32px; text-align: center; color: #a0aec0; font-size: 12px; border-top: 1px solid #e2e8f0; padding-top: 16px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>Spec-IT</h1>
        <p style="color:#718096;margin:4px 0 0;">Comprobante de Orden</p>
      </div>
      <div class="order-info">
        <h2 style="margin:0;font-size:20px;">Orden #${orden.id}</h2>
        <p>${fecha}</p>
        <span class="badge badge-${orden.status}">${estadoMap[orden.status] || orden.status}</span>
      </div>
    </div>

    <div class="details">
      <div class="section">
        <h3>Dirección de Envío</h3>
        ${direccion}
      </div>
      <div class="section">
        <h3>Información</h3>
        ${orden.metodoPago ? `<p><strong>Método de pago:</strong> ${orden.metodoPago}</p>` : ''}
        ${orden.couponCode ? `<p><strong>Cupón:</strong> ${orden.couponCode}</p>` : ''}
        ${orden.notas ? `<p><strong>Notas:</strong> ${orden.notas}</p>` : ''}
      </div>
    </div>
    ${logistica}

    <table>
      <thead>
        <tr><th>Producto</th><th style="text-align:right;">Cant.</th><th style="text-align:right;">Precio</th><th style="text-align:right;">Subtotal</th></tr>
      </thead>
      <tbody>
        ${itemsRows}
      </tbody>
    </table>

    <div class="totals">
      ${items.length ? `<div class="row"><span>Subtotal:</span><span>${formatoMoneda(subtotal)} ${moneda}</span></div>` : ''}
      ${descuentoRow}
      ${envioRow}
      <div class="row total"><span>Total:</span><span>${formatoMoneda(total)} ${moneda}</span></div>
    </div>

    <div class="footer">
      <p>Spec-IT — Tecnología y Accesorios</p>
      <p>soporte@specit.cu | +53 5 000 0000</p>
    </div>
  </div>
</body>
</html>`;
  }

  // ── Generación automática de documentos (papeles) ─────────────

  /**
   * Genera el HTML de un documento (papel) de la orden a partir de sus
   * propios datos. 'factura' reutiliza el recibo completo; los demás son
   * plantillas listas para imprimir y firmar.
   */
  generarHtmlDocumento(orden: Order, tipo: TipoDocumentoOrden): string {
    switch (tipo) {
      case 'factura':
        return this.generarHtmlOrden(orden);
      case 'lista_empaque':
        return this.plantillaListaEmpaque(orden);
      case 'manifiesto':
        return this.plantillaManifiesto(orden);
      case 'comprobante_entrega':
        return this.plantillaComprobanteEntrega(orden);
      default:
        throw new BadRequestException(
          "El tipo 'otro' no se puede generar automáticamente: suba el archivo manualmente",
        );
    }
  }

  /** Escapa texto libre para insertarlo de forma segura dentro del HTML. */
  private escaparHtml(valor: unknown): string {
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private estadoTexto(status: string): string {
    const estados: Record<string, string> = {
      draft: 'Borrador',
      confirmed: 'Confirmada',
      pending_verification: 'Pendiente de verificación',
      paid: 'Pagada',
      shipped: 'Enviada',
      delivered: 'Entregada',
      cancelled: 'Cancelada',
      refunded: 'Reembolsada',
      pending: 'Pendiente',
    };
    return estados[status] || status;
  }

  /**
   * Normaliza la dirección de la orden a líneas ya escapadas para las
   * plantillas: calle/número, entre calles, municipio/provincia/CP y país.
   */
  private datosDireccion(orden: Order): {
    nombre: string;
    telefono: string;
    carnet: string;
    lineas: string[];
  } {
    const d = (orden.direccionEnvio ?? {}) as Record<string, unknown>;
    const texto = (v: unknown): string => (typeof v === 'string' && v.trim() ? v.trim() : '');
    const lineas: string[] = [];
    const via = [texto(d['calle']), texto(d['numero'])].filter(Boolean).join(' ');
    if (via) lineas.push(via);
    if (texto(d['entreCalles'])) lineas.push(`Entre: ${texto(d['entreCalles'])}`);
    const ubicacion = [texto(d['municipio']), texto(d['provincia']), texto(d['codigoPostal'])]
      .filter(Boolean)
      .join(', ');
    if (ubicacion) lineas.push(ubicacion);
    if (texto(d['pais'])) lineas.push(texto(d['pais']));
    return {
      nombre: this.escaparHtml(
        texto(d['nombreDestinatario']) || texto(d['nombre']) || texto(d['recipientName']),
      ),
      telefono: this.escaparHtml(texto(d['telefono']) || texto(d['phone'])),
      carnet: this.escaparHtml(texto(d['carnetIdentidad']) || texto(d['identityCard'])),
      lineas: lineas.map(l => this.escaparHtml(l)),
    };
  }

  private totalArticulos(orden: Order): number {
    return (orden.items ?? []).reduce((suma, item) => suma + Number(item.quantity || 0), 0);
  }

  /** Bloque de firmas en dos columnas para los documentos que se firman. */
  private firmas(izquierda: string, derecha: string): string {
    return `
    <div class="firmas">
      <div class="firma"><div class="linea">${izquierda}</div></div>
      <div class="firma"><div class="linea">${derecha}</div></div>
    </div>`;
  }

  /** Envuelve el contenido común de los documentos generados (marca + orden). */
  private plantillaDocumento(titulo: string, orden: Order, contenido: string): string {
    const fecha = new Date().toLocaleString('es-CU', {
      year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${titulo} — Orden #${orden.id}</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1a202c; margin: 0; padding: 20px; }
    .container { max-width: 800px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #3182ce; padding-bottom: 16px; margin-bottom: 24px; }
    .header h1 { margin: 0; font-size: 24px; color: #2d3748; }
    .header .doc-sub { color: #718096; margin: 4px 0 0; }
    .header .order-info { text-align: right; }
    .header .order-info p { margin: 4px 0; color: #4a5568; font-size: 14px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; background: #edf2f7; color: #4a5568; }
    .section { background: #f7fafc; padding: 16px; border-radius: 8px; margin-bottom: 24px; }
    .section h3 { margin: 0 0 8px; font-size: 14px; color: #718096; text-transform: uppercase; letter-spacing: 0.05em; }
    .section p { margin: 4px 0; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    thead th { padding: 10px 8px; background: #edf2f7; text-align: left; font-size: 13px; color: #4a5568; border-bottom: 2px solid #cbd5e0; }
    tbody td { padding: 8px; border-bottom: 1px solid #eee; font-size: 14px; }
    td.c, th.c { text-align: center; }
    .firmas { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 48px; }
    .firma .linea { border-top: 1px solid #1a202c; margin-top: 56px; padding-top: 6px; font-size: 13px; color: #4a5568; text-align: center; }
    .footer { margin-top: 32px; text-align: center; color: #a0aec0; font-size: 12px; border-top: 1px solid #e2e8f0; padding-top: 16px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>Spec-IT</h1>
        <p class="doc-sub">${titulo}</p>
      </div>
      <div class="order-info">
        <h2 style="margin:0;font-size:20px;">Orden #${orden.id}</h2>
        <p>${fecha}</p>
        <span class="badge">${this.estadoTexto(orden.status)}</span>
      </div>
    </div>
    ${contenido}
    <div class="footer">
      <p>Spec-IT — Tecnología y Accesorios</p>
      <p>soporte@specit.cu | +53 5 000 0000</p>
    </div>
  </div>
</body>
</html>`;
  }

  /** Lista de empaque: qué va dentro de la caja (sin montos). */
  private plantillaListaEmpaque(orden: Order): string {
    const dir = this.datosDireccion(orden);
    const filas = (orden.items ?? [])
      .map(
        item => `
      <tr>
        <td class="c" style="width:40px;">☐</td>
        <td>${this.escaparHtml(item.nombre || `Producto #${item.productId}`)}</td>
        <td class="c">${item.quantity}</td>
      </tr>`,
      )
      .join('');
    const contenido = `
    <div class="section">
      <h3>Entregar a</h3>
      ${dir.nombre ? `<p><strong>${dir.nombre}</strong></p>` : '<p>No especificado</p>'}
      ${dir.lineas.map(l => `<p>${l}</p>`).join('')}
      ${dir.telefono ? `<p><strong>Tel:</strong> ${dir.telefono}</p>` : ''}
    </div>
    <table>
      <thead><tr><th style="width:40px;"></th><th>Producto</th><th class="c">Cant.</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
    <p style="font-size:14px;">Total de artículos: <strong>${this.totalArticulos(orden)}</strong></p>
    ${orden.notas ? `<div class="section"><h3>Notas</h3><p>${this.escaparHtml(orden.notas)}</p></div>` : ''}
    ${this.firmas('Empacado por (firma y fecha)', 'Revisado por (firma)')}`;
    return this.plantillaDocumento('Lista de empaque', orden, contenido);
  }

  /** Manifiesto de entrega de bultos (tienda → repartidor propio). */
  private plantillaManifiesto(orden: Order): string {
    const dir = this.datosDireccion(orden);
    const contenidoBulto = (orden.items ?? [])
      .map(
        item =>
          `• ${this.escaparHtml(item.nombre || `Producto #${item.productId}`)} × ${item.quantity}`,
      )
      .join('<br>');
    const contenido = `
    <div class="section">
      <h3>Remitente (tienda)</h3>
      <p><strong>Spec-IT — Tecnología y Accesorios</strong></p>
      <p>soporte@specit.cu | +53 5 000 0000</p>
      ${orden.trackingNumber ? `<p><strong>N.º de guía:</strong> ${this.escaparHtml(orden.trackingNumber)}</p>` : ''}
    </div>
    <div class="section">
      <h3>Destinatario</h3>
      ${dir.nombre ? `<p><strong>${dir.nombre}</strong></p>` : '<p>No especificado</p>'}
      ${dir.lineas.map(l => `<p>${l}</p>`).join('')}
      ${dir.telefono ? `<p><strong>Tel:</strong> ${dir.telefono}</p>` : ''}
      ${dir.carnet ? `<p><strong>Carné:</strong> ${dir.carnet}</p>` : ''}
    </div>
    <div class="section">
      <h3>Contenido del bulto</h3>
      <p>${contenidoBulto || 'No especificado'}</p>
      <p>Total de artículos: <strong>${this.totalArticulos(orden)}</strong></p>
    </div>
    ${this.firmas('Entregado por — tienda (firma y fecha)', 'Recibido por — repartidor (nombre y firma)')}`;
    return this.plantillaDocumento('Manifiesto de entrega de bultos', orden, contenido);
  }

  /** Comprobante de entrega firmado por el cliente. */
  private plantillaComprobanteEntrega(orden: Order): string {
    const dir = this.datosDireccion(orden);
    const filas = (orden.items ?? [])
      .map(
        item => `
      <tr>
        <td>${this.escaparHtml(item.nombre || `Producto #${item.productId}`)}</td>
        <td class="c">${item.quantity}</td>
      </tr>`,
      )
      .join('');
    const fechaEntrega = orden.deliveredAt
      ? new Date(orden.deliveredAt).toLocaleString('es-CU', {
          day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
        })
      : '';
    const contenido = `
    <div class="section">
      <h3>Entregado a</h3>
      ${dir.nombre ? `<p><strong>${dir.nombre}</strong></p>` : '<p>No especificado</p>'}
      ${dir.lineas.map(l => `<p>${l}</p>`).join('')}
      ${dir.telefono ? `<p><strong>Tel:</strong> ${dir.telefono}</p>` : ''}
      ${dir.carnet ? `<p><strong>Carné:</strong> ${dir.carnet}</p>` : ''}
      ${fechaEntrega ? `<p><strong>Fecha de entrega:</strong> ${fechaEntrega}</p>` : ''}
    </div>
    <table>
      <thead><tr><th>Artículo recibido</th><th class="c">Cant.</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
    <div class="section">
      <p>Declaro haber recibido los artículos de la orden #${orden.id} en buen estado y conforme a la cantidad indicada.</p>
    </div>
    ${this.firmas('Firma del cliente', 'Firma del repartidor (fecha)')}`;
    return this.plantillaDocumento('Comprobante de entrega', orden, contenido);
  }
}
