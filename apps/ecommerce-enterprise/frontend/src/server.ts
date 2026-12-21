import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import type { IncomingMessage, ServerResponse } from 'node:http';
import express from 'express';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProxyMiddleware } from 'http-proxy-middleware';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ limit: '100kb', extended: true }));

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
app.use((req, res, next) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  if (entry.count >= 100) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Demasiadas peticiones' }));
    return;
  }
  entry.count++;
  next();
});

const angularApp = new AngularNodeAppEngine();

const FALLBACK_BACKEND_URL = 'http://localhost:3000';

if (!process.env['BACKEND_URL']) {
  console.warn(
    `[SSR Proxy] BACKEND_URL no definida; usando fallback ${FALLBACK_BACKEND_URL}. ` +
      'Define BACKEND_URL en producción para evitar apuntar a localhost.',
  );
}

const BACKEND_URL = process.env['BACKEND_URL'] || FALLBACK_BACKEND_URL;

/**
 * Reverse-proxy robusto de /api al backend NestJS.
 *
 * - changeOrigin: reescribe el header Host al del backend.
 * - cookieDomainRewrite: adapta cookies cross-origin al dominio del frontend.
 * - timeout / proxyTimeout: evita hilos bloqueados por backend colgado.
 * - on.error: devuelve 502/504 al cliente en vez de colgar la conexión.
 * - on.proxyRes: propaga códigos de error del backend con logging.
 */
const apiProxy = createProxyMiddleware({
  target: BACKEND_URL,
  changeOrigin: true,
  cookieDomainRewrite: { '*': '' },
  timeout: 30_000,
  proxyTimeout: 30_000,
  on: {
    error(err: Error & { code?: string }, req: IncomingMessage, res: ServerResponse | NodeJS.Socket) {
      const isTimeout =
        err.code === 'ECONNRESET' ||
        err.code === 'ETIMEDOUT' ||
        err.code === 'ERR_SOCKET_SET_TIMEOUT';

      if ('writeHead' in res && !res.headersSent) {
        if (isTimeout) {
          res.writeHead(504, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Gateway Timeout', message: 'El backend no respondió a tiempo.' }));
          return;
        }
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Gateway', message: 'Error de conexión con el backend.' }));
      }
    },
    proxyRes(proxyRes: IncomingMessage, req: IncomingMessage) {
      const status = proxyRes.statusCode;
      if (status && status >= 500) {
        console.error(`[SSR Proxy] ${req.method} ${req.url} → ${status}`);
      }
    },
  },
});

app.use('/api', apiProxy);

/**
 * Servir archivos estáticos desde /browser con caché de 1 año.
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Manejar todas las demás rutas renderizando la aplicación Angular.
 */
app.use('/{*path}', (req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Iniciar el servidor si este módulo es el punto de entrada principal.
 * Escucha en el puerto definido por la variable de entorno PORT, o 4000 por defecto.
 */
if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, () => {
    console.log(`Servidor SSR Angular escuchando en http://localhost:${port}`);
    console.log(`[SSR Proxy] /api → ${BACKEND_URL}/api`);
  });
}

/**
 * Manejador de peticiones usado por Angular CLI y Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
