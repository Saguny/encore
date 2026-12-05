import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export type DiscoverStatus = 'ok' | 'pending' | 'no_taste';

export type DiscoverArtist = {
  id: number;
  name: string;
  type: string | null;
  country: string | null;
  disambiguation: string | null;
  image: string | null;
  genres: string[];
};

export type DiscoverBecause = {
  id: number;
  name: string;
};

export type DiscoverItem = {
  artist: DiscoverArtist;
  because: DiscoverBecause;
};

export type DiscoverResponse = {
  status: DiscoverStatus;
  items: DiscoverItem[];
};

@Injectable({
  providedIn: 'root',
})
export class DiscoverService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:8000';

  getDiscover(): Observable<DiscoverResponse> {
    return this.http.get<DiscoverResponse>(`${this.apiUrl}/api/discover`, { withCredentials: true });
  }

  refresh(): Observable<DiscoverResponse> {
    return this.http.post<DiscoverResponse>(`${this.apiUrl}/api/discover/refresh`, {}, { withCredentials: true });
  }

  dismiss(artistId: number): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/api/discover/${artistId}/dismiss`, {}, { withCredentials: true });
  }

  encore(artistId: number): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/api/artist/${artistId}/encore`, {}, { withCredentials: true });
  }

  removeEncore(artistId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/api/artist/${artistId}/encore`, { withCredentials: true });
  }
}
