import { ChangeDetectorRef, Component, OnDestroy, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap, takeUntil, tap } from 'rxjs/operators';
import { LogEntryArtist, LogEntryDetail, LogService, MerchItem } from '../services/log-service';
import { GatewayService } from '../services/gateway-service';
import { ToastService } from '../services/toast-service';
import { OverlayService } from '../services/overlay-service';
import { TitleService } from '../services/title-service';
import { DecimalSeparator, SettingsService, TimeFormat } from '../services/settings-service';
import { SpinnerComponent } from '../spinner-component/spinner-component';
import { artistImages, shuffle } from '../services/artist-images';

export type ResolvedArtist = {
  id: number | null;
  name: string;
  imageUrl: string | null;
};

@Component({
  selector: 'app-log-entry-component',
  imports: [RouterLink, SpinnerComponent],
  templateUrl: './log-entry-component.html',
  styleUrl: './log-entry-component.css',
})
export class LogEntryComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private logs = inject(LogService);
  private gateway = inject(GatewayService);
  private toast = inject(ToastService);
  private overlay = inject(OverlayService);
  private cdr = inject(ChangeDetectorRef);
  private title = inject(TitleService);
  private platformId = inject(PLATFORM_ID);
  private galleryTimer: ReturnType<typeof setInterval> | null = null;
  private readonly galleryIntervalMs = 6000;
  private settings = inject(SettingsService);
  private destroy$ = new Subject<void>();

  entry: LogEntryDetail | null = null;
  resolvedHeadliners: ResolvedArtist[] = [];
  resolvedSupports: ResolvedArtist[] = [];
  artistImageUrl: string | null = null;
  gallery: string[] = [];
  galleryIndex = 0;

  loading = true;
  errorMessage: string | null = null;
  activeTab = 'overview';

  copiedShare = false;
  isDeleting = false;
  private currentUserId: number | null = null;

  decimalSeparator: DecimalSeparator = this.settings.getDecimalSeparator();
  timeFormat: TimeFormat = this.settings.getTimeFormat();

  ngOnInit(): void {
    this.syncCurrentUserProfile();
    this.subscribeToSettings();

    this.route.paramMap
      .pipe(
        takeUntil(this.destroy$),
        tap(() => {
          this.loading = true;
          this.errorMessage = null;
          this.entry = null;
          this.resolvedHeadliners = [];
          this.resolvedSupports = [];
          this.artistImageUrl = null;
          this.cdr.markForCheck();
        }),
        switchMap((params) => {
          const rawId = params.get('id')?.trim();
          const logId = rawId ? Number(rawId) : NaN;

          if (!rawId || !Number.isInteger(logId) || logId <= 0) {
            this.errorMessage = 'Invalid log ID.';
            this.loading = false;
            this.overlay.showOverlay('error', this.errorMessage);
            this.cdr.detectChanges();
            return of(null);
          }

          return this.logs.getSpecificShow(logId).pipe(
            map((rawResponse) => {
              const entry = this.normalizeEntry(rawResponse);
              if (!entry) {
                throw { customMessage: 'Empty log payload received from server.' };
              }
              return entry;
            }),
            switchMap((entry) => {
              const isFestival = entry.type === 'festival';
              return forkJoin({
                entry: of(entry),
                headliners: this.resolveArtistGroup(entry, 'headliner'),
                supports: isFestival ? of([] as ResolvedArtist[]) : this.resolveArtistGroup(entry, 'support'),
              });
            }),
            catchError((err) => {
              console.error('Failed to load log entry:', err);
              const detail = err?.error?.detail;
              this.errorMessage =
                typeof err?.customMessage === 'string'
                  ? err.customMessage
                  : typeof detail === 'string' && detail.trim()
                    ? detail
                    : err?.status === 404
                      ? `Log #${logId} was not found.`
                      : err?.status === 401
                        ? 'Please log in to view this log.'
                        : 'Could not load this log.';
              this.overlay.showOverlay('error', this.errorMessage ?? 'An unexpected error occurred.');
              return of(null);
            }),
            finalize(() => {
              this.loading = false;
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
        this.resolvedHeadliners = result.headliners;
        this.resolvedSupports = result.supports;

        this.artistImageUrl =
          result.headliners.find((a) => Boolean(a.imageUrl))?.imageUrl ??
          result.supports.find((a) => Boolean(a.imageUrl))?.imageUrl ??
          null;
        this.setupGallery();

        this.loading = false;
        this.cdr.detectChanges();
      });
  }

  private setupGallery(): void {
    this.stopGallery();
    const images = artistImages(this.entry?.artists);
    const all = [...new Set([...images, ...(this.artistImageUrl ? [this.artistImageUrl] : [])])];
    this.gallery = shuffle(all);
    this.galleryIndex = 0;
    if (this.gallery.length > 1 && isPlatformBrowser(this.platformId)) {
      this.galleryTimer = setInterval(() => this.showImage(this.galleryIndex + 1), this.galleryIntervalMs);
    }
  }

  private stopGallery(): void {
    if (this.galleryTimer) {
      clearInterval(this.galleryTimer);
      this.galleryTimer = null;
    }
  }

  showImage(index: number): void {
    const count = this.gallery.length;
    if (count === 0) return;
    this.galleryIndex = ((index % count) + count) % count;
    this.cdr.detectChanges();
  }

  nextImage(): void {
    if (this.gallery.length < 2) return;
    this.showImage(this.galleryIndex + 1);
    if (this.galleryTimer) {
      this.stopGallery();
      this.galleryTimer = setInterval(() => this.showImage(this.galleryIndex + 1), this.galleryIntervalMs);
    }
  }

  ngOnDestroy(): void {
    this.stopGallery();
    this.destroy$.next();
    this.destroy$.complete();
  }

  get isFestival(): boolean {
    return this.entry?.type === 'festival';
  }

  private subscribeToSettings(): void {
    this.settings.currentDecimalSeparator$.pipe(takeUntil(this.destroy$)).subscribe((sep) => {
      this.decimalSeparator = sep;
      this.cdr.detectChanges();
    });

    this.settings.currentTimeFormat$.pipe(takeUntil(this.destroy$)).subscribe((fmt) => {
      this.timeFormat = fmt;
      this.cdr.detectChanges();
    });
  }

  private syncCurrentUserProfile(): void {
    if (!this.gateway.isLoggedIn()) {
      this.currentUserId = null;
      return;
    }

    this.gateway
      .getProfile()
      .pipe(
        takeUntil(this.destroy$),
        catchError(() => of(null))
      )
      .subscribe((profile) => {
        const id = Number(profile?.id);
        this.currentUserId = Number.isInteger(id) && id > 0 ? id : null;
        this.cdr.markForCheck();
      });
  }

  get canManageEntry(): boolean {
    if (!this.entry || !this.gateway.isLoggedIn()) {
      return false;
    }

    const activeUsername = this.gateway.username().trim().toLowerCase();
    const authorUsername = this.entry.user?.username?.trim().toLowerCase();

    if (activeUsername && authorUsername && activeUsername === authorUsername) {
      return true;
    }

    const authorId = Number(this.entry.user?.id ?? this.entry.user_id);
    if (
      this.currentUserId !== null &&
      Number.isInteger(authorId) &&
      authorId > 0 &&
      this.currentUserId === authorId
    ) {
      return true;
    }

    return false;
  }

  get displayTitle(): string {
    if (!this.entry) return '';

    const rawName = this.entry.name?.trim() || '';
    const allArtists = [...this.resolvedHeadliners, ...this.resolvedSupports];
    const primaryArtist = allArtists[0]?.name || rawName || (this.isFestival ? 'Untitled Festival' : 'Untitled Show');
    const extraCount = Math.max(0, allArtists.length - 1);

    if (this.isFestival) {
      const festivalTitle = rawName || 'Untitled Festival';
      this.title.setTitle(festivalTitle);
      return festivalTitle;
    }

    const isDuplicateArtistName =
      Boolean(rawName) &&
      allArtists.some((artist) => artist.name.trim().toLowerCase() === rawName.toLowerCase());

    if (rawName && !isDuplicateArtistName && rawName.toLowerCase() !== 'untitled show') {
      this.title.setTitle(rawName);
      return rawName;
    }

    if (extraCount > 0) {
      this.title.setTitle(`${primaryArtist} & ${extraCount} more ${extraCount === 1 ? 'artist' : 'artists'}`);
      return `${primaryArtist} & ${extraCount} more ${extraCount === 1 ? 'artist' : 'artists'}`;
    }

    this.title.setTitle(primaryArtist);
    return primaryArtist;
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
    const isFestival = entry.type === 'festival';

    if (Array.isArray(entry.artists) && entry.artists.length > 0) {
      const matching = entry.artists.filter((artist) => {
        if (isFestival) return group === 'headliner';
        if (typeof artist === 'string') return group === 'headliner';
        const role = String(artist?.role ?? '').toLowerCase();
        const isSupport = role === 'support' || role === 'supporting';
        return group === 'headliner' ? !isSupport : isSupport;
      });
      if (matching.length > 0) {
        return this.resolveArtistItems(matching);
      }
    }

    if (group === 'headliner' && entry.headliner_names?.length) {
      return this.resolveArtistItems(entry.headliner_names.filter(Boolean));
    }
    if (group === 'support' && !isFestival && entry.support_names?.length) {
      return this.resolveArtistItems(entry.support_names.filter(Boolean));
    }

    if (group === 'support' && isFestival) {
      return of([] as ResolvedArtist[]);
    }

    const rawList = group === 'headliner' ? entry.headliners ?? [] : entry.supports ?? [];
    return this.resolveArtistItems(Array.isArray(rawList) ? rawList : []);
  }

  private resolveArtistItems(
    items: Array<number | string | LogEntryArtist>
  ): Observable<ResolvedArtist[]> {
    if (!items.length) return of([]);

    const requests: Array<Observable<ResolvedArtist | null>> = items.map((item) => {
      if (typeof item === 'object' && item !== null) {
        const inlineImage = this.extractArtistImage(item);
        const rawId = Number(item.id ?? item.artist_id);
        const validId = Number.isInteger(rawId) && rawId > 0 ? rawId : null;

        if (typeof item.name === 'string' && item.name.trim()) {
          const name = item.name.trim();
          if (!inlineImage && validId !== null) {
            return this.fetchArtistDetails(validId, name);
          }
          return of({ id: validId, name, imageUrl: inlineImage });
        }

        if (validId !== null) {
          return this.fetchArtistDetails(validId);
        }
        return of(null);
      }

      if (typeof item === 'number' && Number.isInteger(item) && item > 0) {
        return this.fetchArtistDetails(item);
      }

      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (!trimmed) return of(null);
        const numericId = Number(trimmed);
        if (/^\d+$/.test(trimmed) && Number.isInteger(numericId) && numericId > 0) {
          return this.fetchArtistDetails(numericId);
        }
        return of({ id: null, name: trimmed, imageUrl: null });
      }

      return of(null);
    });

    return forkJoin(requests).pipe(
      map((results) => results.filter((a): a is ResolvedArtist => Boolean(a && a.name))),
      catchError(() => of([]))
    );
  }

  private fetchArtistDetails(
    artistId: number,
    fallbackName?: string
  ): Observable<ResolvedArtist | null> {
    return this.logs.getArtist(artistId).pipe(
      map((artist): ResolvedArtist => {
        const payload = artist?.artist ?? artist;
        const resolvedId = Number(payload?.id ?? artistId);
        const name =
          typeof payload?.name === 'string' && payload.name.trim()
            ? payload.name.trim()
            : fallbackName || `Artist #${artistId}`;
        return {
          id: Number.isInteger(resolvedId) && resolvedId > 0 ? resolvedId : artistId,
          name,
          imageUrl: this.extractArtistImage(payload),
        };
      }),
      catchError(() =>
        of({
          id: artistId,
          name: fallbackName || `Artist #${artistId}`,
          imageUrl: null,
        })
      )
    );
  }

  private extractArtistImage(source: any): string | null {
    if (!source || typeof source !== 'object') return null;
    const candidates = [
      source.image_url,
      source.imageUrl,
      source.photo_url,
      source.photoUrl,
      source.avatar_url,
      source.avatarUrl,
      source.artwork_url,
      source.picture_url,
      source.image,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
    return null;
  }

  formatNumber(value: number | string | null | undefined, fractionDigits = 2): string {
    if (value === null || value === undefined || value === '') return '';
    const normalized = typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'));
    if (Number.isNaN(normalized)) return String(value);

    const isWholeNumber = Math.abs(normalized - Math.round(normalized)) < 1e-9;
    const effectiveDigits = isWholeNumber ? 0 : fractionDigits;

    const sepChar = this.decimalSeparator === 'point' ? '.' : ',';
    const otherSep = sepChar === ',' ? '.' : ',';

    const fixed = normalized.toFixed(effectiveDigits);
    const [intPart, decPart] = fixed.split('.');

    const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, otherSep);

    if (!decPart || effectiveDigits === 0) {
      return groupedInt;
    }
    return `${groupedInt}${sepChar}${decPart}`;
  }

  formatAmount(value: number | string | null | undefined, fractionDigits = 2): string {
    const formatted = this.formatNumber(value, fractionDigits);
    if (!formatted) return '';
    return `${formatted} ${this.currencyLabel}`;
  }

  formatTimeDisplay(timeStr?: string | null): string {
    if (!timeStr) return '';
    const trimmed = timeStr.trim();
    const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
    if (!match) return trimmed;

    const hours24 = Number(match[1]);
    const minutes = match[2];
    if (Number.isNaN(hours24) || hours24 < 0 || hours24 > 23) return trimmed;

    if (this.timeFormat === '12h') {
      const period = hours24 >= 12 ? 'PM' : 'AM';
      const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
      return `${hours12}:${minutes} ${period}`;
    }

    return `${String(hours24).padStart(2, '0')}:${minutes}`;
  }

  formatDateDisplay(dateStr?: string | null): string {
    if (!dateStr) return '';
    const trimmed = dateStr.trim();

    const isoDateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    const parsed = isoDateOnlyMatch
      ? new Date(
        Number(isoDateOnlyMatch[1]),
        Number(isoDateOnlyMatch[2]) - 1,
        Number(isoDateOnlyMatch[3])
      )
      : new Date(trimmed);

    if (Number.isNaN(parsed.getTime())) {
      return trimmed;
    }

    return parsed.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  formatDateTimeDisplay(dateTimeStr?: string | null): string {
    if (!dateTimeStr) return '';
    const parsed = new Date(dateTimeStr.trim());
    if (Number.isNaN(parsed.getTime())) {
      return dateTimeStr;
    }

    const use12h = this.timeFormat === '12h';
    return parsed.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: use12h,
    });
  }

  normalizeRating(rating: number): number {
    const num = Number(rating);
    if (Number.isNaN(num)) return 0;
    const scaled = num > 5 ? num / 2 : num / 2;
    return Math.max(0.5, Math.min(5, scaled));
  }

  formatRatingStars(rating: number): string {
    const normalized = this.normalizeRating(rating);
    const full = Math.floor(normalized);
    const half = normalized - full >= 0.5 ? '⯨' : '';
    return '★'.repeat(full) + half;
  }

  shareEntry(): void {
    const url = window.location.href;
    navigator.clipboard?.writeText(url).then(() => {
      this.copiedShare = true;
      this.toast.showToast('success', 'Link copied to clipboard');
      this.cdr.detectChanges();
      setTimeout(() => {
        this.copiedShare = false;
        this.cdr.detectChanges();
      }, 2000);
    });
  }

  editEntry(): void {
    if (!this.entry || !this.canManageEntry) return;
    this.router.navigate(['/log', this.entry.id, 'edit']);
  }

  async deleteEntry() {
    const confirmed = await this.overlay.confirm(
      'Are you sure you want to delete this log entry? This action cannot be undone.',
      { confirmText: 'Delete Log', cancelText: 'Cancel' }
    );

    if (!confirmed) {
      return;
    }

    if (!this.entry || !this.canManageEntry || this.isDeleting) return;
    this.isDeleting = true;
    const logId = this.entry.id;

    this.logs
      .deleteLog(logId)
      .pipe(
        finalize(() => {
          this.isDeleting = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: () => {
          this.toast.showToast('success', 'Log deleted');
          this.router.navigate(['/feed']);
        },
        error: (err) => {
          console.error('Failed to delete log:', err);
          this.toast.showToast('error', 'Could not delete log');
        },
      });
  }

  get currencyLabel(): string {
    return this.entry?.currency?.trim() || this.settings.getCurrencyCode() || 'EUR';
  }

  get tagList(): string[] {
    const tags = this.entry?.tags;
    if (!tags) return [];
    if (Array.isArray(tags)) return tags.map(String).filter(Boolean);
    if (typeof tags === 'object') return Object.keys(tags).filter(Boolean);
    return [];
  }

  get headlinersLabel(): string[] {
    return this.resolvedHeadliners.map((a) => a.name);
  }

  get supportsLabel(): string[] {
    return this.resolvedSupports.map((a) => a.name);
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