import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, ArticleSummary } from '../../services/api.service';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-resources',
  imports: [RouterLink, DatePipe, ReactiveFormsModule],
  template: `
    <section class="page-header">
      <div class="container">
        <span class="eyebrow">{{ api.copy('resources.hero.eyebrow', 'Resources & Insights') }}</span>
        <h1>{{ api.copy('resources.hero.headline', 'Commercial law insights for South African business.') }}</h1>
        <p class="lead">
          {{ api.copy('resources.hero.lead', 'Practical articles and commentary on corporate and commercial law, contract drafting, commercial litigation and debt recovery — written to help directors, founders and finance teams make better-informed decisions.') }}
        </p>
      </div>
    </section>

    <section class="filter-bar">
      <div class="container filter-inner">
        @for (cat of categories; track cat) {
          <button
            type="button"
            class="filter-btn"
            [class.active]="selectedCategory() === cat"
            (click)="selectCategory(cat)"
          >
            {{ cat }}
          </button>
        }
      </div>
    </section>

    <section class="articles-section">
      <div class="container">
        @if (loading()) {
          <p class="status-note">Loading articles&hellip;</p>
        } @else if (error()) {
          <p class="status-note error">{{ error() }}</p>
        } @else {
          @if (featuredArticle(); as featured) {
            <a [routerLink]="['/resources', featured.slug]" class="featured-card">
              <div class="featured-media">
                <img [src]="featured.imageUrl" [alt]="featured.title" />
              </div>
              <div class="featured-copy">
                <div class="meta-row">
                  <span class="badge">Featured</span>
                  <span class="cat">{{ featured.category }}</span>
                </div>
                <h2>{{ featured.title }}</h2>
                <p>{{ featured.excerpt }}</p>
                <div class="card-footer">
                  <span>{{ featured.publishedAt | date: 'mediumDate' }} &middot; {{ featured.readTimeMinutes }} min read</span>
                  <span class="read-link">Read article &rarr;</span>
                </div>
              </div>
            </a>
          }

          <div class="articles-grid">
            @for (article of remainingArticles(); track article.id) {
              <a [routerLink]="['/resources', article.slug]" class="article-card">
                <div class="card-image">
                  <img [src]="article.imageUrl" [alt]="article.title" loading="lazy" />
                </div>
                <div class="card-body">
                  <span class="cat">{{ article.category }}</span>
                  <h3>{{ article.title }}</h3>
                  <p>{{ article.excerpt }}</p>
                  <div class="card-footer">
                    <span>{{ article.readTimeMinutes }} min read</span>
                    <span class="read-link">Read &rarr;</span>
                  </div>
                </div>
              </a>
            }
          </div>
        }
      </div>
    </section>

    <section class="subscribe-section">
      <div class="container subscribe-box">
        <div class="subscribe-copy">
          <span class="eyebrow">Stay Informed</span>
          <h2>Commercial law updates, straight to your inbox.</h2>
          <p>
            Occasional, practical insights for business owners and finance teams.
            No noise &mdash; just the developments that matter.
          </p>
        </div>

        <form [formGroup]="subscribeForm" (ngSubmit)="onSubscribe()" class="subscribe-form">
          <label for="sub-email">Email address</label>
          <div class="input-row">
            <input
              id="sub-email"
              type="email"
              formControlName="email"
              placeholder="you@company.co.za"
            />
            <button
              type="submit"
              class="btn-primary"
              [disabled]="subscribeForm.invalid || subscribing()"
            >
              {{ subscribing() ? 'Subscribing…' : 'Subscribe' }}
            </button>
          </div>
          @if (subscribeSuccess()) {
            <p class="form-msg success">{{ subscribeSuccess() }}</p>
          }
          @if (subscribeError()) {
            <p class="form-msg error">{{ subscribeError() }}</p>
          }
        </form>
      </div>
    </section>
  `,
  styles: `
    .page-header {
      padding: clamp(48px, 6vw, 84px) 0 clamp(32px, 4vw, 48px);
    }

    .page-header h1 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(36px, 5vw, 56px);
      line-height: 1.08;
      margin: 16px 0 18px;
      max-width: 20ch;
    }

    .lead {
      font-size: clamp(16px, 1.3vw, 18px);
      color: var(--text-secondary);
      max-width: 58ch;
      margin: 0;
    }

    .filter-bar {
      border-top: 1px solid var(--border-hairline);
      border-bottom: 1px solid var(--border-hairline);
      background-color: var(--bg-stone);
      padding: 16px 0;
    }

    .filter-inner {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .filter-btn {
      background: transparent;
      border: 1px solid transparent;
      padding: 8px 16px;
      font-family: var(--font-sans);
      font-size: 13px;
      font-weight: 600;
      color: var(--text-secondary);
      cursor: pointer;
      border-radius: var(--radius-sm);
      transition: all 0.2s ease;
    }

    .filter-btn:hover {
      color: var(--text-primary);
      border-color: var(--border-hairline);
    }

    .filter-btn.active {
      background-color: var(--bg-ink);
      color: var(--text-on-dark);
    }

    .articles-section {
      padding: clamp(40px, 5vw, 68px) 0 clamp(64px, 7vw, 96px);
    }

    .featured-card {
      display: grid;
      grid-template-columns: 1fr 1.1fr;
      gap: clamp(28px, 4vw, 52px);
      align-items: center;
      background-color: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      padding: clamp(20px, 3vw, 32px);
      margin-bottom: 40px;
      transition: border-color 0.2s ease;
    }

    .featured-card:hover {
      border-color: var(--accent-brass);
    }

    .featured-media img {
      width: 100%;
      aspect-ratio: 16 / 10;
      object-fit: cover;
    }

    .meta-row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 14px;
    }

    .badge {
      background-color: var(--bg-ink);
      color: var(--text-on-dark);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      padding: 4px 10px;
    }

    .cat {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--accent-brass);
    }

    .featured-copy h2 {
      font-family: var(--font-serif);
      font-size: clamp(26px, 3vw, 36px);
      font-weight: 500;
      line-height: 1.15;
      margin: 0 0 14px;
    }

    .featured-copy p {
      color: var(--text-secondary);
      font-size: 15.5px;
      margin: 0 0 22px;
    }

    .articles-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 24px;
    }

    .article-card {
      background-color: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      display: flex;
      flex-direction: column;
      transition: border-color 0.2s ease, transform 0.2s ease;
    }

    .article-card:hover {
      border-color: var(--accent-brass);
      transform: translateY(-2px);
    }

    .card-image img {
      width: 100%;
      aspect-ratio: 16 / 10;
      object-fit: cover;
    }

    .card-body {
      padding: 24px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }

    .card-body h3 {
      font-family: var(--font-serif);
      font-size: 22px;
      font-weight: 500;
      line-height: 1.24;
      margin: 10px 0 10px;
    }

    .card-body p {
      color: var(--text-secondary);
      font-size: 14.5px;
      line-height: 1.6;
      margin: 0 0 20px;
      flex: 1;
    }

    .card-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 14px;
      border-top: 1px solid var(--border-hairline);
      font-size: 12.5px;
      color: var(--text-muted);
    }

    .read-link {
      font-weight: 700;
      color: var(--text-primary);
    }

    .subscribe-section {
      background-color: var(--bg-stone);
      border-top: 1px solid var(--border-hairline);
      padding: clamp(52px, 6vw, 84px) 0;
    }

    .subscribe-box {
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      gap: 40px;
      align-items: center;
    }

    .subscribe-copy h2 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(26px, 3.2vw, 38px);
      margin: 12px 0 12px;
    }

    .subscribe-copy p {
      color: var(--text-secondary);
      margin: 0;
      max-width: 46ch;
    }

    .subscribe-form label {
      display: block;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
      margin-bottom: 10px;
    }

    .input-row {
      display: flex;
      gap: 10px;
    }

    .input-row input {
      flex: 1;
      padding: 13px 16px;
      border: 1px solid var(--border-hairline);
      background-color: var(--bg-surface);
      font-family: var(--font-sans);
      font-size: 15px;
      color: var(--text-primary);
      border-radius: var(--radius-sm);
    }

    .input-row input:focus {
      outline: none;
      border-color: var(--accent-brass);
    }

    .form-msg {
      margin: 12px 0 0;
      font-size: 14px;
      font-weight: 500;
    }

    .form-msg.success {
      color: #1f5c3a;
    }

    .form-msg.error {
      color: #9b2c2c;
    }

    .status-note {
      color: var(--text-secondary);
    }

    .status-note.error {
      color: #9b2c2c;
    }

    @media (max-width: 960px) {
      .featured-card,
      .articles-grid,
      .subscribe-box {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 560px) {
      .input-row {
        flex-direction: column;
      }
    }
  `,
})
export class ResourcesComponent implements OnInit {
  readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly seo = inject(SeoService);

