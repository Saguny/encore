import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BehaviorSubject, Observable, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { OverlayService } from './overlay-service';
import { ListService } from './list-service';
import { LogService } from './log-service';

export type SearchType = 'all' | 'shows' | 'lists' | 'artists' | 'users' | 'docs';
export type SearchResultType = 'show' | 'list' | 'artist' | 'user' | 'doc';

export type SearchState = {
  show: boolean;
  type?: SearchType;
};

export type SearchResult = {
  type: SearchResultType;
  title: string;
  description: string;
  link: string;
  picture?: string;
};

@Injectable({
  providedIn: 'root',
})
export class SearchService {
  private stateSubject = new BehaviorSubject<boolean>(false);
  public search$ = this.stateSubject.asObservable();

  private overlay = inject(OverlayService);
  private http = inject(HttpClient);
  private listService = inject(ListService);
  private logService = inject(LogService);
  private apiUrl = 'http://localhost:8000';

  private readonly docsItems: SearchResult[] = [
    { type: 'doc', title: 'Docs', description: 'Documentation', link: '/docs' },
    { type: 'doc', title: 'About', description: 'About Encore', link: '/about' },
    { type: 'doc', title: 'Changelog', description: 'Recent updates', link: '/changelog' },
    { type: 'doc', title: 'Legal', description: 'Legal notice & privacy', link: '/legal' },
  ];

  showSearch() {
    if (!this.overlay.current.show) {
      this.stateSubject.next(true);
    }
  }

  hideSearch() {
    this.stateSubject.next(false);
  }

  get current() {
    return this.stateSubject.value;
  }

  search(term: string, type: SearchType = 'all'): Observable<SearchResult[]> {
    const q = term.trim();
    if (!q) {
      return of([]);
    }

    const lower = q.toLowerCase();

    const users$ =
      type === 'all' || type === 'users'
        ? this.http
            .get<any[]>(`${this.apiUrl}/api/user/search`, {
              params: new HttpParams().set('q', q).set('limit', '20'),
              withCredentials: true,
            })
            .pipe(
              map((list) =>
                (Array.isArray(list) ? list : []).map(
                  (u): SearchResult => ({
                    type: 'user',
                    title: String(u.username ?? ''),
                    description:
                      [u.country, u.is_following ? 'Following' : null]
                        .filter(Boolean)
                        .join(' · ') || 'User',
                    link: `/user/${encodeURIComponent(String(u.username ?? ''))}`,
                    picture: u.avatar_url ?? undefined,
                  })
                )
              ),
              catchError(() => of([]))
            )
        : of([]);

    const artists$ =
      (type === 'all' || type === 'artists') && q.length >= 2
        ? this.http
            .get<any[]>(`${this.apiUrl}/api/artist/search`, {
              params: new HttpParams().set('q', q).set('limit', '10'),
              withCredentials: true,
            })
            .pipe(
              map((list) =>
                (Array.isArray(list) ? list : []).map(
                  (a): SearchResult => ({
                    type: 'artist',
                    title: String(a.name ?? ''),
                    description:
                      [a.type, a.country, a.disambiguation].filter(Boolean).join(' · ') || 'Artist',
                    link: `/artist/${a.id ?? encodeURIComponent(String(a.name ?? ''))}`,
                    picture: a.image ?? undefined,
                  })
                )
              ),
              catchError(() => of([]))
            )
        : of([]);

    const lists$ =
      type === 'all' || type === 'lists'
        ? this.listService.getLists({ limit: 50 }).pipe(
            map((all) =>
              (Array.isArray(all) ? all : [])
                .filter(
                  (l: any) =>
                    String(l?.title ?? '').toLowerCase().includes(lower) ||
                    String(l?.description ?? '').toLowerCase().includes(lower)
                )
                .map(
                  (l: any): SearchResult => ({
                    type: 'list',
                    title: String(l.title ?? 'Untitled List'),
                    description: l.description || `${l.type ?? 'list'} · ${l.item_count ?? 0} items`,
                    link: `/list/${l.id}`,
                    picture: Array.isArray(l.preview) ? l.preview[0] : undefined,
                  })
                )
            ),
            catchError(() => of([]))
          )
        : of([]);

    const shows$ =
      type === 'all' || type === 'shows'
        ? this.logService.getShows().pipe(
            map((res) => {
              const list = Array.isArray(res) ? res : Array.isArray(res?.logs) ? res.logs : [];
              return list
                .filter((s: any) => this.matchesShow(s, lower))
                .map((s: any): SearchResult => {
                  const artistSummary = this.formatShowArtists(s);
                  return {
                    type: 'show',
                    title: String(s.name ?? artistSummary ?? 'Untitled Show'),
                    description:
                      [artistSummary, s.venue, s.city, s.country, s.date_start]
                        .filter(Boolean)
                        .join(' · ') || 'Show',
                    link: `/log/${s.id}`,
                    picture: s.snapshot_url ?? s.photos?.[0]?.url ?? undefined,
                  };
                });
            }),
            catchError(() => of([]))
          )
        : of([]);

    const docs$: Observable<SearchResult[]> =
      type === 'all' || type === 'docs'
        ? of(
            this.docsItems.filter(
              (d) =>
                d.title.toLowerCase().includes(lower) || d.description.toLowerCase().includes(lower)
            )
          )
        : of([]);

    return forkJoin([shows$, artists$, users$, lists$, docs$]).pipe(
      map(([shows, artists, users, lists, docs]) => [...shows, ...artists, ...users, ...lists, ...docs])
    );
  }

