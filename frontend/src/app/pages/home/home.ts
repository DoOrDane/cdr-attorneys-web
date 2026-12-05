import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService, ArticleSummary, PracticeArea } from '../../services/api.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink, DatePipe],
  template: `
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <span class="eyebrow">Corporate &amp; Commercial Law &middot; Johannesburg</span>
          <h1>Corporate and commercial counsel, practised with clarity.</h1>
          <p class="hero-lead">
            CDR Attorneys Inc. advises businesses across Sandton, Bedfordview and
            greater Johannesburg on commercial contracts, corporate structuring,
            High Court litigation, and commercial debt recovery.
          </p>
          <div class="hero-actions">
            <a routerLink="/practice-areas" class="btn-primary">Explore practice areas</a>
            <a routerLink="/contact" class="btn-secondary">Arrange a consultation</a>
          </div>
          <dl class="hero-facts">
            <div>
              <dt>Jurisdiction</dt>
              <dd>High Court &amp; Magistrate's Court</dd>
            </div>
            <div>
              <dt>Focus</dt>
              <dd>Corporate, Contracts &amp; Recovery</dd>
            </div>
            <div>
              <dt>Direct Line</dt>
              <dd><a href="tel:0813277331">081 327 7331</a></dd>
            </div>
          </dl>
        </div>

        <div class="hero-media">
          <figure class="media-frame">
            <img
              src="/assets/images/sandton-architecture.jpg"
              alt="Modern corporate building in Sandton, Johannesburg"
            />
            <figcaption>
              <span>Sandton &amp; Bedfordview</span>
              <span>Commercial Practice</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>

    <section class="ethos-band">
      <div class="container ethos-inner">
        <div class="ethos-quote">
          <span class="eyebrow">Our Approach</span>
          <blockquote>
            &ldquo;The law rewards preparation and clarity. We bring both to every
            brief, and treat each commercial matter as if it were our own.&rdquo;
          </blockquote>
        </div>
        <div class="ethos-body">
          <p>
            CDR Attorneys Inc. exists to give companies a sharper commercial edge.
            We pair rigorous legal training with an MBA-informed understanding of
            business, so our advice accounts for the deal, the numbers, and the
            relationship &mdash; not just the statute book.
          </p>
          <p>
            From a single supply agreement to urgent High Court litigation or
            structured debt recovery, you deal directly with your attorney rather
            than a rotating cast of juniors.
          </p>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-header">
          <div>
            <span class="eyebrow">Practice Areas</span>
            <h2>Focused corporate and commercial legal services.</h2>
          </div>
          <a routerLink="/practice-areas" class="text-link">View full scope &rarr;</a>
        </div>

        @if (loadingAreas()) {
          <p class="status-note">Loading practice areas&hellip;</p>
        } @else if (areasError()) {
          <p class="status-note error">{{ areasError() }}</p>
        } @else {
          <div class="practice-list">
            @for (area of practiceAreas(); track area.id) {
              <a
                [routerLink]="['/practice-areas']"
                [fragment]="area.slug"
                class="practice-row"
              >
                <span class="row-index">0{{ area.displayOrder }}</span>
                <h3 class="row-title">{{ area.title }}</h3>
                <p class="row-summary">{{ area.summary }}</p>
                <span class="row-arrow" aria-hidden="true">&rarr;</span>
              </a>
            }
          </div>
        }
      </div>
    </section>

    <section class="section firm-section">
      <div class="container firm-grid">
        <div class="firm-media">
          <img
            src="/assets/images/executive-boardroom.jpg"
            alt="CDR Attorneys Inc. executive boardroom"
          />
        </div>
        <div class="firm-copy">
          <span class="eyebrow">Why Clients Retain Us</span>
          <h2>A practice built around outcomes, not the billing clock.</h2>
          <ul class="principles">
            <li>
              <strong>Direct principal access.</strong>
              <span>You work with the attorney who knows your business, from first call to resolution.</span>
            </li>
            <li>
              <strong>Commercial judgment.</strong>
              <span>Advice measured against your actual balance-sheet objectives, not abstract theory.</span>
            </li>
            <li>
              <strong>Plain-language counsel.</strong>
              <span>Clear risk assessments and decisive recommendations without unnecessary jargon.</span>
            </li>
            <li>
              <strong>Strict discretion.</strong>
              <span>Every instruction, negotiation, and dispute handled with complete confidentiality.</span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-header">
          <div>
            <span class="eyebrow">Resources &amp; Insights</span>
            <h2>Practical commentary for South African business.</h2>
          </div>
          <a routerLink="/resources" class="text-link">All articles &rarr;</a>
        </div>

        @if (loadingArticles()) {
          <p class="status-note">Loading latest articles&hellip;</p>
        } @else if (articlesError()) {
          <p class="status-note error">{{ articlesError() }}</p>
        } @else {
          <div class="insights-grid">
            @for (article of articles().slice(0, 3); track article.id) {
              <a [routerLink]="['/resources', article.slug]" class="insight-card">
                <div class="insight-meta">
                  <span>{{ article.category }}</span>
                  <span>{{ article.readTimeMinutes }} min read</span>
                </div>
                <h3>{{ article.title }}</h3>
                <p>{{ article.excerpt }}</p>
                <div class="insight-footer">
                  <span>{{ article.publishedAt | date: 'mediumDate' }}</span>
                  <span class="read-more">Read article &rarr;</span>
                </div>
              </a>
            }
          </div>
        }
      </div>
    </section>

    <section class="cta-band">
      <div class="container cta-inner">
        <div>
          <span class="eyebrow">Speak With Us</span>
          <h2>Tell us about your commercial matter.</h2>
          <p>
            A brief, confidential conversation is the best place to start. We will
            give you a candid view of your position and how we can assist.
          </p>
        </div>
        <div class="cta-actions">
          <a routerLink="/contact" class="btn-primary">Send an enquiry</a>
          <a href="tel:0813277331" class="btn-secondary">Call 081 327 7331</a>
        </div>
      </div>
    </section>
  `,
  styles: `
    .hero {
      padding: clamp(48px, 6vw, 88px) 0 clamp(56px, 7vw, 96px);
      border-bottom: 1px solid var(--border-hairline);
    }

    .hero-grid {
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      gap: clamp(32px, 5vw, 64px);
      align-items: center;
    }

    .hero-copy h1 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(38px, 4.8vw, 62px);
      line-height: 1.06;
      letter-spacing: -0.02em;
      color: var(--text-primary);
      margin: 18px 0 22px;
    }

    .hero-lead {
      font-size: clamp(16px, 1.3vw, 18px);
      color: var(--text-secondary);
      line-height: 1.7;
      max-width: 50ch;
      margin: 0 0 32px;
    }

    .hero-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      margin-bottom: 40px;
    }

    .hero-facts {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 20px;
      padding-top: 24px;
      border-top: 1px solid var(--border-hairline);
      margin: 0;
    }

    .hero-facts dt {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
      margin-bottom: 4px;
    }

    .hero-facts dd {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
      color: var(--text-primary);
    }

    .hero-facts dd a:hover {
      color: var(--accent-brass);
    }

    .media-frame {
      margin: 0;
      background-color: var(--bg-surface);
      padding: 10px;
      border: 1px solid var(--border-hairline);
    }

    .media-frame img {
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
    }

    .media-frame figcaption {
      display: flex;
      justify-content: space-between;
      padding: 12px 4px 4px;
      font-size: 11.5px;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--text-muted);
    }

    .ethos-band {
      background-color: var(--bg-ink);
      color: var(--text-on-dark);
      padding: clamp(56px, 7vw, 96px) 0;
    }

    .ethos-band .eyebrow {
      color: var(--accent-brass-light);
    }

    .ethos-band .eyebrow::before {
      background-color: var(--accent-brass-light);
    }

    .ethos-inner {
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      gap: clamp(32px, 5vw, 64px);
      align-items: start;
    }

    .ethos-quote blockquote {
      margin: 20px 0 0;
      font-family: var(--font-serif);
      font-size: clamp(26px, 3vw, 38px);
      line-height: 1.24;
      font-weight: 400;
      color: var(--text-on-dark);
    }

    .ethos-body {
      padding-top: 28px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .ethos-body p {
      margin: 0;
      color: var(--text-on-dark-muted);
      font-size: 15.5px;
      line-height: 1.75;
    }

    .section {
      padding: clamp(56px, 7vw, 96px) 0;
    }

    .section-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      margin-bottom: 36px;
    }

    .section-header h2 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(28px, 3.6vw, 44px);
      line-height: 1.12;
      margin: 14px 0 0;
      max-width: 22ch;
    }

    .text-link {
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--accent-brass);
      white-space: nowrap;
    }

    .text-link:hover {
      color: var(--accent-brass-hover);
    }

    .practice-list {
      border-top: 1px solid var(--border-hairline);
    }

    .practice-row {
      display: grid;
      grid-template-columns: 48px 1.1fr 1.4fr 32px;
      align-items: baseline;
      gap: 20px;
      padding: 28px 12px;
      border-bottom: 1px solid var(--border-hairline);
      transition: background-color 0.2s ease, padding-left 0.2s ease;
    }

    .practice-row:hover {
      background-color: var(--bg-stone);
      padding-left: 20px;
    }

    .row-index {
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: var(--accent-brass);
    }

    .row-title {
      font-family: var(--font-serif);
      font-size: clamp(21px, 2.2vw, 27px);
      font-weight: 500;
      margin: 0;
      color: var(--text-primary);
    }

    .row-summary {
      margin: 0;
      font-size: 15px;
      color: var(--text-secondary);
      line-height: 1.6;
    }

    .row-arrow {
      font-size: 18px;
      color: var(--accent-brass);
      text-align: right;
    }

    .firm-section {
      background-color: var(--bg-stone);
      border-top: 1px solid var(--border-hairline);
      border-bottom: 1px solid var(--border-hairline);
    }

    .firm-grid {
      display: grid;
      grid-template-columns: 0.95fr 1.05fr;
      gap: clamp(32px, 5vw, 64px);
      align-items: center;
    }

    .firm-media img {
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border: 1px solid var(--border-hairline);
    }

    .firm-copy h2 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(28px, 3.4vw, 42px);
      line-height: 1.12;
      margin: 14px 0 28px;
    }

    .principles {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .principles li {
      padding-bottom: 18px;
      border-bottom: 1px solid var(--border-hairline);
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .principles li:last-child {
      border-bottom: none;
      padding-bottom: 0;
    }

    .principles strong {
      font-size: 15.5px;
      color: var(--text-primary);
    }

    .principles span {
      font-size: 14.5px;
      color: var(--text-secondary);
    }

    .insights-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 24px;
    }

    .insight-card {
      background-color: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      padding: 28px;
      display: flex;
      flex-direction: column;
      transition: border-color 0.2s ease, transform 0.2s ease;
    }

    .insight-card:hover {
      border-color: var(--accent-brass);
      transform: translateY(-2px);
    }

    .insight-meta {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--accent-brass);
      margin-bottom: 14px;
    }

    .insight-card h3 {
      font-family: var(--font-serif);
      font-size: 22px;
      font-weight: 500;
      line-height: 1.25;
      margin: 0 0 12px;
      color: var(--text-primary);
    }

    .insight-card p {
      font-size: 14.5px;
      color: var(--text-secondary);
      line-height: 1.6;
      margin: 0 0 24px;
      flex: 1;
    }

    .insight-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 16px;
      border-top: 1px solid var(--border-hairline);
      font-size: 12.5px;
      color: var(--text-muted);
    }

    .read-more {
      font-weight: 700;
      color: var(--text-primary);
    }

    .cta-band {
      background-color: var(--bg-stone);
      border-top: 1px solid var(--border-hairline);
      padding: clamp(56px, 7vw, 88px) 0;
    }

    .cta-inner {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 32px;
    }

    .cta-inner h2 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(28px, 3.6vw, 42px);
      margin: 12px 0 12px;
    }

    .cta-inner p {
      margin: 0;
      max-width: 50ch;
      color: var(--text-secondary);
    }

    .cta-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
    }

    .status-note {
      color: var(--text-secondary);
      font-size: 15px;
    }

    .status-note.error {
      color: #9b2c2c;
    }

    @media (max-width: 960px) {
      .hero-grid,
      .ethos-inner,
      .firm-grid,
      .insights-grid {
        grid-template-columns: 1fr;
      }

      .practice-row {
        grid-template-columns: 36px 1fr 24px;
      }

      .row-summary {
        grid-column: 2 / 3;
      }
    }

    @media (max-width: 600px) {
      .hero-facts {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class HomeComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly practiceAreas = signal<PracticeArea[]>([]);
  readonly loadingAreas = signal(true);
  readonly areasError = signal<string | null>(null);

  readonly articles = signal<ArticleSummary[]>([]);
  readonly loadingArticles = signal(true);
  readonly articlesError = signal<string | null>(null);

  ngOnInit(): void {
    this.api.getPracticeAreas().subscribe({
      next: (data) => {
        this.practiceAreas.set(data);
        this.loadingAreas.set(false);
      },
      error: () => {
        this.areasError.set('Unable to load practice areas from the server.');
        this.loadingAreas.set(false);
      },
    });

    this.api.getArticles().subscribe({
      next: (data) => {
        this.articles.set(data);
        this.loadingArticles.set(false);
      },
      error: () => {
        this.articlesError.set('Unable to load latest articles from the server.');
        this.loadingArticles.set(false);
      },
    });
  }
}
