import { Component, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="site-header">
      <div class="container header-inner">
        <a routerLink="/" class="brand" aria-label="CDR Attorneys Inc. — Home">
          <span class="brand-mark">CDR</span>
          <span class="brand-sub">Attorneys Inc.</span>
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

        <nav class="main-nav" [class.open]="mobileOpen()">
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
            routerLink="/resources"
            routerLinkActive="active"
            (click)="mobileOpen.set(false)"
            >Resources</a
          >
          <a
            routerLink="/contact"
            routerLinkActive="active"
            (click)="mobileOpen.set(false)"
            >Contact</a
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
      background-color: rgba(247, 245, 240, 0.94);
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
      flex-direction: column;
      align-items: flex-start;
      line-height: 1;
      flex-shrink: 0;
    }

    .brand-mark {
      font-family: var(--font-serif);
      font-size: 28px;
      font-weight: 600;
      letter-spacing: 0.06em;
      color: var(--text-primary);
      line-height: 0.9;
    }

    .brand-sub {
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.32em;
      text-transform: uppercase;
      color: var(--accent-brass);
      margin-top: 4px;
      padding-left: 1px;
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
      border: 1px solid var(--bg-ink);
      color: var(--bg-ink);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      border-radius: var(--radius-sm);
      transition: background-color 0.2s ease, color 0.2s ease;
    }

    .nav-cta:hover {
      background-color: var(--bg-ink);
      color: var(--text-on-dark);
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
      .menu-toggle {
        display: flex;
      }

      .main-nav {
        display: none;
        position: absolute;
        top: 78px;
        left: 0;
        right: 0;
        background-color: var(--bg-paper);
        border-bottom: 1px solid var(--border-hairline);
        flex-direction: column;
        align-items: flex-start;
        padding: 20px 24px 28px;
        gap: 16px;
      }

      .main-nav.open {
        display: flex;
      }
    }
  `,
})
export class HeaderComponent {
  readonly mobileOpen = signal(false);
}
