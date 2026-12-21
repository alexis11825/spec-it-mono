import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

const ALLOWED_HOSTS = [
  'localhost',
  '127.0.0.1',
  'odoo.al4.lat',
  'al4.lat',
  'unsplash.com',
];

function isAllowedUrl(url: string): boolean {
  if (url.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(url);
    return ALLOWED_HOSTS.some(host =>
      parsed.hostname === host || parsed.hostname.endsWith(`.${host}`)
    );
  } catch {
    return false;
  }
}

const blobUrlCache = new Map<string, SafeUrl>();

function dataUriToSafeUrl(dataUri: string, sanitizer: DomSanitizer): SafeUrl {
  const cached = blobUrlCache.get(dataUri);
  if (cached) return cached;

  try {
    const match = dataUri.match(/^data:image\/([a-z+]+);base64,(.+)$/i);
    if (!match) return sanitizer.bypassSecurityTrustUrl('');

    const mime = `image/${match[1]}`;
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    const blobUrl = URL.createObjectURL(blob);
    const safe = sanitizer.bypassSecurityTrustUrl(blobUrl);
    blobUrlCache.set(dataUri, safe);
    return safe;
  } catch {
    return sanitizer.bypassSecurityTrustUrl('');
  }
}

@Pipe({
  name: 'safeUrl',
  standalone: true,
})
export class SafeUrlPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(url: string | null | undefined): SafeUrl | null {
    if (!url) return null;
    if (!isAllowedUrl(url)) return null;

    if (url.startsWith('data:image/')) {
      return dataUriToSafeUrl(url, this.sanitizer);
    }

    return this.sanitizer.bypassSecurityTrustUrl(url);
  }
}
