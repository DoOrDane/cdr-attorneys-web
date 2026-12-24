import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

export interface SeoConfig {
  title: string;
  description: string;
  path?: string;
  type?: 'website' | 'article';
  robots?: string;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  update(config: SeoConfig): void {
    this.title.setTitle(config.title);
    this.meta.updateTag({ name: 'description', content: config.description });
    this.meta.updateTag({ name: 'robots', content: config.robots ?? 'index, follow' });

    this.meta.updateTag({ property: 'og:title', content: config.title });
    this.meta.updateTag({ property: 'og:description', content: config.description });
    this.meta.updateTag({ property: 'og:type', content: config.type ?? 'website' });

    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://deroseattorneys.co.za';
    const url = `${origin}${config.path ?? (typeof window !== 'undefined' ? window.location.pathname : '/')}`;
    this.meta.updateTag({ property: 'og:url', content: url });

    this.meta.updateTag({ name: 'twitter:title', content: config.title });
    this.meta.updateTag({ name: 'twitter:description', content: config.description });

    if (typeof document !== 'undefined') {
      let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.appendChild(link);
      }
      link.href = url;

      const existingLd = document.getElementById('dynamic-jsonld');
      if (config.jsonLd) {
        const script = existingLd ?? document.createElement('script');
        script.id = 'dynamic-jsonld';
        script.setAttribute('type', 'application/ld+json');
        script.textContent = JSON.stringify(config.jsonLd);
        if (!existingLd) document.head.appendChild(script);
      } else if (existingLd) {
        existingLd.remove();
      }
    }
  }
}
