import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { SampleDataService } from './sample-data-service';

export type ShowLocation = {
  country: string;
  city: string;
  venue: string | null;
};

export type Ticket = {
  cost: number | null;
  tier: string | null;
};

export type MerchItem = {
  item: string;
  price: number;
};

export type Photo = {
  url: string;
  caption?: string;
};

export type Show = {
  venue?: string;
  city: string;
  country: string;
  date_start: string;
  time_start?: string;
  date_end?: string;
  time_end?: string;
  rating?: number;
  notes?: string;
  favorite_moment?: string;
  tags?: string[];
  price?: number;
  ticket_tier?: string;
  travel_cost?: number;
  other_cost?: number;
  merch?: MerchItem[];
  snapshot_url?: string;
  photos?: Photo[];
  type: 'show' | 'festival';
  name: string;
  headliners: number[];
  supports?: number[];
};

export type LogEntryArtist = {
  id?: number;
  artist_id?: number;
  name?: string;
  role?: 'headliner' | 'headlining' | 'support' | 'supporting' | string;
};

export type LogEntryDetail = {
  id: number;
  user_id?: number;
  type: 'show' | 'festival' | string;
  name: string;
  venue?: string | null;
  city: string;
  country: string;
  date_start: string;
  date_end?: string | null;
  time_start?: string | null;
  time_end?: string | null;
  rating?: number | null;
  notes?: string | null;
  favorite_moment?: string | null;
  tags?: string[] | Record<string, unknown> | null;
  price?: number | null;
  currency?: string | null;
  ticket_tier?: string | null;
  travel_cost?: number | null;
  other_cost?: number | null;
  merch?: MerchItem[];
  snapshot_url?: string | null;
  photos?: Photo[];
  created_at?: string;
  user?: {
    id?: number;
    username?: string;
    display_name?: string;
    avatar_url?: string | null;
  };
  artists?: LogEntryArtist[];
  headliners?: Array<number | LogEntryArtist>;
  supports?: Array<number | LogEntryArtist>;
  headliner_names?: string[];
  support_names?: string[];
};

@Injectable({
  providedIn: 'root',
})
export class LogService {
  private http = inject(HttpClient);
  private sampleData = inject(SampleDataService);
  private apiUrl = 'http://localhost:8000';

  log(show: Show): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/log`, show, { withCredentials: true });
  }

  getShows(): Observable<any> {
    if (!this.sampleData.enabled) {
      return this.http.get<any>(`${this.apiUrl}/api/log`, { withCredentials: true });
    }

    return this.http.get<any>(`${this.apiUrl}/api/log`, { withCredentials: true }).pipe(
      map((res) => {
        const list = Array.isArray(res) ? res : Array.isArray(res?.logs) ? res.logs : [];
        const existingIds = new Set(list.map((item: any) => item?.id));
        const extraSamples = this.sampleData.shows.filter((s) => !existingIds.has(s.id));
        const merged = [...list, ...extraSamples];
        return Array.isArray(res) ? merged : { ...(res ?? {}), logs: merged };
      }),
      catchError(() => of(this.sampleData.shows))
    );
  }

  getSpecificShow(logId: number): Observable<LogEntryDetail> {
    if (this.sampleData.enabled) {
      const sampleMatch = this.sampleData.shows.find((s) => s.id === logId);
      if (sampleMatch) {
        return of(sampleMatch);
      }
    }

    return this.http.get<LogEntryDetail>(`${this.apiUrl}/api/log/${logId}`, { withCredentials: true });
  }

  editLog(logId: number, payload: Show): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/api/log/${logId}`, payload, { withCredentials: true });
  }

  deleteLog(logId: number): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/api/log/${logId}`, { withCredentials: true });
  }

  getArtist(artistId: number): Observable<any> {
    if (this.sampleData.enabled) {
      const sampleArtist = this.sampleData.getArtistById(artistId);
      if (sampleArtist) {
        return of({ artist: sampleArtist, ...sampleArtist });
      }
    }

    return this.http.get<any>(`${this.apiUrl}/api/artist/${artistId}`, { withCredentials: true });
  }

  searchArtist(query: string): Observable<any> {
    const params = new HttpParams().set('q', query);
    const req$ = this.http.get<any>(`${this.apiUrl}/api/artist/search`, { params, withCredentials: true });

    if (!this.sampleData.enabled) {
      return req$;
    }

    const sampleMatches = this.sampleData.searchArtists(query);
    return req$.pipe(
      map((res) => {
        const list = Array.isArray(res)
          ? res
          : Array.isArray(res?.results)
            ? res.results
            : Array.isArray(res?.artists)
              ? res.artists
              : [];
        const existingIds = new Set(list.map((item: any) => item?.id));
        const extra = sampleMatches.filter((a) => !existingIds.has(a.id));
        const merged = [...list, ...extra];

        if (Array.isArray(res)) return merged;
        if (res && typeof res === 'object') {
          return { ...res, artists: merged, results: merged };
        }
        return merged;
      }),
      catchError(() => of(sampleMatches))
    );
  }
}