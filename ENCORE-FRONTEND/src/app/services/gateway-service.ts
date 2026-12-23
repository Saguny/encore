import { Service, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, shareReplay, tap } from 'rxjs';
import { CustomizationService } from './customization-service';
import { SettingsService, CurrencyCode, DecimalSeparator, TimeFormat } from './settings-service';
import { OverlayService } from './overlay-service';
import { ToastService } from './toast-service';

export type UserLinks = {
  spotify?: string;
  appleMusic?: string;
  rateYourMusic?: string;
  lastFm?: string;
  soundCloud?: string;
  bandcamp?: string;
  albumOfTheYear?: string;
};

export type User = {
  id: number;
  username: string;
  email: string;
  role: 'user' | 'admin' | 'curator';
  avatar_url?: string;
  banner_url?: string;
  background_color?: string;
  accent_color?: string;
  bio?: string;
  country?: string;
  links?: UserLinks;
  email_verified?: boolean;
  currency?: CurrencyCode;
  decimal_separator?: DecimalSeparator;
  time_format?: TimeFormat;
};

export type UserUpdate = {
  background_color?: string;
  accent_color?: string;
  avatar_url?: string;
  banner_url?: string;
  bio?: string;
  country?: string;
  links?: UserLinks;
  currency?: CurrencyCode;
  decimal_separator?: DecimalSeparator;
  time_format?: TimeFormat;
};

