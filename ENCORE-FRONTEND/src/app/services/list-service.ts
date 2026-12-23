import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { SampleDataService } from './sample-data-service';

export type ListType = 'artist' | 'log';
export type ListVisibility = 'private' | 'public';

export type ListUser = {
  id: number;
  username: string;
  avatar_url: string | null;
};

export type ListArtist = {
  id: number;
  name: string;
  image: string | null;
};

export type ListLog = {
  id: number;
  type: 'show' | 'festival';
  name: string | null;
  venue: string | null;
  city: string | null;
  country: string | null;
  date_start: string;
  rating: number | null;
  snapshot_url: string | null;
  user: ListUser;
  artists: string[];
};

export type ListSummary = {
  id: number;
  type: ListType;
  title: string;
  description: string | null;
  is_ranked: boolean;
  visibility: ListVisibility;
  featured: boolean;
  user: ListUser;
  preview: string[];
  item_count: number;
  created_at: string;
  updated_at: string;
};

export type ListDetail = ListSummary & {
  artists: ListArtist[];
  logs: ListLog[];
};

export type ListCreate = {
  type: ListType;
  title: string;
  description?: string | null;
  is_ranked?: boolean;
  visibility?: ListVisibility;
  featured?: boolean;
  items?: number[];
};

export type ListUpdate = {
  title?: string;
  description?: string | null;
  is_ranked?: boolean;
  visibility?: ListVisibility;
  featured?: boolean;
  items?: number[];
};

export type ListFilter = {
  q?: string;
  username?: string;
  featured?: boolean;
  type?: ListType;
  limit?: number;
  offset?: number;
};

@Injectable({
  providedIn: 'root',
})
export class ListService {
  private http = inject(HttpClient);
  private sampleData = inject(SampleDataService);
  private apiUrl = 'http://localhost:8000';

  private filterSampleLists(filter: ListFilter): ListSummary[] {
    let items = [...this.sampleData.listSummaries];
    if (filter.username) {
      const target = filter.username.trim().toLowerCase();
      items = items.filter((l) => l.user.username.toLowerCase() === target);
    }
    if (filter.q) {
      const q = filter.q.trim().toLowerCase();
      items = items.filter(
        (l) => l.title.toLowerCase().includes(q) || (l.description ?? '').toLowerCase().includes(q)
      );
    }
    if (filter.featured !== undefined) {
      items = items.filter((l) => l.featured === filter.featured);
    }
    if (filter.type) {
      items = items.filter((l) => l.type === filter.type);
    }
    const offset = filter.offset ?? 0;
    const sliced = items.slice(offset);
    return filter.limit !== undefined ? sliced.slice(0, filter.limit) : sliced;
  }

  getLists(filter: ListFilter = {}): Observable<ListSummary[]> {
    let params = new HttpParams();
    if (filter.q) params = params.set('q', filter.q);
    if (filter.username) params = params.set('username', filter.username);
    if (filter.featured !== undefined) params = params.set('featured', String(filter.featured));
    if (filter.type) params = params.set('type', filter.type);
    if (filter.limit !== undefined) params = params.set('limit', String(filter.limit));
    if (filter.offset !== undefined) params = params.set('offset', String(filter.offset));

    const req$ = this.http.get<ListSummary[]>(`${this.apiUrl}/api/list`, { params, withCredentials: true });
    if (!this.sampleData.enabled) {
      return req$;
    }

    return req$.pipe(
      map((res) => {
        const list = Array.isArray(res) ? res : [];
        const existingIds = new Set(list.map((l) => l.id));
        const extraSamples = this.filterSampleLists(filter).filter((s) => !existingIds.has(s.id));
        return [...list, ...extraSamples];
      }),
      catchError(() => of(this.filterSampleLists(filter)))
    );
  }

  getUserLists(username: string, type?: ListType): Observable<ListSummary[]> {
    return this.getLists({ username, type, limit: 100 });
  }

  getFeaturedLists(limit = 20): Observable<ListSummary[]> {
    return this.getLists({ featured: true, limit });
  }

  getList(listId: number): Observable<ListDetail> {
    if (this.sampleData.enabled) {
      const sampleMatch = this.sampleData.listDetails.find((l) => l.id === listId);
      if (sampleMatch) {
        return of(sampleMatch);
      }
    }

    return this.http.get<ListDetail>(`${this.apiUrl}/api/list/${listId}`, { withCredentials: true });
  }

  createList(list: ListCreate): Observable<ListDetail> {
    return this.http.post<ListDetail>(`${this.apiUrl}/api/list`, list, { withCredentials: true });
  }

  editList(listId: number, changes: ListUpdate): Observable<ListDetail> {
    return this.http.patch<ListDetail>(`${this.apiUrl}/api/list/${listId}`, changes, { withCredentials: true });
  }

  deleteList(listId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/api/list/${listId}`, { withCredentials: true });
  }

  searchArtists(query: string, limit = 10): Observable<any[]> {
    const params = new HttpParams().set('q', query).set('limit', String(limit));
    return this.http.get<any[]>(`${this.apiUrl}/api/artist/search`, { params, withCredentials: true });
  }

  getUserLogs(username: string, limit = 100): Observable<any[]> {
    const params = new HttpParams().set('username', username).set('limit', String(limit));
    const req$ = this.http.get<any[]>(`${this.apiUrl}/api/log`, { params, withCredentials: true });
    if (!this.sampleData.enabled) {
      return req$;
    }

    const sampleUserLogs = this.sampleData.shows.filter(
      (s) => (s.user?.username ?? '').toLowerCase() === username.trim().toLowerCase()
    );

    return req$.pipe(
      map((res) => {
        const list = Array.isArray(res) ? res : [];
        const existingIds = new Set(list.map((l: any) => l?.id));
        const extra = sampleUserLogs.filter((s) => !existingIds.has(s.id));
        return [...list, ...extra].slice(0, limit);
      }),
      catchError(() => of(sampleUserLogs.slice(0, limit)))
    );
  }
}