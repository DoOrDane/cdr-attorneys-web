import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, PracticeArea } from '../../services/api.service';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-practice-areas',
  imports: [RouterLink],
  template: `
    <section class="page-header">
      <div class="container">
        <span class="eyebrow">{{ api.copy('practice.hero.eyebrow', 'Practice Areas') }}</span>
        <h1>{{ api.copy('practice.hero.headline', 'Corporate, commercial & civil legal services.') }}</h1>
        <p class="lead">
          {{ api.copy('practice.hero.lead', 'De Rose Attorneys Inc. advises throughout South Africa as well as on international matters. Whatever the brief, you deal directly with an attorney who understands both the law and your commercial objectives.') }}
        </p>
      </div>
    </section>

    <section class="areas-section">
      <div class="container">
        @if (loading()) {
          <p class="status-note">Loading practice areas&hellip;</p>
        } @else if (error()) {
          <p class="status-note error">{{ error() }}</p>
        } @else {
          @for (area of practiceAreas(); track area.id; let idx = $index) {
            <article
              [id]="area.slug"
              class="area-block"
              [class.reversed]="idx % 2 === 1"
            >
              <div class="area-copy">
                <span class="area-num">0{{ area.displayOrder }}</span>
                <h2>{{ area.title }}</h2>
                <p class="area-desc">{{ area.description }}</p>
                <ul class="service-list">
                  @for (service of area.services; track service) {
                    <li>{{ service }}</li>
                  }
                </ul>
                <div class="area-actions">
                  <a
                    [routerLink]="['/practice-areas', area.slug]"
                    class="btn-primary"
                  >
                    View {{ area.title }}
                  </a>
                  <a
                    routerLink="/contact"
                    [queryParams]="{ matter: area.title }"
                    class="btn-secondary"
                  >
                    Discuss Matter
                  </a>
                </div>
              </div>
              <div class="area-media">
                <img
                  [src]="area.imageUrl"
                  [alt]="area.title"
                  [attr.loading]="idx > 0 ? 'lazy' : null"
                  [attr.fetchpriority]="idx === 0 ? 'high' : null"
                />
              </div>
            </article>
          }
        }
      </div>
    </section>
  `,
  styles: `
    .page-header {
      padding: clamp(48px, 6vw, 84px) 0 clamp(32px, 4vw, 52px);
      border-bottom: 1px solid var(--border-hairline);
    }

    .page-header h1 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(36px, 5vw, 58px);
      line-height: 1.06;
      margin: 16px 0 20px;
      max-width: 18ch;
    }

    .lead {
      font-size: clamp(16px, 1.3vw, 18px);
      color: var(--text-secondary);
      max-width: 58ch;
      margin: 0;
      line-height: 1.7;
    }

    .areas-section {
      padding: 20px 0 84px;
    }

    .area-block {
      display: grid;
      grid-template-columns: 1.05fr 0.95fr;
      gap: clamp(32px, 5vw, 64px);
      align-items: center;
      padding: clamp(44px, 6vw, 76px) 0;
      border-bottom: 1px solid var(--border-hairline);
    }

    .area-block:last-child {
      border-bottom: none;
    }

    .area-block.reversed .area-copy {
      order: 2;
    }

    .area-block.reversed .area-media {
      order: 1;
    }

    .area-num {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: var(--accent-brass);
    }

    .area-copy h2 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(28px, 3.2vw, 38px);
      line-height: 1.12;
      margin: 10px 0 16px;
    }

    .area-desc {
      color: var(--text-secondary);
      font-size: 16px;
      line-height: 1.7;
      margin: 0 0 24px;
      max-width: 50ch;
    }

    .service-list {
      list-style: none;
      padding: 0;
      margin: 0 0 30px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .service-list li {
      position: relative;
      padding-left: 18px;
      font-size: 15px;
      color: var(--text-primary);
    }

    .service-list li::before {
      content: '';
      position: absolute;
      left: 0;
      top: 10px;
      width: 6px;
      height: 1px;
      background-color: var(--accent-brass);
    }

    .area-media img {
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border: 1px solid var(--border-hairline);
    }

    .status-note {
      padding: 40px 0;
      color: var(--text-secondary);
    }

    .status-note.error {
      color: #9b2c2c;
    }

    @media (max-width: 900px) {
      .area-block {
        grid-template-columns: 1fr;
      }

      .area-block.reversed .area-copy,
      .area-block.reversed .area-media {
        order: initial;
      }
    }
  `,
})
export class PracticeAreasComponent implements OnInit {
  readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  readonly practiceAreas = signal<PracticeArea[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.api.getPracticeAreas().subscribe({
      next: (data) => {
        this.practiceAreas.set(data);
        this.loading.set(false);
        this.seo.update({
          title: 'Corporate, Commercial & Civil Practice Areas | De Rose Attorneys Inc.',
          description:
            'South African corporate, commercial, contract, litigation, labour, property, insolvency, and general civil legal services.',
          path: '/practice-areas',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'LegalService',
            '@id': 'https://deroseattorneys.co.za/#legalservice',
            name: 'De Rose Attorneys Inc.',
            url: 'https://deroseattorneys.co.za/practice-areas',
            areaServed: 'South Africa',
            hasOfferCatalog: {
              '@type': 'OfferCatalog',
              name: 'South African Legal Services',
              itemListElement: data.map((a) => ({
                '@type': 'Offer',
                itemOffered: {
                  '@type': 'Service',
                  name: a.title,
                  description: a.summary,
                  url: `https://deroseattorneys.co.za/practice-areas/${a.slug}`,
                },
              })),
            },
          },
        });
      },
      error: () => {
        this.error.set('Unable to load practice areas from the server.');
        this.loading.set(false);
      },
    });
  }
}
