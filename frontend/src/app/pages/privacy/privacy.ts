import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-privacy',
  imports: [RouterLink],
  template: `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Legal &amp; Compliance</span>
        <h1>Privacy, POPIA &amp; UK GDPR Notice</h1>
        <p class="lead">
          How De Rose Attorneys Inc. (South African corporate, commercial &amp; civil attorneys)
          protects personal information for clients and visitors in South Africa and abroad.
        </p>
      </div>
    </section>

    <section class="section">
      <div class="container policy-body">
        <article class="policy-card">
          <h2>1. Regulatory Compliance (POPIA &amp; UK GDPR)</h2>
          <p>
            De Rose Attorneys Inc. processes personal information in accordance with the South African
            <strong>Protection of Personal Information Act, 2013 (POPIA)</strong> and, for visitors
            and clients in the United Kingdom (including Chelsea in London and Manchester), the
            <strong>UK General Data Protection Regulation (UK GDPR)</strong> and Data Protection Act 2018.
          </p>
        </article>

        <article class="policy-card">
          <h2>2. Data Residency &amp; Super Administrator</h2>
          <p>
            All virtual machines, application servers, and databases supporting this website are
            hosted and stored in <strong>South Africa</strong>.
          </p>
          <p data-nosnippet>
            Technical administration and infrastructure maintenance are managed by our web development
            partner,
            <a href="https://groundworkwebcompany.com" target="_blank" rel="noopener noreferrer">
              Groundwork Web Company
            </a>
            (Super Administrator: <code>dane&#64;groundworkwebcompany.com</code>).
          </p>
        </article>

        <article class="policy-card">
          <h2>3. Cookies &amp; Theme Preference Tracking</h2>
          <p>We use minimal, transparent cookies:</p>
          <ul>
            <li>
              <strong><code>cdr_theme</code> (Preference Cookie):</strong> Tracks whether you prefer
              Light Mode or Dark Mode so the website establishes your chosen default theme on return
              visits.
            </li>
            <li>
              <strong><code>cdr_consent</code> (Essential Cookie):</strong> Records your cookie
              consent choice so the pop-up is not shown repeatedly.
            </li>
            <li data-nosnippet>
              <strong><code>cdr_admin_token</code> (Strictly Necessary — Admin Only):</strong>
              Local session token stored only when authorised administrators sign in at
              <code>/admin</code>.
            </li>
          </ul>
          <p>
            Mobile and desktop layouts adapt automatically using standard browser viewport rules;
            we do not use device-tracking cookies, advertising trackers, or third-party analytics.
          </p>
        </article>

        <article class="policy-card">
          <h2>4. Your Rights</h2>
          <p>
            Under POPIA and UK GDPR, you have the right to request access to, correction of, or
            deletion of your personal information, or to object to processing. To exercise these
            rights, email
            <a href="mailto:info@deroseattorneys.co.za">info&#64;deroseattorneys.co.za</a>
            or <a routerLink="/contact">contact our office</a>.
          </p>
        </article>
      </div>
    </section>
  `,
  styles: `
    .page-hero {
      padding: clamp(44px, 5vw, 72px) 0 36px;
      border-bottom: 1px solid var(--border-hairline);
    }
    .page-hero h1 {
      font-family: var(--font-serif);
      font-size: clamp(32px, 4vw, 48px);
      margin: 10px 0 12px;
      line-height: 1.12;
    }
    .lead {
      max-width: 68ch;
      color: var(--text-secondary);
      font-size: 17px;
    }
    .section {
      padding: 48px 0 72px;
    }
    .policy-body {
      display: grid;
      gap: 20px;
      max-width: 860px;
    }
    .policy-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      border-radius: var(--radius-sm);
      padding: 24px 28px;
    }
    .policy-card h2 {
      font-family: var(--font-serif);
      font-size: 22px;
      margin: 0 0 10px;
    }
    .policy-card p,
    .policy-card li {
      color: var(--text-secondary);
      font-size: 15px;
    }
    .policy-card a {
      color: var(--accent-brass);
      text-decoration: underline;
    }
  `,
})
export class PrivacyComponent implements OnInit {
  private readonly seo = inject(SeoService);

  ngOnInit(): void {
    this.seo.update({
      title: 'Privacy, POPIA & UK GDPR Notice | De Rose Attorneys Inc.',
      description:
        'POPIA and UK GDPR privacy notice for De Rose Attorneys Inc. covering South Africa data residency, Groundwork Web Company administration, and theme cookie usage.',
      path: '/privacy',
    });
  }
}
