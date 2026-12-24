import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-sa-law-abroad',
  imports: [RouterLink],
  template: `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">South African Law &middot; International Clients</span>
        <h1>South African Corporate &amp; Commercial Attorneys for Clients in {{ region() }}</h1>
        <p class="lead">
          De Rose Attorneys Inc. practises <strong>exclusively South African law</strong>, advising
          individuals, executives, and businesses in {{ region() }} on South African legal matters.
        </p>
      </div>
    </section>

    <section class="section">
      <div class="container grid">
        <article class="card">
          <h2>South African Legal Services (Advised Remotely)</h2>
          <ul>
            <li>South African company structuring, shareholder agreements &amp; CIPC compliance</li>
            <li>Commercial contracts governed by South African law</li>
            <li>South African labour, property &amp; insolvency law</li>
            <li>General civil &amp; commercial litigation in South Africa</li>
          </ul>
          <p class="note">
            <em>Jurisdiction Notice: De Rose Attorneys Inc. advises exclusively on the laws of the Republic of South Africa.</em>
          </p>
          <div class="actions">
            <a routerLink="/contact" class="btn-primary">Arrange a Consultation</a>
            <a routerLink="/practice-areas" class="btn-secondary">View Practice Areas</a>
          </div>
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
    .card {
      max-width: 820px;
      background: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      border-radius: var(--radius-sm);
      padding: 28px 32px;
    }
    .card h2 {
      font-family: var(--font-serif);
      font-size: 24px;
      margin: 0 0 14px;
    }
    .card li {
      color: var(--text-secondary);
      margin-bottom: 8px;
    }
    .note {
      margin: 20px 0;
      font-size: 13.5px;
      color: var(--text-muted);
    }
    .actions {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
  `,
})
export class SaLawAbroadComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);

  readonly region = signal('London');

  ngOnInit(): void {
    const region = (this.route.snapshot.data['region'] as string) || 'London';
    const path = (this.route.snapshot.data['path'] as string) || '/';
    this.region.set(region);

    this.seo.update({
      title: `South African Attorneys for ${region} | De Rose Attorneys Inc.`,
      description: `De Rose Attorneys Inc. advises clients in ${region} on South African corporate, commercial, labour, property, insolvency, and civil law.`,
      path,
    });
  }
}
