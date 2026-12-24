import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-mobile-bar',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="sticky-contact-bar" aria-label="Quick contact options">
      <div class="container bar-inner">
        <span class="bar-label">Speak with De Rose Attorneys Inc.</span>
        <div class="bar-actions">
          <a
            [href]="whatsappHref()"
            target="_blank"
            rel="noopener noreferrer"
            class="bar-btn bar-wa"
          >
            WhatsApp
          </a>
          <a [href]="smsHref()" class="bar-btn">
            SMS
          </a>
          <a [href]="api.phoneHref(phone())" class="bar-btn">
            Call
          </a>
          <a routerLink="/contact" routerLinkActive="active" class="bar-btn bar-cta">
            Contact Form
          </a>
        </div>
      </div>
    </nav>
  `,
  styles: `
    .sticky-contact-bar {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 90;
      background: var(--bg-surface);
      border-top: 1px solid var(--accent-brass);
      box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.16);
      padding-bottom: env(safe-area-inset-bottom, 0);
    }

    .bar-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      min-height: 56px;
    }

    .bar-label {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--text-muted);
    }

    .bar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .bar-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 8px 14px;
      border: 1px solid var(--border-hairline);
      border-radius: var(--radius-sm);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--text-primary);
      background: transparent;
      white-space: nowrap;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .bar-btn:hover {
      border-color: var(--accent-brass);
    }

    .bar-btn.bar-cta {
      background: var(--btn-primary-bg);
      border-color: var(--btn-primary-bg);
      color: var(--btn-primary-text);
    }

    .bar-btn.bar-cta:hover {
      background: var(--btn-primary-hover-bg);
      border-color: var(--btn-primary-hover-bg);
      color: var(--btn-primary-hover-text);
    }

    @media (max-width: 768px) {
      .bar-inner {
        padding-left: 0;
        padding-right: 0;
      }

      .bar-label {
        display: none;
      }

      .bar-actions {
        width: 100%;
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 0;
      }

      .bar-btn {
        min-height: 52px;
        border: none;
        border-right: 1px solid var(--border-hairline);
        border-radius: 0;
        padding: 8px 4px;
        font-size: 11px;
      }

      .bar-btn:last-child {
        border-right: none;
      }
    }
  `,
})
export class MobileBarComponent {
  readonly api = inject(ApiService);
  readonly phone = computed(() => this.api.copy('contact.phone', '081 327 7331'));

  private e164(): string {
    const digits = this.phone().replace(/\D/g, '');
    if (digits.startsWith('0') && digits.length === 10) {
      return `27${digits.slice(1)}`;
    }
    return digits || '27813277331';
  }

  whatsappHref(): string {
    return `https://wa.me/${this.e164()}`;
  }

  smsHref(): string {
    return `sms:+${this.e164()}`;
  }
}
