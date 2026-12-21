/**
 * Script de prueba SMTP — verifica que Nodemailer puede enviar emails
 * a través de micasa.smtp.cu:25
 *
 * Uso: npx ts-node scripts/test-smtp.ts [email_destino]
 */
import * as nodemailer from 'nodemailer';

async function main() {
  const destinatario = process.argv[2] || 'barbaro@tienda.com';
  const smtpHost = process.env.SMTP_HOST || 'micasa.smtp.cu';
  const smtpPort = Number(process.env.SMTP_PORT) || 25;
  const smtpUser = process.env.SMTP_USER || '';
  const smtpPass = process.env.SMTP_PASS || '';
  const smtpFrom = process.env.SMTP_FROM || 'noreply@micasa.smtp.cu';

  console.log('━━━ Prueba SMTP ━━━');
  console.log(`Host:     ${smtpHost}:${smtpPort}`);
  console.log(`From:     ${smtpFrom}`);
  console.log(`To:       ${destinatario}`);
  console.log(`Auth:     ${smtpUser ? smtpUser + ':****' : '(sin autenticación)'}`);
  console.log(`Secure:   ${smtpPort === 465}`);
  console.log();

  // 1. Probar conexión SMTP pura (sin Nodemailer)
  console.log('[1/4] Probando conexión TCP...');
  const net = await import('net');
  await new Promise<void>((resolve, reject) => {
    const socket = net.createConnection(smtpPort, smtpHost, () => {
      console.log('  ✅ Conexión TCP establecida');
      socket.destroy();
      resolve();
    });
    socket.setTimeout(5000);
    socket.on('timeout', () => {
      console.log('  ❌ Timeout conectando al servidor SMTP');
      socket.destroy();
      reject(new Error('TCP timeout'));
    });
    socket.on('error', (err) => {
      console.log(`  ❌ Error TCP: ${err.message}`);
      reject(err);
    });
  });

  // 2. Leer banner SMTP
  console.log('\n[2/4] Leyendo banner SMTP...');
  await new Promise<void>((resolve, reject) => {
    const socket = net.createConnection(smtpPort, smtpHost, () => {});
    let banner = '';
    socket.setTimeout(10000);
    socket.on('data', (data) => {
      banner += data.toString();
      console.log(`  Banner: ${banner.trim()}`);
      socket.destroy();
      resolve();
    });
    socket.on('timeout', () => {
      console.log('  ⚠️  No se recibió banner (timeout)');
      socket.destroy();
      resolve(); // no fatal
    });
    socket.on('error', (err) => {
      console.log(`  ❌ Error: ${err.message}`);
      reject(err);
    });
  });

  // 3. Verificar transport con Nodemailer
  console.log('\n[3/4] Verificando transporte Nodemailer...');
  const transportOptions: Record<string, any> = {
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    tls: {
      rejectUnauthorized: process.env.SMTP_REJECT_UNAUTHORIZED !== 'false',
    },
    logger: true,
    debug: true,
  };

  if (smtpUser) {
    transportOptions.auth = { user: smtpUser, pass: smtpPass };
  }

  const transporter = nodemailer.createTransport(transportOptions);

  try {
    await transporter.verify();
    console.log('  ✅ Transporte verificado correctamente');
  } catch (err: any) {
    console.log(`  ❌ Error verificando transporte: ${err.message}`);
    console.log('\n  Diagnóstico:');
    if (err.message.includes('ECONNREFUSED')) {
      console.log('  → El servidor rechazó la conexión. ¿Está corriendo el servicio SMTP?');
    } else if (err.message.includes('ETIMEDOUT') || err.message.includes('timeout')) {
      console.log('  → Timeout. Posible firewall bloqueando el puerto 25.');
    } else if (err.message.includes('authentication') || err.message.includes('auth')) {
      console.log('  → El servidor requiere autenticación. Configure SMTP_USER y SMTP_PASS.');
    } else if (err.message.includes('TLS') || err.message.includes('SSL') || err.message.includes('certificate')) {
      console.log('  → Error TLS/SSL. Intente SMTP_TLS=starttls o SMTP_REJECT_UNAUTHORIZED=false (solo desarrollo).');
    } else if (err.message.includes('EHLO') || err.message.includes('HELO')) {
      console.log('  → El servidor no aceptó el saludo EHLO/HELO.');
      console.log('  → Algunos servidores requieren que el hostname del cliente sea válido.');
    }
    process.exit(1);
  }

  // 4. Enviar email de prueba
  console.log('\n[4/4] Enviando email de prueba...');
  try {
    const info = await transporter.sendMail({
      from: smtpFrom,
      to: destinatario,
      subject: 'Prueba SMTP — ecommerce-enterprise',
      text: `Este es un email de prueba enviado desde el script test-smtp.\n\nFecha: ${new Date().toISOString()}\nServidor: ${smtpHost}:${smtpPort}`,
      html: `<h2>Prueba SMTP</h2><p>Email enviado desde <code>test-smtp.ts</code></p><p>Fecha: ${new Date().toISOString()}</p><p>Servidor: ${smtpHost}:${smtpPort}</p>`,
    });

    console.log('  ✅ Email enviado correctamente');
    console.log(`  Message-ID: ${info.messageId}`);
    console.log(`  Response: ${info.response}`);
  } catch (err: any) {
    console.log(`  ❌ Error enviando email: ${err.message}`);
    process.exit(1);
  }

  transporter.close();
  console.log('\n━━━ Prueba completada ━━━');
}

main().catch((err) => {
  console.error('Error fatal:', err);
  process.exit(1);
});
