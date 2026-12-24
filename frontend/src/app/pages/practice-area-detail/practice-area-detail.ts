import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, PracticeArea } from '../../services/api.service';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-practice-area-detail',
  imports: [RouterLink],
  template: `
    @if (loading()) {
      <section class="page-hero">
        <div class="container">
          <p class="status-note">Loading legal service&hellip;</p>
        </div>
      </section>
    } @else if (error() || !area()) {
      <section class="page-hero">
        <div class="container">
          <span class="eyebrow">Practice Areas</span>
          <h1>Service not found</h1>
          <p class="lead">{{ error() || 'The requested practice area could not be found.' }}</p>
          <a routerLink="/practice-areas" class="btn-secondary">Back to Practice Areas</a>
        </div>
      </section>
    } @else {
      @if (area(); as item) {
        <section class="page-hero">
          <div class="container">
            <nav class="breadcrumb" aria-label="Breadcrumb">
              <a routerLink="/">Home</a>
              <span aria-hidden="true">/</span>
              <a routerLink="/practice-areas">Practice Areas</a>
              <span aria-hidden="true">/</span>
              <span>{{ item.title }}</span>
            </nav>
            <span class="eyebrow">South African Legal Services</span>
            <h1>{{ item.title }}</h1>
            <p class="lead">{{ item.summary }}</p>
            <div class="hero-actions">
              <a
                routerLink="/contact"
                [queryParams]="{ matter: item.title }"
                class="btn-primary"
              >
                Instruct Us on {{ item.title }}
              </a>
              <a [href]="api.phoneHref(api.copy('contact.phone', '081 327 7331'))" class="btn-secondary">
                Call {{ api.copy('contact.phone', '081 327 7331') }}
              </a>
            </div>
          </div>
        </section>

        <section class="detail-section">
          <div class="container detail-grid">
            <div class="detail-copy">
              <h2>Overview &amp; Mandate Scope</h2>
              <p class="desc">{{ item.description }}</p>

              <h3>Key Matters We Handle</h3>
              <ul class="service-list">
                @for (srv of item.services; track srv) {
                  <li>{{ srv }}</li>
                }
              </ul>

              <div class="faq-block">
                <h3>Frequently Asked Questions</h3>
                <div class="faq-item">
                  <h4>Does De Rose Attorneys Inc. advise on {{ item.title }} across South Africa?</h4>
                  <p>
                    Yes. We advise individuals and businesses throughout South Africa as well as
                    South African clients based abroad on {{ item.title.toLowerCase() }} governed by
                    South African law.
                  </p>
                </div>
                <div class="faq-item">
                  <h4>How do I start an instruction?</h4>
                  <p>
                    Complete our 4-step confidential brief on the Contact page or call
                    {{ api.copy('contact.phone', '081 327 7331') }} to speak directly with your attorney.
                  </p>
                </div>
              </div>
            </div>

            <aside class="detail-aside">
              <figure class="media-card">
                <img [src]="item.imageUrl" [alt]="item.title + ' — De Rose Attorneys Inc.'" />
              </figure>
              <div class="aside-cta">
                <span class="eyebrow">Direct Principal Access</span>
                <h3>Discuss your {{ item.title }} matter</h3>
                <p>
                  Clear, commercially grounded advice with direct attorney accountability.
                </p>
                <a
                  routerLink="/contact"
                  [queryParams]="{ matter: item.title }"
                  class="btn-primary"
                  style="width: 100%;"
                >
                  Arrange a Consultation
                </a>
              </div>
            </aside>
          </div>
        </section>
      }
    }
  `,
  styles: `
    .page-hero {
      padding: clamp(40px, 5vw, 72px) 0 40px;
      border-bottom: 1px solid var(--border-hairline);
    }

    .breadcrumb {
      display: flex;
      gap: 8px;
      font-size: 13px;
      color: var(--text-muted);
      margin-bottom: 16px;
      flex-wrap: wrap;
    }

    .breadcrumb a:hover {
      color: var(--accent-brass);
    }

    .page-hero h1 {
      font-family: var(--font-serif);
      font-size: clamp(32px, 4.5vw, 50px);
      font-weight: 500;
      margin: 10px 0 14px;
      line-height: 1.1;
    }

    .lead {
      max-width: 66ch;
      font-size: 17px;
      color: var(--text-secondary);
      margin: 0 0 24px;
    }

    .hero-actions {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }

    .detail-section {
      padding: clamp(48px, 6vw, 80px) 0;
    }

    .detail-grid {
      display: grid;
      grid-template-columns: 1.25fr 0.75fr;
      gap: clamp(32px, 5vw, 64px);
      align-items: start;
    }

    .detail-copy h2,
    .detail-copy h3 {
      font-family: var(--font-serif);
      font-weight: 500;
      margin: 0 0 12px;
    }

    .detail-copy h2 {
      font-size: 28px;
    }

    .detail-copy h3 {
      font-size: 22px;
      margin-top: 28px;
    }

    .desc {
      font-size: 16px;
      line-height: 1.75;
      color: var(--text-secondary);
    }

    .service-list {
      margin: 0;
      padding-left: 20px;
      display: grid;
      gap: 10px;
      color: var(--text-primary);
    }

    .faq-block {
      margin-top: 36px;
      padding-top: 24px;
      border-top: 1px solid var(--border-hairline);
    }

    .faq-item {
      margin-top: 16px;
    }

    .faq-item h4 {
      font-size: 16px;
      margin: 0 0 6px;
    }

    .faq-item p {
      margin: 0;
      color: var(--text-secondary);
      font-size: 15px;
    }

    .media-card {
      margin: 0 0 20px;
      border: 1px solid var(--border-hairline);
      overflow: hidden;
    }

    .media-card img {
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
    }

    .aside-cta {
      padding: 24px;
      background: var(--bg-surface);
      border: 1px solid var(--border-hairline);
    }

    .aside-cta h3 {
      font-family: var(--font-serif);
      font-size: 22px;
      margin: 10px 0 8px;
    }

    .aside-cta p {
      font-size: 14px;
      color: var(--text-secondary);
      margin: 0 0 18px;
    }

    @media (max-width: 860px) {
      .detail-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class PracticeAreaDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  readonly area = signal<PracticeArea | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const slug = params.get('slug');
      if (!slug) {
        this.error.set('Practice area not specified.');
        this.loading.set(false);
        return;
      }
      this.loading.set(true);
      this.api.getPracticeAreaBySlug(slug).subscribe({
        next: (data) => {
          this.area.set(data);
          this.loading.set(false);
          this.seo.update({
            title: `${data.title} | De Rose Attorneys Inc.`,
            description: data.summary,
            path: `/practice-areas/${data.slug}`,
            jsonLd: [
              {
                '@context': 'https://schema.org',
                '@type': 'Service',
                name: data.title,
                serviceType: data.title,
                description: data.description,
                areaServed: 'South Africa',
                provider: {
                  '@type': 'LegalService',
                  name: 'De Rose Attorneys Inc.',
                  url: 'https://deroseattorneys.co.za',
                },
                hasOfferCatalog: {
                  '@type': 'OfferCatalog',
                  name: `${data.title} Services`,
                  itemListElement: data.services.map((s) => ({
                    '@type': 'Offer',
                    itemOffered: { '@type': 'Service', name: s },
                  })),
                },
              },
              {
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://deroseattorneys.co.za/' },
                  { '@type': 'ListItem', position: 2, name: 'Practice Areas', item: 'https://deroseattorneys.co.za/practice-areas' },
                  { '@type': 'ListItem', position: 3, name: data.title, item: `https://deroseattorneys.co.za/practice-areas/${data.slug}` },
                ],
              },
            ],
          });
        },
        error: () => {
          this.error.set('The requested legal service could not be found.');
          this.loading.set(false);
        },
      });
    });
  }
}
