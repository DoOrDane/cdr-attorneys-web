import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeService } from '../../services/theme.service';

const CONSENT_COOKIE = 'cdr_consent';

@Component({
  selector: 'app-cookie-consent',
  imports: [RouterLink],
  template: `
    @if (visible()) {
      <div class="cookie-backdrop" role="presentation" data-nosnippet>
        <aside
          class="cookie-popup"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-title"
        >
          <h2 id="cookie-title">Cookie Consent</h2>
          <p>
            We use cookies to ensure this website functions properly and to improve your
            experience. You can accept all cookies or restrict to essential cookies only.
            <a routerLink="/privacy">Privacy, POPIA &amp; GDPR Policy</a>
          </p>
          <div class="cookie-actions">
            <button type="button" class="btn-secondary cookie-btn" (click)="choose('essential')">
              Essential Only
            </button>
            <button type="button" class="btn-primary cookie-btn" (click)="choose('accepted')">
              Accept All
            </button>
          </div>
        </aside>
      </div>
    }
  `,
  styles: `
    .cookie-backdrop {
      position: fixed;
      inset: 0;
      z-index: 200;
      background: rgba(0, 0, 0, 0.45);
      display: grid;
      place-items: center;
      padding: 20px;
    }

    .cookie-popup {
      width: 100%;
      max-width: 440px;
      background: var(--bg-surface);
      color: var(--text-primary);
      border: 1px solid var(--accent-brass);
      border-radius: var(--radius-sm);
      padding: 26px 28px;
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.28);
    }

    .cookie-popup h2 {
      font-family: var(--font-serif);
      font-size: 22px;
      font-weight: 500;
      margin: 0 0 10px;
    }

    .cookie-popup p {
      margin: 0 0 20px;
      font-size: 14px;
      line-height: 1.6;
      color: var(--text-secondary);
    }

    .cookie-popup a {
      color: var(--accent-brass);
      text-decoration: underline;
    }

    .cookie-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;
    }

    .cookie-btn {
      padding: 10px 18px;
      font-size: 12px;
    }
  `,
})
export class CookieConsentComponent {
  private readonly themeService = inject(ThemeService);
  readonly visible = signal(!this.hasConsentCookie());

  choose(choice: 'accepted' | 'essential'): void {
    document.cookie = `${CONSENT_COOKIE}=${choice}; path=/; max-age=31536000; SameSite=Lax`;
    if (choice === 'accepted') {
      this.themeService.setTheme(this.themeService.theme());
    }
    this.visible.set(false);
  }

  private hasConsentCookie(): boolean {
    if (typeof document === 'undefined') return true;
    return document.cookie.split('; ').some((row) => row.startsWith(`${CONSENT_COOKIE}=`));
  }
}
