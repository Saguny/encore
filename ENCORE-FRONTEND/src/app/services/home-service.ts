import { Service, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ListSummary } from './list-service';

export type HomeLogArtist = {
  id: number;
  name: string;
  role: 'headliner' | 'support';
  image: string | null;
  photos?: string[];
};

export type HomeLog = {
  id: number;
  type: 'show' | 'festival';
  name: string | null;
  venue: string | null;
  city: string | null;
  country: string | null;
  date_start: string;
  date_end: string | null;
  snapshot_url: string | null;
  user: { id: number; username: string; avatar_url: string | null };
  artists: HomeLogArtist[];
};

export type FeedItem = {
  kind: 'log' | 'list';
  created_at: string;
  log: HomeLog | null;
  list: ListSummary | null;
};

export type PopularArtist = {
  id: number;
  name: string;
  image: string | null;
  recent_count: number;
  total_count: number;
};

@Service()
export class HomeService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:8000';

  getMyUpcomingShows(username: string, limit = 8): Observable<HomeLog[]> {
    const params = new HttpParams().set('username', username).set('when', 'upcoming').set('limit', limit);
    return this.http.get<HomeLog[]>(`${this.apiUrl}/api/log`, { params, withCredentials: true });
  }

  getFeed(limit = 8): Observable<FeedItem[]> {
    const params = new HttpParams().set('limit', limit);
    return this.http.get<FeedItem[]>(`${this.apiUrl}/api/feed`, { params, withCredentials: true });
  }

  getFriendsUpcomingShows(limit = 8): Observable<HomeLog[]> {
    const params = new HttpParams().set('when', 'upcoming').set('limit', limit);
    return this.http.get<HomeLog[]>(`${this.apiUrl}/api/feed/shows`, { params, withCredentials: true });
  }

  getPopularArtists(limit = 8): Observable<PopularArtist[]> {
    const params = new HttpParams().set('days', 7).set('limit', limit);
    return this.http.get<PopularArtist[]>(`${this.apiUrl}/api/artist/popular`, { params, withCredentials: true });
  }
}