  private extractShowArtistEntries(show: any): Array<{ name: string; role: 'headliner' | 'support' }> {
    const entries: Array<{ name: string; role: 'headliner' | 'support' }> = [];

    if (Array.isArray(show?.artists)) {
      for (const a of show.artists) {
        if (typeof a === 'string') {
          if (a.trim()) entries.push({ name: a.trim(), role: 'headliner' });
        } else if (a && typeof a.name === 'string' && a.name.trim()) {
          const r = String(a.role ?? '').toLowerCase();
          const isSupport = r === 'support' || r === 'supporting' || r === 'opener' || r === 'opening';
          entries.push({ name: a.name.trim(), role: isSupport ? 'support' : 'headliner' });
        }
      }
    }

    for (const n of show?.headliner_names ?? []) {
      if (typeof n === 'string' && n.trim()) {
        entries.push({ name: n.trim(), role: 'headliner' });
      }
    }

    for (const n of show?.support_names ?? []) {
      if (typeof n === 'string' && n.trim()) {
        entries.push({ name: n.trim(), role: 'support' });
      }
    }

    for (const h of show?.headliners ?? []) {
      if (h && typeof h === 'object' && typeof h.name === 'string' && h.name.trim()) {
        entries.push({ name: h.name.trim(), role: 'headliner' });
      }
    }

    for (const sup of show?.supports ?? []) {
      if (sup && typeof sup === 'object' && typeof sup.name === 'string' && sup.name.trim()) {
        entries.push({ name: sup.name.trim(), role: 'support' });
      }
    }

    // Deduplizieren nach Name + Role
    const seen = new Set<string>();
    return entries.filter((item) => {
      const key = `${item.role}:${item.name.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private matchesShow(show: any, lowerQuery: string): boolean {
    const textMatch =
      String(show?.name ?? '').toLowerCase().includes(lowerQuery) ||
      String(show?.city ?? '').toLowerCase().includes(lowerQuery) ||
      String(show?.venue ?? '').toLowerCase().includes(lowerQuery) ||
      String(show?.country ?? '').toLowerCase().includes(lowerQuery);

    if (textMatch) return true;

    const artists = this.extractShowArtistEntries(show);
    return artists.some((a) => a.name.toLowerCase().includes(lowerQuery));
  }

  private formatShowArtists(show: any): string {
    const entries = this.extractShowArtistEntries(show);
    if (!entries.length) return '';

    const headliners = entries.filter((e) => e.role === 'headliner').map((e) => e.name);
    const supports = entries.filter((e) => e.role === 'support').map((e) => e.name);

    const parts: string[] = [];
    if (headliners.length) parts.push(headliners.join(', '));
    if (supports.length) parts.push(`Support: ${supports.join(', ')}`);
    return parts.join(' · ');
  }
}