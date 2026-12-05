import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  template: `
    <footer class="site-footer">
      <div class="container footer-grid">
        <div class="footer-brand">
          <div class="brand">
            <span class="brand-mark">CDR</span>
            <span class="brand-sub">Attorneys Inc.</span>
          </div>
          <p class="footer-desc">
            Corporate and commercial law for Sandton, Bedfordview and greater
            Johannesburg. Precise, commercially aware and responsive.
          </p>
        </div>

        <div class="footer-col">
          <h4>Practice</h4>
          <ul>
            <li><a routerLink="/">Home</a></li>
            <li><a routerLink="/practice-areas">Practice Areas</a></li>
            <li><a routerLink="/resources">Resources &amp; Insights</a></li>
            <li><a routerLink="/contact">Contact</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h4>Office</h4>
          <ul>
            <li><a href="tel:0813277331">081 327 7331</a></li>
            <li>
              <a href="mailto:enquiries@cdr-attorneys.co.za"
                >enquiries@cdr-attorneys.co.za</a
              >
            </li>
            <li class="address">
              4A Shannon Road, Bedfordview,<br />
              Germiston, 2007
            </li>
          </ul>
        </div>
      </div>

      <div class="container footer-bottom">
        <span>&copy; {{ currentYear }} CDR Attorneys Inc. All rights reserved.</span>
        <span>Sandton &middot; Bedfordview &middot; Johannesburg</span>
      </div>
    </footer>
  `,
  styles: `
    .site-footer {
      background-color: var(--bg-ink);
      color: var(--text-on-dark);
      padding-top: 64px;
      border-top: 1px solid var(--border-dark);
    }

    .footer-grid {
      display: grid;
      grid-template-columns: 1.6fr 1fr 1fr;
      gap: 48px;
      padding-bottom: 56px;
    }

    .brand {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      line-height: 1;
      margin-bottom: 18px;
    }

    .brand-mark {
      font-family: var(--font-serif);
      font-size: 28px;
      font-weight: 600;
      letter-spacing: 0.06em;
      color: var(--accent-brass-light);
      line-height: 0.9;
    }

    .brand-sub {
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.32em;
      text-transform: uppercase;
      color: var(--accent-brass-light);
      margin-top: 4px;
    }

    .footer-desc {
      color: var(--text-on-dark-muted);
      font-size: 14.5px;
      line-height: 1.7;
      max-width: 36ch;
      margin: 0;
    }

    .footer-col h4 {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--accent-brass-light);
      margin: 0 0 18px;
    }

    .footer-col ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 11px;
    }

    .footer-col a,
    .footer-col .address {
      font-size: 14.5px;
      color: var(--text-on-dark-muted);
      line-height: 1.6;
      transition: color 0.2s ease;
    }

    .footer-col a:hover {
      color: var(--text-on-dark);
    }

    .footer-bottom {
      border-top: 1px solid var(--border-dark);
      padding-top: 24px;
      padding-bottom: 28px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
      font-size: 13px;
      color: #828891;
    }

    @media (max-width: 820px) {
      .footer-grid {
        grid-template-columns: 1fr;
        gap: 36px;
      }
    }
  `,
})
export class FooterComponent {
  readonly currentYear = new Date().getFullYear();
}