  readonly categories = [
    'All',
    'Corporate & Commercial',
    'Contracts',
    'Litigation',
    'Debt Recovery',
    'Dispute Resolution',
  ];

  readonly selectedCategory = signal('All');
  readonly articles = signal<ArticleSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly featuredArticle = computed(() => {
    const list = this.articles();
    return list.find((a) => a.isFeatured) ?? null;
  });

  readonly remainingArticles = computed(() => {
    const featured = this.featuredArticle();
    return this.articles().filter((a) => !featured || a.id !== featured.id);
  });

  readonly subscribeForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });
  readonly subscribing = signal(false);
  readonly subscribeSuccess = signal<string | null>(null);
  readonly subscribeError = signal<string | null>(null);

  ngOnInit(): void {
    this.seo.update({
      title: 'Resources & Legal Insights | De Rose Attorneys Inc.',
      description:
        'Practical legal commentary from De Rose Attorneys Inc. on South African corporate, commercial, and civil law.',
      path: '/resources',
    });
    this.loadArticles('All');
  }

  selectCategory(category: string): void {
    this.selectedCategory.set(category);
    this.loadArticles(category);
  }

  private loadArticles(category: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getArticles(category).subscribe({
      next: (data) => {
        this.articles.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Unable to load articles from the server.');
        this.loading.set(false);
      },
    });
  }

  onSubscribe(): void {
    if (this.subscribeForm.invalid) return;
    this.subscribing.set(true);
    this.subscribeSuccess.set(null);
    this.subscribeError.set(null);

    const email = this.subscribeForm.getRawValue().email;
    this.api.subscribe(email).subscribe({
      next: (res) => {
        this.subscribing.set(false);
        this.subscribeSuccess.set(res.message);
        if (!res.alreadySubscribed) {
          this.subscribeForm.reset();
        }
      },
      error: () => {
        this.subscribing.set(false);
        this.subscribeError.set('Unable to process subscription. Please check your email and try again.');
      },
    });
  }
}
