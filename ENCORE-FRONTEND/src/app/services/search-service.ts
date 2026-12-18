import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BehaviorSubject, Observable, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { OverlayService } from './overlay-service';
import { ListService } from './list-service';
import { LogService, LogEntryDetail } from './log-service';

export type SearchType = 'all' | 'shows' | 'logs' | 'lists' | 'artists' | 'users' | 'docs';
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
                  description: [u.country, u.is_following ? 'Following' : null].filter(Boolean).join(' ★ '),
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
                  description: [a.country, this.formatArtistGenres(a)].filter(Boolean).join(' ★ '),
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
                  description: l.description || `${l.item_count ?? 0} items`,
                  link: `/list/${l.id}`,
                  picture: Array.isArray(l.preview) ? l.preview[0] : undefined,
                })
              )
          ),
          catchError(() => of([]))
        )
        : of([]);

    const shows$ =
      type === 'all' || type === 'shows' || type === 'logs'
        ? this.logService.getShows().pipe(
          map((res) => {
            const list: LogEntryDetail[] = Array.isArray(res)
              ? res
              : Array.isArray(res?.logs)
                ? res.logs
                : [];
            return list
              .filter((s) => this.matchesShow(s, lower))
              .map((s): SearchResult => {
                const loggedBy = this.extractShowLogger(s);
                const place = [s.venue, s.city, s.country].filter(Boolean).join(', ');
                return {
                  type: 'show',
                  title: String(s.name ?? 'Untitled Log'),
                  description: [place, s.date_start, loggedBy ? `logged by ${loggedBy}` : '']
                    .filter(Boolean)
                    .join(' ★ '),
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

  private extractShowLogger(show: LogEntryDetail & Record<string, any>): string {
    const candidate =
      show?.user?.username ??
      '';
    return typeof candidate === 'string' ? candidate.trim() : '';
  }

  private formatArtistGenres(artist: any): string {
    const raw = artist?.genres ?? artist?.genre ?? artist?.tags ?? artist?.styles;
    let text = '';

    if (Array.isArray(raw)) {
      text = raw
        .map((g: any) => (typeof g === 'string' ? g.trim() : String(g?.name ?? '').trim()))
        .filter(Boolean)
        .join(', ');
    } else if (typeof raw === 'string') {
      text = raw.trim();
    }

    if (!text && typeof artist?.disambiguation === 'string') {
      text = artist.disambiguation.trim();
    }

    if (!text) return '';

    return text
      .split(/\s*[·|]\s*/)
      .map((part) =>
        part
          .replace(/\b(person|artist|artists|group|band|duo|trio|orchestra|choir)\b/gi, '')
          .replace(/\s{2,}/g, ' ')
          .replace(/^[,\s/-]+|[,\s/-]+$/g, '')
          .trim()
      )
      .filter(Boolean)
      .join(', ');
  }

  private matchesShow(show: LogEntryDetail & Record<string, any>, lowerQuery: string): boolean {
    const loggedBy = this.extractShowLogger(show).toLowerCase();
    return (
      String(show?.name ?? '').toLowerCase().includes(lowerQuery) ||
      String(show?.city ?? '').toLowerCase().includes(lowerQuery) ||
      String(show?.venue ?? '').toLowerCase().includes(lowerQuery) ||
      String(show?.country ?? '').toLowerCase().includes(lowerQuery) ||
      String(show?.date_start ?? '').toLowerCase().includes(lowerQuery) ||
      loggedBy.includes(lowerQuery)
    );
  }
}