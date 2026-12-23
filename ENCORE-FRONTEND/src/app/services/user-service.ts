import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { GatewayService } from './gateway-service';

export type UserLinks = {
  spotify: string | null;
  appleMusic: string | null;
  rateYourMusic: string | null;
  lastFm: string | null;
  soundCloud: string | null;
  bandcamp: string | null;
  albumOfTheYear: string | null;
};

export type UserProfile = {
  id: number;
  username: string;
  email?: string;
  role?: string;
  avatar_url: string | null;
  banner_url: string | null;
  background_color: string | null;
  accent_color: string | null;
  bio: string | null;
  country: string | null;
  links: UserLinks;
  email_verified?: boolean;
  is_following?: boolean;
  currency?: string | null;
  decimal_separator?: 'comma' | 'point' | string | null;
  time_format?: '12h' | '24h' | string | null;
};

export type UserProfileUpdate = Partial<{
  username: string;
  email: string;
  avatar_url: string | null;
  banner_url: string | null;
  background_color: string | null;
  accent_color: string | null;
  bio: string | null;
  country: string | null;
  links: Partial<UserLinks>;
  currency: string | null;
  decimal_separator: string | null;
  time_format: string | null;
}>;

export type FollowUser = {
  id: number;
  username: string;
  avatar_url: string | null;
  country?: string | null;
  is_following?: boolean;
};

export type InviteCodeResponse = {
  code: string;
};

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private http = inject(HttpClient);
  private gateway = inject(GatewayService);
  private apiUrl = 'http://localhost:8000';

  getMe(): Observable<UserProfile> {
    if (typeof (this.gateway as any).getProfile === 'function') {
      return (this.gateway as any).getProfile();
    }
    return this.http.get<UserProfile>(`${this.apiUrl}/api/user/me`, {
      withCredentials: true,
    });
  }

  updateMe(payload: UserProfileUpdate): Observable<UserProfile> {
    return this.http
      .patch<UserProfile>(`${this.apiUrl}/api/user/me`, payload, {
        withCredentials: true,
      })
      .pipe(
        tap((profile) => {
          this.gateway.invalidateProfile();
          this.gateway.applyProfile(profile);
        })
      );
  }

  changePassword(current_password: string, new_password: string): Observable<void> {
    return this.http.post<void>(
      `${this.apiUrl}/api/user/me/password`,
      { current_password, new_password },
      { withCredentials: true }
    );
  }

  requestEmailChange(new_email: string, current_password: string): Observable<void> {
    return this.http.post<void>(
      `${this.apiUrl}/api/user/me/email`,
      { new_email, current_password },
      { withCredentials: true }
    );
  }

  confirmEmailChange(code: string): Observable<void> {
    return this.http
      .post<void>(`${this.apiUrl}/api/user/me/email/confirm`, { code }, { withCredentials: true })
      .pipe(
        tap(() => {
          this.gateway.invalidateProfile();
          this.gateway.emailUnverified.set(false);
        })
      );
  }

  getUserByUsername(username: string): Observable<UserProfile> {
    return this.http.get<UserProfile>(
      `${this.apiUrl}/api/user/${encodeURIComponent(username)}`,
      { withCredentials: true }
    );
  }

  follow(username: string): Observable<any> {
    return this.http.post(
      `${this.apiUrl}/api/user/${encodeURIComponent(username)}/follow`,
      {},
      { withCredentials: true }
    );
  }

  unfollow(username: string): Observable<any> {
    return this.http.delete(
      `${this.apiUrl}/api/user/${encodeURIComponent(username)}/follow`,
      { withCredentials: true }
    );
  }

  getFollowers(username: string, limit = 50, offset = 0): Observable<FollowUser[]> {
    const params = new HttpParams()
      .set('limit', String(limit))
      .set('offset', String(offset));

    return this.http.get<FollowUser[]>(
      `${this.apiUrl}/api/user/${encodeURIComponent(username)}/followers`,
      { params, withCredentials: true }
    );
  }

  getFollowing(username: string, limit = 50, offset = 0): Observable<FollowUser[]> {
    const params = new HttpParams()
      .set('limit', String(limit))
      .set('offset', String(offset));

    return this.http.get<FollowUser[]>(
      `${this.apiUrl}/api/user/${encodeURIComponent(username)}/following`,
      { params, withCredentials: true }
    );
  }

  createInviteCode(): Observable<string> {
    return this.http
      .post<InviteCodeResponse>(`${this.apiUrl}/api/invite`, {}, { withCredentials: true })
      .pipe(map((res) => String(res?.code ?? '').trim()));
  }
}