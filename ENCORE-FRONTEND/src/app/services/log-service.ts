import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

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

@Injectable({
  providedIn: 'root',
})
export class LogService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:8000';

  log(show: Show): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/log`, show, { withCredentials: true });
  }

  getShows(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/api/log`, { withCredentials: true });
  }

  getSpecificShow(logId: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/api/log/${logId}`, { withCredentials: true });
  }

  editLog(logId: number, payload: Show): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/api/log/${logId}`, payload, { withCredentials: true });
  }

  deleteLog(logId: number): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/api/log/${logId}`, { withCredentials: true });
  }

  searchArtist(query: string): Observable<any> {
    const params = new HttpParams().set('q', query);
    return this.http.get<any>(`${this.apiUrl}/api/artist/search`, { params, withCredentials: true });
  }

  getArtist(artistId: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/api/artist/${artistId}`, { withCredentials: true });
  }
}