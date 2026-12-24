import { Component, OnDestroy, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, of, switchMap, map, catchError } from 'rxjs';
import { LogService } from '../services/log-service';
import { DiscoverService } from '../services/discover-service';
import { ToastService } from '../services/toast-service';
import { SpinnerComponent } from '../spinner-component/spinner-component';
import { SpinnerMiniComponent } from '../spinner-mini-component/spinner-mini-component';
import { FitTextComponent } from '../fit-text-component/fit-text-component';
import { randomCover, shuffle } from '../services/artist-images';
import { countryNameInText } from '../services/country-name';

const LINK_LABELS: Record<string, string> = {
  homepage: 'Homepage',
  spotify: 'Spotify',
  appleMusic: 'Apple Music',
  deezer: 'Deezer',
  youtube: 'YouTube',
  soundCloud: 'SoundCloud',
  bandcamp: 'Bandcamp',
  lastFm: 'Last.fm',
  rateYourMusic: 'RateYourMusic',
  albumOfTheYear: 'Album of the Year',
  genius: 'Genius',
  discogs: 'Discogs',
  instagram: 'Instagram',
  bandsintown: 'Bandsintown',
  setlistFm: 'setlist.fm',
  wikipedia: 'Wikipedia',
  wikidata: 'Wikidata',
};

const LINK_ORDER = Object.keys(LINK_LABELS);

export type ArtistLog = {
  id: number;
  type: 'show' | 'festival';
  name: string | null;
  venue: string | null;
  city: string | null;
  country: string | null;
  date_start: string;
  snapshot_url: string | null;
  user: { username: string };
  artists: Array<{ id: number; name: string; role?: string; image: string | null; photos?: string[] }>;
};

export type ArtistImages = {
  small?: string | null;
  medium?: string | null;
  big?: string | null;
  xl?: string | null;
};

export type ArtistDetail = {
  id: number;
  mbid?: string | null;
  name: string;
  type?: string | null;
  country?: string | null;
  disambiguation?: string | null;
  begin_year?: number | null;
  end_year?: number | null;
  ended?: boolean | null;
  genres?: string[] | null;
  tags?: string[] | null;
  links?: Record<string, string> | null;
  images?: ArtistImages | null;
  listeners?: number | null;
  listen_count?: number | null;
  album_count?: number | null;
  bio?: string | null;
  photos?: string[] | null;
  encore_count?: number | null;
  is_encored?: boolean | null;
  seen_count?: number | null;
  seen_by_count?: number | null;
  my_seen_count?: number | null;
};

