import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SeoService } from '../../services/seo.service';
import { ThemeService } from '../../services/theme.service';

interface SharedMeta {
  fileName: string;
  sizeBytes: number;
  matterReference: string;
  recipientLabel: string;
  expiresAtUtc: string;
  remainingDownloads: number;
}

@Component({
  selector: 'app-shared-download',
  imports: [FormsModule, RouterLink, DatePipe],
  template: `
    <div class="sd-shell">
      <div class="sd-card">
        <a routerLink="/" class="sd-brand">
          <img
            [src]="themeService.theme() === 'dark' ? '/assets/images/derose-logo-dark.png' : '/assets/images/derose-logo-light.png'"
            alt="De Rose Attorneys Inc."
            class="sd-logo"
          />
        </a>
        <span class="sd-eyebrow">Encrypted Document Exchange</span>

        @if (loading()) {
          <h1>Verifying link&hellip;</h1>
        } @else if (error() && !meta()) {
          <h1>Link unavailable</h1>
          <p class="sd-muted">{{ error() }}</p>
          <a routerLink="/" class="sd-btn sd-btn-outline">Return to Home</a>
        } @else if (meta(); as info) {
          <h1>{{ info.fileName }}</h1>
          <p class="sd-muted">
            Shared with <strong>{{ info.recipientLabel }}</strong> &middot; Matter <code>{{ info.matterReference }}</code><br />
            Expires {{ info.expiresAtUtc | date: 'medium' }} &middot; {{ info.remainingDownloads }} download(s) remaining
          </p>

          @if (error()) {
            <p class="sd-err">{{ error() }}</p>
          }

          <form (ngSubmit)="download()" class="sd-form">
            <label class="sd-field">
              <span>Access Password</span>
              <input type="password" [(ngModel)]="password" name="pw" required placeholder="Enter the password sent to you" />
            </label>
            <button type="submit" class="sd-btn sd-btn-primary" [disabled]="downloading()">
              {{ downloading() ? 'Decrypting…' : 'Unlock & Download File' }}
            </button>
          </form>

          <p class="sd-note">Protected by AES-256-GCM encryption. Every access attempt is audit-logged.</p>
        }
      </div>
    </div>
  `,
  styles: `
    .sd-shell {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: var(--bg-paper);
      color: var(--text-primary);
    }
    .sd-card {
      width: 100%;
      max-width: 460px;
      background: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      border-radius: 4px;
      padding: 36px 32px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .sd-logo { height: 38px; width: auto; object-fit: contain; }
    .sd-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent-brass); }
    .sd-card h1 { font-family: var(--font-serif); font-size: 26px; font-weight: 500; margin: 0; word-break: break-word; }
    .sd-muted { color: var(--text-muted); font-size: 13.5px; line-height: 1.6; margin: 0; }
    .sd-err { color: #e06c6c; font-size: 13px; margin: 0; }
    .sd-form { display: flex; flex-direction: column; gap: 12px; margin-top: 8px; }
    .sd-field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; }
    .sd-field input { padding: 11px 12px; background: var(--bg-paper); color: var(--text-primary); border: 1px solid var(--border-hairline); border-radius: 4px; font-family: inherit; }
    .sd-btn { display: inline-flex; justify-content: center; padding: 11px 18px; border-radius: 4px; font-weight: 700; font-size: 13px; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
    .sd-btn-primary { background: var(--btn-primary-bg); color: var(--btn-primary-text); }
    .sd-btn-outline { border-color: var(--border-hairline); color: var(--text-primary); }
    .sd-note { font-size: 12px; color: var(--text-muted); text-align: center; margin: 8px 0 0; }
  `,
})
export class SharedDownloadComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly seo = inject(SeoService);
  readonly themeService = inject(ThemeService);

  readonly loading = signal(true);
  readonly downloading = signal(false);
  readonly meta = signal<SharedMeta | null>(null);
  readonly error = signal<string | null>(null);
  password = '';
  private token = '';

  ngOnInit(): void {
    this.seo.update({
      title: 'Secure Document Download | De Rose Attorneys Inc.',
      description: 'Encrypted external document exchange.',
      robots: 'noindex, nofollow',
    });
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    this.loadMeta();
  }

  private loadMeta(): void {
    this.http.get<SharedMeta>(`/api/shared/${encodeURIComponent(this.token)}`).subscribe({
      next: (m) => {
        this.meta.set(m);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'This secure link is invalid or has expired.');
        this.loading.set(false);
      },
    });
  }

  download(): void {
    const info = this.meta();
    if (!info || !this.password) return;
    this.downloading.set(true);
    this.error.set(null);
    this.http
      .post(`/api/shared/${encodeURIComponent(this.token)}/download`, { password: this.password }, { responseType: 'blob' })
      .subscribe({
        next: (blob) => {
          this.downloading.set(false);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = info.fileName;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          this.loadMeta();
        },
        error: () => {
          this.downloading.set(false);
          this.error.set('Incorrect access password or link has expired.');
        },
      });
  }
}
