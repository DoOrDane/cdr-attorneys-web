import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="site-header">
      <div class="container header-inner">
        <a routerLink="/" class="brand" aria-label="De Rose Attorneys Inc. — Home">
          <img
            [src]="themeService.theme() === 'dark' ? '/assets/images/derose-logo-dark.png' : '/assets/images/derose-logo-light.png'"
            alt="De Rose Attorneys Inc."
            class="brand-logo"
          />
        </a>

        <button
          type="button"
          class="menu-toggle"
          (click)="mobileOpen.set(!mobileOpen())"
          [attr.aria-expanded]="mobileOpen()"
          aria-label="Toggle navigation menu"
        >
          <span></span>
          <span></span>
        </button>

        <nav class="main-nav" aria-label="Primary navigation" [class.open]="mobileOpen()">
          <a
            routerLink="/"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: true }"
            (click)="mobileOpen.set(false)"
            >Home</a
          >
          <a
            routerLink="/practice-areas"
            routerLinkActive="active"
            (click)="mobileOpen.set(false)"
            >Practice Areas</a
          >
          <a
            routerLink="/founder"
            routerLinkActive="active"
            (click)="mobileOpen.set(false)"
            >Founder</a
          >
          <a
            routerLink="/contact"
            routerLinkActive="active"
            (click)="mobileOpen.set(false)"
            >Contact</a
          >
          <a
            routerLink="/portal"
            routerLinkActive="active"
            (click)="mobileOpen.set(false)"
            >Client Portal</a
          >
          <a
            routerLink="/contact"
            class="nav-cta"
            (click)="mobileOpen.set(false)"
            >Speak with us</a
          >
        </nav>
      </div>
    </header>
  `,
  styles: `
    .site-header {
      position: sticky;
      top: 0;
      z-index: 50;
      background-color: var(--bg-header);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border-hairline);
    }

    .header-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
      min-height: 78px;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }

    .brand-logo {
      height: 48px;
      width: auto;
      object-fit: contain;
      display: block;
      border-radius: 2px;
    }

    .main-nav {
      display: flex;
      align-items: center;
      gap: 32px;
    }

    .main-nav a:not(.nav-cta) {
      font-size: 13.5px;
      font-weight: 500;
      color: var(--text-secondary);
      letter-spacing: 0.02em;
      padding: 6px 0;
      border-bottom: 1.5px solid transparent;
      transition: color 0.2s ease, border-color 0.2s ease;
    }

    .main-nav a:not(.nav-cta):hover,
    .main-nav a:not(.nav-cta).active {
      color: var(--text-primary);
      border-bottom-color: var(--accent-brass);
    }

    .nav-cta {
      padding: 10px 20px;
      border: 1px solid var(--text-primary);
      color: var(--text-primary);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      border-radius: var(--radius-sm);
      transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease;
    }

    .nav-cta:hover {
      background-color: var(--btn-primary-bg);
      border-color: var(--btn-primary-bg);
      color: var(--btn-primary-text);
    }

    .menu-toggle {
      display: none;
      flex-direction: column;
      gap: 6px;
      background: none;
      border: none;
      padding: 8px;
      cursor: pointer;
    }

    .menu-toggle span {
      display: block;
      width: 24px;
      height: 1.5px;
      background-color: var(--text-primary);
    }

    @media (max-width: 820px) {
      .header-inner {
        min-height: 64px;
      }

      .brand-logo {
        height: 36px;
      }

      .menu-toggle {
        display: flex;
      }

      .main-nav {
        display: none;
        position: absolute;
        top: 64px;
        left: 0;
        right: 0;
        background-color: var(--bg-surface);
        border-bottom: 1px solid var(--border-hairline);
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.16);
        flex-direction: column;
        align-items: stretch;
        padding: 16px 20px 24px;
        gap: 6px;
      }

      .main-nav a:not(.nav-cta) {
        padding: 12px 4px;
        font-size: 15px;
      }

      .nav-cta {
        margin-top: 8px;
        text-align: center;
      }

      .main-nav.open {
        display: flex;
      }
    }
  `,
})
export class HeaderComponent {
  readonly themeService = inject(ThemeService);
  readonly mobileOpen = signal(false);
}