@Component({
  selector: 'app-artist',
  standalone: true,
  imports: [CommonModule, RouterLink, SpinnerComponent, SpinnerMiniComponent, FitTextComponent],
  templateUrl: './artist-component.html',
  styleUrl: './artist-component.css',
})
export class ArtistComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly logService = inject(LogService);
  private readonly discover = inject(DiscoverService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  private galleryTimer: ReturnType<typeof setInterval> | null = null;
  private readonly galleryIntervalMs = 6000;
  private covers = new Map<number, string | null>();

  artist = signal<ArtistDetail | null>(null);
  loading = signal(true);
  errorMsg = signal<string | null>(null);
  encoreBusy = signal(false);
  pastLogs = signal<ArtistLog[] | null>(null);
  gallery = signal<string[]>([]);
  galleryIndex = signal(0);
  upcomingLogs = signal<ArtistLog[] | null>(null);

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          this.loading.set(true);
          this.errorMsg.set(null);
          this.artist.set(null);

          const deezerId = Number(params.get('deezer_id'));
          if (Number.isInteger(deezerId) && deezerId > 0) {
            return this.importFromDeezer(deezerId);
          }

          const rawParam = (params.get('artist_id') ?? params.get('artistname') ?? '').trim();
          if (!rawParam) {
            return of({ error: 'No artist given.' });
          }

          const numericId = Number(rawParam);
          if (Number.isInteger(numericId) && numericId > 0) {
            return this.loadById(numericId);
          }

          return this.logService.searchArtist(rawParam).pipe(
            switchMap((list) => {
              const match =
                list.find((item) => item.name.toLowerCase() === rawParam.toLowerCase()) ?? list[0];
              if (!match) {
                return of({ error: `Could not find "${rawParam}".` });
              }
              return this.logService.resolveArtist(match).pipe(switchMap((id) => this.loadById(id)));
            }),
            catchError(() => of({ error: 'Could not search for this artist.' }))
          );
        })
      )
      .subscribe((result: any) => {
        if (result?.error) {
          this.errorMsg.set(result.error);
          this.artist.set(null);
        } else {
          const data = (result?.artist ?? result) as ArtistDetail;
          this.artist.set(data);
          this.setupGallery(data);
          this.loadLogs(data.id);
        }
        this.loading.set(false);
      });
  }

  private importFromDeezer(deezerId: number) {
    return this.logService.importDeezerArtist(deezerId).pipe(
      switchMap(({ id }) => {
        this.router.navigate(['/artist', id], { replaceUrl: true });
        return EMPTY;
      }),
      catchError((err) => {
        if (err?.status === 401) {
          return of({ error: 'Log in to see artists.' });
        }
        if (err?.status === 404) {
          return of({ error: 'Artist not found.' });
        }
        return of({ error: 'Could not load this artist right now, try again in a moment.' });
      })
    );
  }

  private loadById(artistId: number) {
    return this.logService.getArtist(artistId).pipe(
      map((res) => ({ artist: (res?.artist ?? res) as ArtistDetail })),
      catchError((err) => {
        if (err?.status === 401) {
          return of({ error: 'Log in to see artists.' });
        }
        if (err?.status === 404) {
          return of({ error: 'Artist not found.' });
        }
        return of({ error: 'Could not load this artist.' });
      })
    );
  }

  ngOnDestroy(): void {
    this.stopGallery();
  }

  origin(a: ArtistDetail, short = false): string {
    const type = a.type || 'Artist';
    return a.country ? `${type} from ${short ? a.country : countryNameInText(a.country)}` : type;
  }

  private setupGallery(a: ArtistDetail): void {
    this.stopGallery();
    const main = this.imageUrl(a);
    const images = shuffle([...new Set([...(main ? [main] : []), ...(a.photos ?? [])])]);
    this.gallery.set(images);
    this.galleryIndex.set(0);
    if (images.length > 1 && isPlatformBrowser(this.platformId)) {
      this.galleryTimer = setInterval(() => this.showImage(this.galleryIndex() + 1), this.galleryIntervalMs);
    }
  }

  private stopGallery(): void {
    if (this.galleryTimer) {
      clearInterval(this.galleryTimer);
      this.galleryTimer = null;
    }
  }

  showImage(index: number): void {
    const count = this.gallery().length;
    if (count === 0) return;
    this.galleryIndex.set(((index % count) + count) % count);
  }

  nextImage(): void {
    if (this.gallery().length < 2) return;
    this.showImage(this.galleryIndex() + 1);
    if (this.galleryTimer) {
      this.stopGallery();
      this.galleryTimer = setInterval(() => this.showImage(this.galleryIndex() + 1), this.galleryIntervalMs);
    }
  }

  private loadLogs(artistId: number): void {
    this.pastLogs.set(null);
    this.upcomingLogs.set(null);
    this.logService.getArtistLogs(artistId, 'past').subscribe({
      next: (logs) => this.pastLogs.set(Array.isArray(logs) ? logs : []),
      error: () => this.pastLogs.set([]),
    });
    this.logService.getArtistLogs(artistId, 'upcoming').subscribe({
      next: (logs) => this.upcomingLogs.set(Array.isArray(logs) ? logs : []),
      error: () => this.upcomingLogs.set([]),
    });
  }

  toggleEncore(): void {
    const a = this.artist();
    if (!a || this.encoreBusy()) return;
    const wasEncored = !!a.is_encored;
    this.encoreBusy.set(true);

    const request$ = wasEncored ? this.discover.removeEncore(a.id) : this.discover.encore(a.id);
    request$.subscribe({
      next: () => {
        this.artist.set({
          ...a,
          is_encored: !wasEncored,
          encore_count: Math.max(0, (a.encore_count ?? 0) + (wasEncored ? -1 : 1)),
        });
        this.encoreBusy.set(false);
        if (!wasEncored) {
          this.toast.showToast('success', `Encored ${a.name}`);
        }
      },
      error: () => {
        this.encoreBusy.set(false);
        this.toast.showToast('error', 'Could not update encore');
      },
    });
  }

  imageUrl(a: ArtistDetail): string | null {
    return a.images?.xl || a.images?.big || a.images?.medium || a.images?.small || null;
  }

  activeYears(a: ArtistDetail): string | null {
    if (!a.begin_year) return null;
    const end = a.ended ? (a.end_year ? String(a.end_year) : '?') : 'today';
    return `${a.begin_year} – ${end}`;
  }

  formatNumber(value: number | null | undefined): string {
    return (value ?? 0).toLocaleString();
  }

  peopleLabel(count: number | null | undefined): string {
    const n = count ?? 0;
    return n === 1 ? '1 person' : `${n} people`;
  }

  timesLabel(count: number | null | undefined): string {
    const n = count ?? 0;
    return n === 1 ? '1 time' : `${n} times`;
  }

  logTitle(log: ArtistLog): string {
    if (log.type === 'festival' && log.name) return log.name;
    return [log.venue, log.city].filter(Boolean).join(', ') || log.name || 'Show';
  }

  logImage(log: ArtistLog, a: ArtistDetail): string | null {
    if (!this.covers.has(log.id)) {
      const own = log.artists.filter((x) => x.id === a.id);
      this.covers.set(log.id, randomCover(log.snapshot_url, own.length ? own : log.artists) ?? a.images?.medium ?? null);
    }
    return this.covers.get(log.id) ?? null;
  }

  background(url: string | null | undefined): string | null {
    return url ? `url("${url}")` : null;
  }

  formatDate(date: string): string {
    return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  getLinkEntries(links: Record<string, string> | null | undefined): Array<{ label: string; url: string }> {
    if (!links || typeof links !== 'object') return [];
    return Object.entries(links)
      .filter(([, url]) => typeof url === 'string' && url.trim().length > 0)
      .sort(([a], [b]) => {
        const ia = LINK_ORDER.indexOf(a);
        const ib = LINK_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
      .map(([key, url]) => ({ label: LINK_LABELS[key] ?? key, url }));
  }
}