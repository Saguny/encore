import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { of, switchMap, map, catchError } from 'rxjs';
import { LogService } from '../services/log-service';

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
  encore_count?: number | null;
  is_encored?: boolean | null;
};

@Component({
  selector: 'app-artist',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './artist-component.html',
})
export class ArtistComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly logService = inject(LogService);

  artist = signal<ArtistDetail | null>(null);
  loading = signal(true);
  errorMsg = signal<string | null>(null);

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          this.loading.set(true);
          this.errorMsg.set(null);
          this.artist.set(null);

          const rawParam = (params.get('artist_id') ?? params.get('artistname') ?? '').trim();
          if (!rawParam) {
            return of({ error: 'Keine Artist-ID oder kein Name angegeben.' });
          }

          const numericId = Number(rawParam);
          if (Number.isInteger(numericId) && numericId > 0) {
            return this.loadById(numericId);
          }

          return this.logService.searchArtist(rawParam).pipe(
            switchMap((res) => {
              const list = Array.isArray(res)
                ? res
                : Array.isArray(res?.results)
                  ? res.results
                  : Array.isArray(res?.artists)
                    ? res.artists
                    : [];
              const match =
                list.find((item: any) => String(item?.name ?? '').toLowerCase() === rawParam.toLowerCase()) ??
                list[0];
              const resolvedId = Number(match?.id);
              if (!Number.isInteger(resolvedId) || resolvedId <= 0) {
                return of({ error: `Artist "${rawParam}" wurde nicht gefunden.` });
              }
              return this.loadById(resolvedId);
            }),
            catchError(() => of({ error: 'Artist konnte nicht gesucht werden.' }))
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
        }
        this.loading.set(false);
      });
  }

  private loadById(artistId: number) {
    return this.logService.getArtist(artistId).pipe(
      map((res) => ({ artist: (res?.artist ?? res) as ArtistDetail })),
      catchError((err) => {
        if (err?.status === 401) {
          return of({ error: 'Nicht eingeloggt (401).' });
        }
        if (err?.status === 404) {
          return of({ error: 'Artist nicht gefunden (404).' });
        }
        return of({ error: 'Artist-Daten konnten nicht geladen werden.' });
      })
    );
  }

  getLinkEntries(links: Record<string, string> | null | undefined): Array<{ label: string; url: string }> {
    if (!links || typeof links !== 'object') return [];
    return Object.entries(links)
      .filter(([, url]) => typeof url === 'string' && url.trim().length > 0)
      .map(([label, url]) => ({ label, url }));
  }
}