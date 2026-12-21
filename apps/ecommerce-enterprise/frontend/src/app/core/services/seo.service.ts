import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Title, Meta } from '@angular/platform-browser';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { TranslationService } from '../i18n';

const DEFAULT_TITLE = 'E-Commerce Enterprise';
const BASE_URL = 'https://specit.cu';

export interface SeoData {
  title: string;
  description?: string;
  url?: string;
  image?: string;
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly t = inject(TranslationService);

  constructor() {
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
    ).subscribe(() => {
      this.meta.updateTag({ property: 'og:url', content: `${BASE_URL}${this.router.url}` });
    });
  }

  set(data: SeoData): void {
    const fullTitle = data.title ? `${data.title} — ${DEFAULT_TITLE}` : DEFAULT_TITLE;
    this.title.setTitle(fullTitle);

    const description = data.description || this.t.translate('seo.defaultDescription');
    this.meta.updateTag({ name: 'description', content: description });

    this.meta.updateTag({ property: 'og:title', content: fullTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:type', content: 'website' });

    if (data.image) {
      this.meta.updateTag({ property: 'og:image', content: data.image });
    }

    if (data.url) {
      this.meta.updateTag({ property: 'og:url', content: data.url });
    }

    this.meta.updateTag({ property: 'og:site_name', content: DEFAULT_TITLE });

    if (this.isBrowser) {
      this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
      this.meta.updateTag({ name: 'twitter:title', content: fullTitle });
      this.meta.updateTag({ name: 'twitter:description', content: description });
    }
  }
}
