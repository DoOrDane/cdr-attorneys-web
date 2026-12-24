import { Component, OnInit, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { HeaderComponent } from './components/header/header';
import { FooterComponent } from './components/footer/footer';
import { CookieConsentComponent } from './components/cookie-consent/cookie-consent';
import { MobileBarComponent } from './components/mobile-bar/mobile-bar';
import { ApiService } from './services/api.service';
import { ThemeService } from './services/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HeaderComponent, FooterComponent, CookieConsentComponent, MobileBarComponent],
  template: `
    <div class="app-shell">
      <a class="skip-link" href="#main-content">Skip to main content</a>
      @if (!isAdminRoute()) {
        <app-header />
      }
      <main id="main-content" class="main-content" tabindex="-1">
        <router-outlet />
      </main>
      @if (!isAdminRoute()) {
        <app-footer />
        <app-mobile-bar />
        <app-cookie-consent />
      }
    </div>
  `,
  styles: `
    .app-shell {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      padding-bottom: 58px;
    }

    .main-content {
      flex: 1;
    }
  `,
})
export class App implements OnInit {
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly theme = inject(ThemeService);
  readonly isAdminRoute = signal(this.router.url.startsWith('/admin'));

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.isAdminRoute.set(e.urlAfterRedirects.startsWith('/admin'));
      });
  }

  ngOnInit(): void {
    this.api.loadSiteContent();
    void this.theme.theme();
  }
}
