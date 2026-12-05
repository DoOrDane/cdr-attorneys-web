import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, PracticeArea } from '../../services/api.service';

@Component({
  selector: 'app-practice-areas',
  imports: [RouterLink],
  template: `
    <section class="page-header">
      <div class="container">
        <span class="eyebrow">Practice Areas</span>
        <h1>Corporate &amp; commercial legal services.</h1>
        <p class="lead">
          CDR Attorneys Inc. focuses on four core areas of corporate and commercial
          law for businesses in Sandton, Bedfordview and across Johannesburg.
          Whatever the brief, you deal directly with an attorney who understands
          both the law and your commercial objectives.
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
                <a
                  routerLink="/contact"
                  [queryParams]="{ matter: area.title }"
                  class="btn-primary"
                >
                  Discuss {{ area.title }}
                </a>
              </div>
              <div class="area-media">
                <img [src]="area.imageUrl" [alt]="area.title" />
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
  private readonly api = inject(ApiService);

  readonly practiceAreas = signal<PracticeArea[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.api.getPracticeAreas().subscribe({
      next: (data) => {
        this.practiceAreas.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Unable to load practice areas from the server.');
        this.loading.set(false);
      },
    });
  }
}
