import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';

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
  venue?: string | null;
  city: string;
  country: string;
  date_start: string;
  time_start?: string | null;
  date_end?: string | null;
  time_end?: string | null;
  rating?: number | null;
  notes?: string | null;
  favorite_moment?: string | null;
  tags?: string[];
  price?: number | null;
  ticket_tier?: string | null;
  travel_cost?: number | null;
  other_cost?: number | null;
  merch?: MerchItem[];
  snapshot_url?: string | null;
  photos?: Photo[];
  type: 'show' | 'festival';
  name: string;
  headliners?: number[];
  supports?: number[];
  artists?: number[];
};

export type FestivalLogInput = Omit<Show, 'type' | 'headliners' | 'supports'> & {
  artists?: number[];
  headliners?: number[];
};

export type LogEntryArtist = {
  id?: number;
  artist_id?: number;
  name?: string;
  role?: 'headliner' | 'headlining' | 'support' | 'supporting' | string;
  image?: string | null;
  photos?: string[] | null;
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

export type ArtistPreview = {
  id: number | null;
  deezer_id: number | null;
  name: string;
  country: string | null;
  disambiguation: string | null;
  image: string | null;
};

@Injectable({
  providedIn: 'root',
})
export class LogService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:8000';

  private buildFestivalPayload(input: FestivalLogInput): Show {
    const { artists, headliners, ...rest } = input;
    const combinedHeadliners = Array.from(
      new Set([...(headliners ?? []), ...(artists ?? [])])
    );

    return {
      ...rest,
      type: 'festival',
      headliners: combinedHeadliners,
    };
  }

  log(show: Show): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/log`, show, { withCredentials: true });
  }

  logFestival(input: FestivalLogInput): Observable<any> {
    return this.log(this.buildFestivalPayload(input));
  }

  searchShows(query: string, limit = 50): Observable<LogEntryDetail[]> {
    const params = new HttpParams().set('q', query).set('limit', String(limit));
    return this.http.get<LogEntryDetail[]>(`${this.apiUrl}/api/log`, { params, withCredentials: true });
  }

  getSpecificShow(logId: number): Observable<LogEntryDetail> {
    return this.http.get<LogEntryDetail>(`${this.apiUrl}/api/log/${logId}`, { withCredentials: true });
  }

  editLog(logId: number, payload: Show): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/api/log/${logId}`, payload, { withCredentials: true });
  }

  editFestivalLog(logId: number, input: FestivalLogInput): Observable<any> {
    return this.editLog(logId, this.buildFestivalPayload(input));
  }

  deleteLog(logId: number): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/api/log/${logId}`, { withCredentials: true });
  }

  getArtistLogs(artistId: number, when: 'past' | 'upcoming', limit = 8): Observable<any[]> {
    const params = new HttpParams()
      .set('artist_id', artistId)
      .set('when', when)
      .set('limit', limit);
    return this.http.get<any[]>(`${this.apiUrl}/api/log`, { params, withCredentials: true });
  }

  getArtist(artistId: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/api/artist/${artistId}`, { withCredentials: true });
  }

  importDeezerArtist(deezerId: number): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.apiUrl}/api/artist/deezer/${deezerId}`, {}, { withCredentials: true });
  }

  searchArtist(query: string): Observable<ArtistPreview[]> {
    const params = new HttpParams().set('q', query.trim().slice(0, 100));
    return this.http.get<ArtistPreview[]>(`${this.apiUrl}/api/artist/preview`, { params, withCredentials: true });
  }

  resolveArtist(artist: Pick<ArtistPreview, 'id' | 'deezer_id'>): Observable<number> {
    return artist.id !== null
      ? of(artist.id)
      : this.importDeezerArtist(artist.deezer_id!).pipe(map((res) => res.id));
  }
}
