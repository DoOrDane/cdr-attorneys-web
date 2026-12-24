import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <section class="nf-section">
      <div class="container nf-card">
        <span class="eyebrow">404</span>
        <h1>Page Not Found</h1>
        <p>The page you requested does not exist on De Rose Attorneys Inc.</p>
        <a routerLink="/" class="btn-primary">Return to Home</a>
      </div>
    </section>
  `,
  styles: `
    .nf-section {
      padding: clamp(64px, 10vw, 120px) 0;
    }
    .nf-card {
      max-width: 560px;
      text-align: center;
    }
    h1 {
      font-family: var(--font-serif);
      font-size: clamp(32px, 4vw, 44px);
      margin: 12px 0;
    }
    p {
      color: var(--text-secondary);
      margin: 0 0 24px;
    }
  `,
})
export class NotFoundComponent implements OnInit {
  private readonly seo = inject(SeoService);

  ngOnInit(): void {
    this.seo.update({
      title: 'Page Not Found | De Rose Attorneys Inc.',
      description: 'The requested page could not be found.',
      robots: 'noindex, nofollow',
    });
  }
}
