import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap, takeUntil, tap } from 'rxjs/operators';
import { LogEntryArtist, LogEntryDetail, LogService, MerchItem } from '../services/log-service';

@Component({
  selector: 'app-log-entry-component',
  imports: [RouterLink],
  templateUrl: './log-entry-component.html',
  styleUrl: './log-entry-component.css',
})
export class LogEntryComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly logs = inject(LogService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  entry: LogEntryDetail | null = null;
  resolvedHeadliners: string[] = [];
  resolvedSupports: string[] = [];
  isLoading = true;
  errorMessage: string | null = null;
  activeSection: 'essentials' | 'review' | 'costs' = 'essentials';

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        takeUntil(this.destroy$),
        tap(() => {
          this.isLoading = true;
          this.errorMessage = null;
          this.entry = null;
          this.resolvedHeadliners = [];
          this.resolvedSupports = [];
          this.cdr.markForCheck();
        }),
        switchMap((params) => {
          const rawId = params.get('id')?.trim();
          const logId = rawId ? Number(rawId) : NaN;

          if (!rawId || !Number.isInteger(logId) || logId <= 0) {
            this.errorMessage = 'Invalid log ID.';
            this.isLoading = false;
            this.cdr.detectChanges();
            return of(null);
          }

          return this.logs.getSpecificShow(logId).pipe(
            switchMap((rawResponse) => {
              const entry = this.normalizeEntry(rawResponse);
              if (!entry) {
                throw new Error('Empty log payload');
              }

              return forkJoin({
                entry: of(entry),
                headliners: this.resolveArtistGroup(entry, 'headliner'),
                supports: this.resolveArtistGroup(entry, 'support'),
              });
            }),
            catchError((err) => {
              console.error('Failed to load log entry:', err);
              const detail = err?.error?.detail;
              this.errorMessage =
                typeof detail === 'string' && detail.trim()
                  ? detail
                  : err?.status === 404
                    ? `Log #${logId} was not found.`
                    : err?.status === 401
                      ? 'Please log in to view this log.'
                      : 'Could not load this log.';
              return of(null);
            }),
            finalize(() => {
              this.isLoading = false;
              this.cdr.detectChanges();
            })
          );
        })
      )
      .subscribe((result) => {
        if (!result) {
          this.cdr.detectChanges();
          return;
        }

        this.entry = result.entry;
        this.resolvedHeadliners =
          result.headliners.length > 0
            ? result.headliners
            : result.entry.name
              ? [result.entry.name]
              : [];
        this.resolvedSupports = result.supports;
        this.isLoading = false;
        this.cdr.detectChanges();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private normalizeEntry(raw: unknown): LogEntryDetail | null {
    if (!raw || typeof raw !== 'object') return null;
    const unwrapped = ((raw as { log?: unknown }).log ?? raw) as LogEntryDetail;
    if (!unwrapped || typeof unwrapped !== 'object' || unwrapped.id == null) {
      return null;
    }
    return unwrapped;
  }

  private resolveArtistGroup(entry: LogEntryDetail, group: 'headliner' | 'support') {
    if (group === 'headliner' && entry.headliner_names?.length) {
      return of(entry.headliner_names.filter(Boolean));
    }
    if (group === 'support' && entry.support_names?.length) {
      return of(entry.support_names.filter(Boolean));
    }

    if (Array.isArray(entry.artists) && entry.artists.length > 0) {
      const matching = entry.artists.filter((artist) => {
        if (typeof artist === 'string') return group === 'headliner';
        const role = String(artist?.role ?? '').toLowerCase();
        const isSupport = role === 'support' || role === 'supporting';
        return group === 'headliner' ? !isSupport : isSupport;
      });
      return this.resolveArtistItems(matching);
    }

    const rawList = group === 'headliner' ? entry.headliners ?? [] : entry.supports ?? [];
    return this.resolveArtistItems(Array.isArray(rawList) ? rawList : []);
  }

  private resolveArtistItems(items: Array<number | string | LogEntryArtist>) {
    if (!items.length) return of([] as string[]);

    const requests = items.map((item) => {
      if (typeof item === 'object' && item !== null) {
        if (typeof item.name === 'string' && item.name.trim()) {
          return of(item.name.trim());
        }
        const id = Number(item.id ?? item.artist_id);
        if (Number.isInteger(id) && id > 0) {
          return this.fetchArtistName(id);
        }
        return of('');
      }

      if (typeof item === 'number' && Number.isInteger(item) && item > 0) {
        return this.fetchArtistName(item);
      }

      if (typeof item === 'string') {
        const trimmed = item.trim();
        const numericId = Number(trimmed);
        if (/^\d+$/.test(trimmed) && Number.isInteger(numericId) && numericId > 0) {
          return this.fetchArtistName(numericId);
        }
        return of(trimmed);
      }

      return of('');
    });

    return forkJoin(requests).pipe(
      map((names) => names.filter((name): name is string => Boolean(name))),
      catchError(() => of([] as string[]))
    );
  }

  private fetchArtistName(artistId: number) {
    return this.logs.getArtist(artistId).pipe(
      map((artist) => {
        const name = artist?.name ?? artist?.artist?.name;
        return typeof name === 'string' && name.trim() ? name.trim() : `Artist #${artistId}`;
      }), catchError(() => of(`Artist #${artistId}`))
    );
  }

  get currencyLabel(): string {
    return this.entry?.currency?.trim() || 'EUR';
  }

  get tagList(): string[] {
    const tags = this.entry?.tags;
    if (!tags) return [];
    if (Array.isArray(tags)) return tags.map(String).filter(Boolean);
    if (typeof tags === 'object') return Object.keys(tags).filter(Boolean);
    return [];
  }

  get headlinersLabel(): string[] {
    return this.resolvedHeadliners;
  }

  get supportsLabel(): string[] {
    return this.resolvedSupports;
  }

  get merchList(): MerchItem[] {
    return Array.isArray(this.entry?.merch) ? this.entry.merch : [];
  }

  get hasCosts(): boolean {
    if (!this.entry) return false;
    return (
      this.entry.price != null ||
      this.entry.travel_cost != null ||
      this.entry.other_cost != null ||
      this.merchList.length > 0
    );
  }

  get totalCost(): number {
    if (!this.entry) return 0;
    const ticket = Number(this.entry.price ?? 0) || 0;
    const travel = Number(this.entry.travel_cost ?? 0) || 0;
    const other = Number(this.entry.other_cost ?? 0) || 0;
    const merch = this.merchList.reduce((sum, item) => sum + (Number(item?.price ?? 0) || 0), 0);
    return ticket + travel + other + merch;
  }
}