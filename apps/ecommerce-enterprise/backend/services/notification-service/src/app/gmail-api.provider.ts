import { Logger } from '@nestjs/common';
import * as https from 'https';
import * as http from 'http';

export interface EmailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface GmailApiConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  accessToken?: string;
}

export type SendResult = { success: true; messageId?: string } | { success: false; error: string };

/**
 * Envía emails usando la Gmail API (REST + OAuth 2.0).
 * No requiere dependencias adicionales — usa https nativo de Node.js.
 *
 * Variables de entorno necesarias:
 * - GMAIL_CLIENT_ID: OAuth 2.0 Client ID
 * - GMAIL_CLIENT_SECRET: OAuth 2.0 Client Secret
 * - GMAIL_REFRESH_TOKEN: OAuth 2.0 Refresh Token
 * - GMAIL_FROM (opcional): email remitente (default: el de la cuenta)
 */
export class GmailApiProvider {
  private readonly logger = new Logger(GmailApiProvider.name);
  private cachedAccessToken: string | null = null;
  private tokenExpiresAt = 0;

  constructor(private readonly config: GmailApiConfig) {
    this.logger.log('Gmail API provider inicializado');
  }

  async send(msg: EmailMessage): Promise<SendResult> {
    try {
      const accessToken = await this.getAccessToken();
      const raw = this.encodeEmail(msg);
      const messageId = await this.postMessage(accessToken, raw);
      this.logger.log(`[GMAIL_API] enviado a=${msg.to} asunto="${msg.subject}" id=${messageId}`);
      return { success: true, messageId };
    } catch (err: any) {
      const errorMsg = err.message ?? String(err);
      this.logger.error(`[GMAIL_API] error enviando a ${msg.to}: ${errorMsg}`);
      return { success: false, error: errorMsg };
    }
  }

  async verify(): Promise<boolean> {
    try {
      const token = await this.getAccessToken();
      return !!token;
    } catch {
      return false;
    }
  }

  // ─── OAuth 2.0: Refresh Access Token ─────────────────────────────

  private async getAccessToken(): Promise<string> {
    if (this.cachedAccessToken && Date.now() < this.tokenExpiresAt) {
      return this.cachedAccessToken;
    }

    const body = new URLSearchParams({
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      refresh_token: this.config.refreshToken,
      grant_type: 'refresh_token',
    }).toString();

    const response = await this.httpsRequest({
      hostname: 'oauth2.googleapis.com',
      path: '/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
      },
    }, body);

    const data = JSON.parse(response);
    if (data.error) {
      throw new Error(`OAuth token error: ${data.error} — ${data.error_description ?? ''}`);
    }

    this.cachedAccessToken = data.access_token;
    // Expirar 60s antes del tiempo real para evitar edge cases
    this.tokenExpiresAt = Date.now() + (data.expires_in - 60) * 1000;
    this.logger.log('Access token Gmail API renovado');
    return this.cachedAccessToken;
  }

  // ─── Gmail API: Send Message ────────────────────────────────────

  private async postMessage(accessToken: string, raw: string): Promise<string> {
    const payload = JSON.stringify({ raw });

    const response = await this.httpsRequest({
      hostname: 'gmail.googleapis.com',
      path: '/gmail/v1/users/me/messages/send',
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
    }, payload);

    const data = JSON.parse(response);
    if (data.error) {
      throw new Error(`Gmail API error: ${data.error.code} — ${data.error.message}`);
    }
    return data.id;
  }

  // ─── Encode email to base64url (RFC 2822) ────────────────────────

  private encodeEmail(msg: EmailMessage): string {
    const lines: string[] = [];
    lines.push(`From: ${msg.from}`);
    lines.push(`To: ${msg.to}`);
    lines.push(`Subject: =?utf-8?B?${Buffer.from(msg.subject).toString('base64')}?=`);
    lines.push('MIME-Version: 1.0');
    lines.push('Content-Type: text/plain; charset=utf-8');
    lines.push('Content-Transfer-Encoding: 7bit');
    lines.push('');
    lines.push(msg.text);

    const email = lines.join('\r\n');
    return Buffer.from(email).toString('base64url');
  }

  // ─── HTTPS request helper (zero dependencies) ────────────────────

  private httpsRequest(options: https.RequestOptions, body?: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const req = https.request(options, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const response = Buffer.concat(chunks).toString('utf-8');
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${response}`));
          } else {
            resolve(response);
          }
        });
      });
      req.on('error', reject);
      req.setTimeout(30000, () => {
        req.destroy();
        reject(new Error('Request timeout (30s)'));
      });
      if (body) req.write(body);
      req.end();
    });
  }
}
