import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, ArticleDetail } from '../../services/api.service';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-article-detail',
  imports: [RouterLink, DatePipe],
  template: `
    <div class="container article-wrap">
      <a routerLink="/resources" class="back-link">&larr; Back to Resources</a>

      @if (loading()) {
        <p class="status-note">Loading article&hellip;</p>
      } @else if (error()) {
        <div class="error-box">
          <h2>Article not found</h2>
          <p>{{ error() }}</p>
          <a routerLink="/resources" class="btn-secondary">Return to Resources</a>
        </div>
      } @else if (article(); as item) {
        <article class="article-content">
          <header class="article-header">
            <span class="eyebrow">{{ item.category }}</span>
            <h1>{{ item.title }}</h1>
            <div class="article-meta">
              <span>{{ item.author }}</span>
              <span>&middot;</span>
              <span>{{ item.publishedAt | date: 'longDate' }}</span>
              <span>&middot;</span>
              <span>{{ item.readTimeMinutes }} min read</span>
            </div>
          </header>

          <figure class="cover">
            <img [src]="item.imageUrl" [alt]="item.title" />
          </figure>

          <div class="prose">
            @for (para of paragraphs(); track $index) {
              <p>{{ para }}</p>
            }
          </div>

          <footer class="article-cta">
            <h3>Need advice on a related matter?</h3>
            <p>
              Speak directly with CDR Attorneys Inc. for practical commercial
              counsel tailored to your business.
            </p>
            <a
              routerLink="/contact"
              [queryParams]="{ matter: item.category }"
              class="btn-primary"
            >
              Arrange a consultation
            </a>
          </footer>
        </article>
      }
    </div>
  `,
  styles: `
    .article-wrap {
      padding-top: clamp(32px, 5vw, 56px);
      padding-bottom: clamp(64px, 8vw, 100px);
      max-width: 820px;
    }

    .back-link {
      display: inline-block;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--accent-brass);
      margin-bottom: 28px;
    }

    .article-header h1 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(32px, 4.5vw, 48px);
      line-height: 1.1;
      margin: 14px 0 18px;
    }

    .article-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 14px;
      color: var(--text-muted);
      margin-bottom: 28px;
    }

    .cover {
      margin: 0 0 36px;
      border: 1px solid var(--border-hairline);
      padding: 8px;
      background-color: var(--bg-surface);
    }

    .cover img {
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
    }

    .prose p {
      font-size: 17px;
      line-height: 1.78;
      color: var(--text-secondary);
      margin: 0 0 22px;
      white-space: pre-line;
    }

    .article-cta {
      margin-top: 48px;
      padding: 32px;
      background-color: var(--bg-stone);
      border: 1px solid var(--border-hairline);
    }

    .article-cta h3 {
      font-family: var(--font-serif);
      font-size: 26px;
      font-weight: 500;
      margin: 0 0 10px;
    }

    .article-cta p {
      margin: 0 0 22px;
      color: var(--text-secondary);
    }

    .status-note {
      color: var(--text-secondary);
    }
  `,
})
export class ArticleDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  readonly article = signal<ArticleDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly paragraphs = computed(() => {
    const content = this.article()?.content ?? '';
    return content
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
  });

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug');
    if (!slug) {
      this.error.set('No article identifier provided.');
      this.loading.set(false);
      return;
    }

    this.api.getArticleBySlug(slug).subscribe({
      next: (data) => {
        this.article.set(data);
        this.loading.set(false);
        this.seo.update({
          title: `${data.title} | CDR Attorneys Inc.`,
          description: data.excerpt || data.title,
          path: `/resources/${data.slug}`,
          type: 'article',
        });
      },
      error: () => {
        this.error.set('The requested article could not be found.');
        this.loading.set(false);
      },
    });
  }
}
