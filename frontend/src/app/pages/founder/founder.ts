import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-founder',
  imports: [RouterLink],
  template: `
    <section class="page-header">
      <div class="container">
        <span class="eyebrow">{{ copy('founder.eyebrow', 'Founder & Principal') }}</span>
        <h1>{{ copy('founder.headline', 'Meet the founder.') }}</h1>
        <p class="lead">
          {{ copy('founder.lead', 'Direct, commercially grounded legal counsel led by an admitted attorney of the High Court of South Africa.') }}
        </p>
      </div>
    </section>

    <section class="section founder-section">
      <div class="container founder-grid">
        <aside class="founder-profile">
          <div class="profile-card">
            @if (photoUrl()) {
              <img [src]="photoUrl()" [alt]="name()" class="founder-photo" />
            } @else {
              <div class="monogram-frame" aria-hidden="true">
                <span class="monogram-initials">{{ initials() }}</span>
              </div>
            }

            <div class="profile-meta">
              <h2>{{ name() }}</h2>
              <p class="profile-role">{{ role() }}</p>
            </div>

            @if (credentials().length > 0) {
              <div class="credentials-block">
                <span class="credentials-label">Qualifications &amp; Admissions</span>
                <ul class="credentials-list">
                  @for (cred of credentials(); track cred) {
                    <li>{{ cred }}</li>
                  }
                </ul>
              </div>
            }
          </div>
        </aside>

        <article class="founder-bio">
          @if (bio1()) {
            <p class="bio-lead">{{ bio1() }}</p>
          }
          @if (bio2()) {
            <p>{{ bio2() }}</p>
          }
          @if (bio3()) {
            <p>{{ bio3() }}</p>
          }

          @if (philosophy()) {
            <blockquote class="philosophy-quote">
              <p>&ldquo;{{ philosophy() }}&rdquo;</p>
              <footer>&mdash; {{ name() }}</footer>
            </blockquote>
          }
        </article>
      </div>
    </section>

    <section class="cta-band">
      <div class="container cta-inner">
        <div>
          <span class="eyebrow">{{ copy('founder.cta.eyebrow', 'Direct Instruction') }}</span>
          <h2>{{ copy('founder.cta.headline', 'Speak directly with Chad De Rose.') }}</h2>
          <p>
            {{ copy('founder.cta.body', 'Have a commercial, corporate, or civil legal matter? Send an enquiry or call our office directly for a candid initial discussion.') }}
          </p>
        </div>
        <div class="cta-actions">
          <a routerLink="/contact" class="btn-primary">Send an enquiry</a>
          <a
            [href]="api.phoneHref(api.copy('contact.phone', '081 327 7331'))"
            class="btn-secondary"
          >
            Call {{ api.copy('contact.phone', '081 327 7331') }}
          </a>
        </div>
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
      letter-spacing: -0.02em;
      margin: 16px 0 18px;
      color: var(--text-primary);
    }

    .lead {
      font-size: clamp(16px, 1.3vw, 18px);
      color: var(--text-secondary);
      max-width: 56ch;
      margin: 0;
      line-height: 1.7;
    }

    .founder-section {
      padding: clamp(44px, 6vw, 84px) 0;
    }

    .founder-grid {
      display: grid;
      grid-template-columns: minmax(280px, 380px) minmax(0, 1fr);
      gap: clamp(32px, 5vw, 72px);
      align-items: start;
    }

    .profile-card {
      background-color: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      padding: 16px;
      border-radius: var(--radius-sm);
    }

    .founder-photo {
      width: 100%;
      aspect-ratio: 4 / 5;
      object-fit: cover;
      object-position: top center;
      display: block;
      border-radius: var(--radius-sm);
      margin-bottom: 20px;
    }

    .monogram-frame {
      width: 100%;
      aspect-ratio: 4 / 4.2;
      background: var(--bg-stone);
      border: 1px solid var(--border-hairline);
      display: grid;
      place-items: center;
      margin-bottom: 20px;
      position: relative;
    }

    .monogram-frame::after {
      content: '';
      position: absolute;
      inset: 14px;
      border: 1px solid var(--accent-brass);
      opacity: 0.45;
      pointer-events: none;
    }

    .monogram-initials {
      font-family: var(--font-serif);
      font-size: clamp(56px, 7vw, 84px);
      font-weight: 500;
      letter-spacing: 0.08em;
      color: var(--accent-brass);
      line-height: 1;
    }

    .profile-meta {
      padding: 0 4px 18px;
      border-bottom: 1px solid var(--border-hairline);
    }

    .profile-meta h2 {
      font-family: var(--font-serif);
      font-size: 28px;
      font-weight: 500;
      margin: 0 0 6px;
      color: var(--text-primary);
    }

    .profile-role {
      font-size: 13px;
      font-weight: 600;
      color: var(--accent-brass);
      margin: 0;
      letter-spacing: 0.02em;
    }

    .credentials-block {
      padding: 18px 4px 4px;
    }

    .credentials-label {
      display: block;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
      margin-bottom: 12px;
    }

    .credentials-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .credentials-list li {
      font-size: 14px;
      line-height: 1.5;
      color: var(--text-secondary);
      padding-left: 16px;
      position: relative;
    }

    .credentials-list li::before {
      content: '';
      position: absolute;
      left: 0;
      top: 0.6em;
      width: 6px;
      height: 1px;
      background-color: var(--accent-brass);
    }

    .founder-bio p {
      font-size: 16.5px;
      line-height: 1.8;
      color: var(--text-secondary);
      margin: 0 0 22px;
      max-width: 66ch;
    }

    .founder-bio p.bio-lead {
      font-size: clamp(18px, 1.5vw, 21px);
      line-height: 1.65;
      color: var(--text-primary);
    }

    .philosophy-quote {
      margin: 36px 0 0;
      padding: 24px 0 24px 28px;
      border-left: 2px solid var(--accent-brass);
      max-width: 62ch;
    }

    .philosophy-quote p {
      font-family: var(--font-serif);
      font-style: italic;
      font-size: clamp(20px, 2vw, 25px);
      line-height: 1.45;
      color: var(--text-primary);
      margin: 0 0 12px;
    }

    .philosophy-quote footer {
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--text-muted);
    }

    .cta-band {
      background-color: var(--bg-ink);
      color: var(--text-on-dark);
      padding: clamp(56px, 7vw, 88px) 0;
      border-top: 1px solid var(--border-dark);
    }

    .cta-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 32px;
      flex-wrap: wrap;
    }

    .cta-band .eyebrow {
      color: var(--accent-brass-light);
    }

    .cta-band h2 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(28px, 3.6vw, 42px);
      line-height: 1.15;
      color: var(--text-on-dark);
      margin: 12px 0 12px;
    }

    .cta-band p {
      color: var(--text-on-dark-muted);
      max-width: 52ch;
      margin: 0;
      line-height: 1.65;
    }

    .cta-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
    }

    .cta-band .btn-primary {
      background-color: var(--accent-brass-light);
      color: #0b0c0e;
    }

    .cta-band .btn-primary:hover {
      background-color: #ffffff;
      color: #0b0c0e;
    }

    .cta-band .btn-secondary {
      border-color: var(--border-dark);
      color: var(--text-on-dark);
    }

    .cta-band .btn-secondary:hover {
      border-color: var(--accent-brass-light);
      color: var(--accent-brass-light);
    }

    @media (max-width: 860px) {
      .founder-grid {
        grid-template-columns: 1fr;
      }

      .founder-profile {
        max-width: 420px;
      }
    }

    @media (max-width: 600px) {
      .cta-actions {
        flex-direction: column;
        align-items: stretch;
        width: 100%;
      }

      .cta-actions a {
        text-align: center;
      }
    }
  `,
})
export class FounderComponent implements OnInit {
  readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  readonly name = computed(() => this.api.copy('founder.name', 'Chad De Rose'));
  readonly role = computed(() =>
    this.api.copy('founder.role', 'Founder & Director · De Rose Attorneys Inc.')
  );
  readonly photoUrl = computed(() => this.api.siteCopy()['founder.photoUrl']?.trim() || '');
  readonly bio1 = computed(() =>
    this.api.copy(
      'founder.bio1',
      'Chad De Rose founded De Rose Attorneys Inc. to offer businesses and individuals direct, senior-level legal representation without the friction and layered handoffs of traditional large firms.'
    )
  );
  readonly bio2 = computed(() =>
    this.api.copy(
      'founder.bio2',
      'Combining rigorous legal training with an MBA-informed understanding of commercial strategy, Chad advises directors, founders, and private clients on corporate structuring, commercial contracts, dispute resolution, debt recovery, labour, property, insolvency, and civil litigation.'
    )
  );
  readonly bio3 = computed(() =>
    this.api.copy(
      'founder.bio3',
      'Whether acting on a high-stakes commercial transaction or urgent High Court litigation, Chad works directly with clients across South Africa and abroad to deliver clear, practical, outcome-focused counsel.'
    )
  );
  readonly philosophy = computed(() =>
    this.api.copy(
      'founder.philosophy',
      'Effective legal counsel should protect your downside without slowing your business down. Clarity, preparation, and commercial judgment guide every instruction.'
    )
  );
  readonly credentials = computed(() => {
    const raw = this.api.copy(
      'founder.credentials',
      'Admitted Attorney of the High Court of South Africa\nBA & LLB — University of the Witwatersrand\nMaster of Business Administration (MBA)\nCorporate, Commercial & Civil Litigation'
    );
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  });
  readonly initials = computed(() => {
    const parts = this.name()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'DR';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  });

  copy(key: string, fallback: string): string {
    return this.api.copy(key, fallback);
  }

  ngOnInit(): void {
    const name = this.name();
    const role = this.role();
    const photo = this.photoUrl();
    const personLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Person',
      name,
      jobTitle: role,
      url: 'https://deroseattorneys.co.za/founder',
      worksFor: {
        '@type': 'LegalService',
        '@id': 'https://deroseattorneys.co.za/#legalservice',
        name: 'De Rose Attorneys Inc.',
        url: 'https://deroseattorneys.co.za',
      },
    };
    if (photo) {
      personLd['image'] = photo.startsWith('http')
        ? photo
        : `https://deroseattorneys.co.za${photo.startsWith('/') ? photo : '/' + photo}`;
    }
    this.seo.update({
      title: `${name} — Founder & Director | De Rose Attorneys Inc.`,
      description: this.bio1(),
      path: '/founder',
      jsonLd: personLd,
    });
  }
}
