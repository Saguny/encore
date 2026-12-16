import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BehaviorSubject, Observable, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { OverlayService } from './overlay-service';
import { ListService } from './list-service';
import { LogService } from './log-service';

export type SearchType = 'all' | 'shows' | 'lists' | 'artists' | 'users' | 'docs';

export type SearchState = {
  show: boolean;
  type?: SearchType;
};

export type SearchResult = {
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
    { title: 'Docs', description: 'Documentation', link: '/docs' },
    { title: 'About', description: 'About Encore', link: '/about' },
    { title: 'Changelog', description: 'Recent updates', link: '/changelog' },
    { title: 'Legal', description: 'Legal notice & privacy', link: '/legal' },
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
                    title: String(u.username ?? ''),
                    description: [u.country, u.is_following ? 'Following' : null]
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
                .filter(
                  (s: any) =>
                    String(s?.name ?? '').toLowerCase().includes(lower) ||
                    String(s?.city ?? '').toLowerCase().includes(lower) ||
                    String(s?.venue ?? '').toLowerCase().includes(lower)
                )
                .map(
                  (s: any): SearchResult => ({
                    title: String(s.name ?? 'Untitled Show'),
                    description:
                      [s.venue, s.city, s.country, s.date_start].filter(Boolean).join(' · ') || 'Show',
                    link: `/log/${s.id}`,
                    picture: s.snapshot_url ?? s.photos?.[0]?.url ?? undefined,
                  })
                );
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

    return forkJoin([users$, artists$, lists$, shows$, docs$]).pipe(
      map(([users, artists, lists, shows, docs]) => [...users, ...artists, ...lists, ...shows, ...docs])
    );
  }
}