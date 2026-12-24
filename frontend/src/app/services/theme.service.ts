import { Injectable, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

const THEME_COOKIE = 'cdr_theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<ThemeMode>('light');

  constructor() {
    const initial = this.readThemeCookie() ?? this.detectSystemTheme();
    this.setTheme(initial);
  }

  toggle(): void {
    this.setTheme(this.theme() === 'light' ? 'dark' : 'light');
  }

  setTheme(mode: ThemeMode): void {
    this.theme.set(mode);
    this.writeThemeCookie(mode);
    document.documentElement.setAttribute('data-theme', mode);
  }

  private readThemeCookie(): ThemeMode | null {
    const match = document.cookie
      .split('; ')
      .find((row) => row.startsWith(`${THEME_COOKIE}=`));
    if (!match) return null;
    const value = decodeURIComponent(match.split('=')[1] ?? '');
    return value === 'dark' || value === 'light' ? value : null;
  }

  private writeThemeCookie(mode: ThemeMode): void {
    document.cookie = `${THEME_COOKIE}=${encodeURIComponent(mode)}; path=/; max-age=31536000; SameSite=Lax`;
  }

  private detectSystemTheme(): ThemeMode {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }
}
