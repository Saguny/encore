import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { CustomizationService } from './customization-service';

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
  links?: UserLinks;
};

export type UserUpdate = {
  background_color?: string;
  accent_color?: string;
  avatar_url?: string;
  banner_url?: string;
  bio?: string;
  links?: UserLinks;
  currency?: string;
};

@Injectable({
  providedIn: 'root',
})
export class GatewayService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private customization = inject(CustomizationService);
  private platformId = inject(PLATFORM_ID);
  private apiUrl = 'http://localhost:8000';

  isLoggedIn = signal<boolean>(false);
  username = signal<string>('');

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.checkSessionOnStartup();
    }
  }

  checkSessionOnStartup(): void {
    this.getProfile().subscribe({
      next: (profile) => {
        if (profile && profile.username) {
          this.isLoggedIn.set(true);
          this.username.set(profile.username);
          this.loadColors();
        }
      },
      error: () => {
        this.isLoggedIn.set(false);
      },
    });
  }

  login(login: string, password: string): Observable<any> {
    const body = {
      login,
      password,
    };

    return this.http.post<any>(`${this.apiUrl}/api/auth/login`, body, { withCredentials: true }).pipe(
      tap(() => {
        this.isLoggedIn.set(true);
        this.loadProfile();
        this.loadColors();
      })
    );
  }

  loadProfile(): void {
    this.getProfile().subscribe({
      next: (profile) => {
        if (profile && profile.username) {
          this.username.set(profile.username);
        }
      },
      error: (err) => {
        console.error("Couldn't load profile", err);
      },
    });
  }

  loadColors(): void {
    this.getProfile().subscribe({
      next: (profile) => {
        if (profile && profile.background_color) {
          this.customization.setBackgroundColor(profile.background_color, false);
        }
        if (profile && profile.accent_color) {
          this.customization.setAccentColor(profile.accent_color, false);
        }
      }
    });
  }

  register(username: string, email: string, password: string, invite_code: string): Observable<any> {
    const body = {
      username,
      email,
      password,
      invite_code,
    };

    return this.http.post<any>(`${this.apiUrl}/api/auth/register`, body, { withCredentials: true });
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

  private cleanupLocalState(): void {
    this.isLoggedIn.set(false);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('authToken');
    }
    this.router.navigate(['/']);
  }

  getProfile(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/api/user/me`, { withCredentials: true });
  }

  editProfile(payload: UserUpdate): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/api/user/me`, payload, { withCredentials: true });
  }

  getCurrency(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/api/currencies`, { withCredentials: true });
  }

  postInviteCode(invite_code: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/invite`, invite_code, { withCredentials: true });
  }
}