@Service()
export class GatewayService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private customization = inject(CustomizationService);
  private settings = inject(SettingsService);
  private overlay = inject(OverlayService);
  private toast = inject(ToastService);
  private platformId = inject(PLATFORM_ID);
  private apiUrl = 'http://localhost:8000';

  isLoggedIn = signal<boolean>(false);
  username = signal<string>('');
  emailUnverified = signal<boolean>(false);

  private profileRequest: Observable<any> | null = null;
  private profileRequestAt = 0;
  private readonly profileCacheMs = 5000;

  constructor() {
    this.customization.registerBackendSync((patch) => {
      if (this.isLoggedIn()) {
        this.editProfile(patch).subscribe({
          error: (err) => console.error('Failed to save theme to backend', err),
        });
      }
    });

    this.settings.registerBackendSync((patch) => {
      if (this.isLoggedIn()) {
        this.editProfile(patch).subscribe({
          error: (err) => console.error('Failed to save settings to backend', err),
        });
      }
    });

    if (isPlatformBrowser(this.platformId)) {
      const savedLoggedIn = localStorage.getItem('loggedIn') === '1';
      const savedUsername = localStorage.getItem('username') || '';
      if (savedLoggedIn) {
        this.isLoggedIn.set(true);
        this.username.set(savedUsername);
      }
      this.settings.loadSettings();
      this.checkSessionOnStartup();
    }
  }

  checkSessionOnStartup(): void {
    const hadLocalSession = isPlatformBrowser(this.platformId) && localStorage.getItem('loggedIn') === '1';

    this.getProfile().subscribe({
      next: (profile) => {
        if (profile) {
          this.applyProfile(profile);
          this.loadTheme();
          this.settings.applyBackendSettings(profile, false);
          if (profile.email_verified === false) {
            this.overlay.showOverlay('verify');
          }
        } else {
          this.handleInvalidSession(hadLocalSession);
        }
      },
      error: (err) => {
        if (err?.status === 401) {
          this.handleInvalidSession(hadLocalSession);
        }
      },
    });
  }

  private handleInvalidSession(hadLocalSession: boolean): void {
    this.cleanupLocalState(false);
    if (hadLocalSession) {
      this.toast.showToast("error", 'Session is invalid, please log in again');
      this.overlay.showOverlay('gateway');
    }
  }

  login(login: string, password: string): Observable<any> {
    const body = {
      login,
      password
    };

    return this.http.post<any>(`${this.apiUrl}/api/auth/login`, body, { withCredentials: true }).pipe(
      tap(() => {
        this.invalidateProfile();
        this.isLoggedIn.set(true);
        if (isPlatformBrowser(this.platformId)) {
          localStorage.setItem('loggedIn', '1');
        }
        this.loadProfile();
        this.loadTheme(true);
        this.loadUserSettings(true);
      })
    );
  }

  applyProfile(profile: { username?: string; email_verified?: boolean } | null): void {
    if (!profile?.username) return;
    this.emailUnverified.set(profile.email_verified === false);
    this.username.set(profile.username);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem('username', profile.username);
    }
  }

  loadProfile(): void {
    this.getProfile().subscribe({
      next: (profile) => {
        this.applyProfile(profile);
      },
      error: (err) => {
        console.error("Couldn't load profile", err);
      },
    });
  }

  loadUserSettings(persistLocal = false): void {
    this.getProfile().subscribe({
      next: (profile) => {
        if (profile) {
          this.settings.applyBackendSettings(profile, persistLocal);
        }
      },
      error: (err) => {
        console.error("Couldn't load user settings", err);
      },
    });
  }

  loadTheme(fromLogin = false): void {
    if (isPlatformBrowser(this.platformId)) {
      const savedBackgroundColor = localStorage.getItem("backgroundColor");
      const savedAccentColor = localStorage.getItem("accentColor");

      if (!fromLogin && this.isLoggedIn() && savedBackgroundColor && savedAccentColor) {
        this.customization.setBackgroundColor(this.customization.sanitizeBackgroundColor(savedBackgroundColor), true, false);
        this.customization.setAccentColor(this.customization.sanitizeAccentColor(savedAccentColor), true, false);
        return;
      }

      this.getProfile().subscribe({
        next: (profile) => {
          if (profile) {
            const bg = profile.background_color ? this.customization.sanitizeBackgroundColor(profile.background_color) : null;
            const accent = profile.accent_color ? this.customization.sanitizeAccentColor(profile.accent_color) : null;

            if (bg) {
              this.customization.setBackgroundColor(bg, true, false);
              if (fromLogin) {
                localStorage.setItem("backgroundColor", bg);
              }
            }
            if (accent) {
              this.customization.setAccentColor(accent, true, false);
              if (fromLogin) {
                localStorage.setItem("accentColor", accent);
              }
            }
            if (!bg && !accent) {
              this.customization.randomTheme();
            }
          } else {
            this.customization.randomTheme();
          }
        },
        error: () => {
          this.customization.randomTheme();
        },
      });
    }
  }

  register(username: string, email: string, password: string, invite_code: string): Observable<any> {
    const body = {
      username,
      email,
      password,
      invite_code,
    };

    return this.http.post<any>(`${this.apiUrl}/api/auth/register`, body, { withCredentials: true }).pipe(
      tap(() => {
        this.invalidateProfile();
        this.isLoggedIn.set(true);
        if (isPlatformBrowser(this.platformId)) {
          localStorage.setItem('loggedIn', '1');
        }
        this.loadProfile();
      })
    );
  }

  verifyEmail(code: string): Observable<void> {
    return this.http
      .post<void>(`${this.apiUrl}/api/auth/verify-email`, { code }, { withCredentials: true })
      .pipe(
        tap(() => {
          this.invalidateProfile();
          this.emailUnverified.set(false);
        })
      );
  }

  forgotPassword(email: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/api/auth/forgot-password`, { email });
  }

  resetPassword(email: string, code: string, new_password: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/api/auth/reset-password`, { email, code, new_password });
  }

  resendVerifyCode(): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/api/auth/verify-email/resend`, {}, { withCredentials: true });
  }

  logout() {
    return this.http.post<any>(`${this.apiUrl}/api/auth/logout`, {}, { withCredentials: true }).subscribe({
      next: () => {
        this.cleanupLocalState();
      },
      error: (err) => {
        console.error('logout failed', err);
        this.cleanupLocalState();
      },
    });
  }

  cleanupLocalState(navigateHome = true): void {
    this.invalidateProfile();
    this.isLoggedIn.set(false);
    this.username.set('');
    this.emailUnverified.set(false);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('authToken');
      localStorage.removeItem('loggedIn');
      localStorage.removeItem('username');
      localStorage.removeItem('backgroundColor');
      localStorage.removeItem('accentColor');
    }
    this.settings.clearLocalSettings();
    this.customization.randomTheme();
    if (navigateHome) {
      this.router.navigate(['/']);
    }
  }

  getProfile(): Observable<any> {
    const now = Date.now();
    if (!this.profileRequest || now - this.profileRequestAt > this.profileCacheMs) {
      this.profileRequestAt = now;
      this.profileRequest = this.http.get<any>(`${this.apiUrl}/api/user/me`, { withCredentials: true }).pipe(
        tap({ error: () => this.invalidateProfile() }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.profileRequest;
  }

  invalidateProfile(): void {
    this.profileRequest = null;
  }

  editProfile(payload: UserUpdate): Observable<any> {
    return this.http
      .patch<any>(`${this.apiUrl}/api/user/me`, payload, { withCredentials: true })
      .pipe(tap(() => this.invalidateProfile()));
  }

  getCurrency(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/api/currencies`, { withCredentials: true });
  }

  postInviteCode(invite_code: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/invite`, invite_code, { withCredentials: true });
  }
}