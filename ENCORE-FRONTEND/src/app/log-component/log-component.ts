import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subject, forkJoin, of, firstValueFrom, isObservable } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, shareReplay, switchMap, takeUntil, tap } from 'rxjs/operators';
import { ArtistPreview, LogEntryDetail, LogService, Show, ShowLocation, Ticket, MerchItem } from '../services/log-service';
import { DropdownComponent, DropdownOption } from '../dropdown-component/dropdown-component';
import { ToastService } from '../services/toast-service';
import { SpinnerMiniComponent } from '../spinner-mini-component/spinner-mini-component';
import { countryName, searchCountries } from '../services/country-name';
import { StarRatingComponent } from '../star-rating-component/star-rating-component';
import { OverlayService } from '../services/overlay-service';
import { UploadService } from '../services/upload-service';

type ArtistRole = 'headlining' | 'supporting';
type LogTab = 'show' | 'festival';

interface ArtistDropdownOption extends DropdownOption {
  artist: ArtistPreview;
}

@Component({
  selector: 'app-log-component',
  imports: [FormsModule, DropdownComponent, SpinnerMiniComponent, StarRatingComponent],
  styleUrl: './log-component.css',
  templateUrl: './log-component.html',
})
export class LogComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly destroy$ = new Subject<void>();
  private readonly artistSearch$ = new Subject<{ type: ArtistRole; query: string }>();
  private readonly artistDetailsCache = new Map<number, any>();
  private readonly pickedArtists = new Map<string, ArtistPreview>();
  private readonly artistLookups = new Map<string, Observable<number | null>>();
  private readonly cdr = inject(ChangeDetectorRef);

  constructor(
    private logs: LogService,
    private overlay: OverlayService,
    private toast: ToastService,
    private router: Router
  ) { }

  editLogId: number | null = null;
  private editLoaded = false;
  get isEditMode(): boolean {
    return this.editLogId !== null;
  }

  activePageShow: 'essentials' | 'details' = 'essentials';
  activeTab: LogTab = 'show';

  showName = '';

  headliningInput = '';
  headliningArtists: string[] = [];
  headliningArtistMap = new Map<string, number>();
  headliningSuggestions: ArtistDropdownOption[] = [];

  supportingInput = '';
  supportingArtists: string[] = [];
  supportingArtistMap = new Map<string, number>();
  supportingSuggestions: ArtistDropdownOption[] = [];

  startDate = '';
  startTime = '';
  addEndTime = false;
  endDate = '';
  endTime = '';

  countryInput = '';
  countrySuggestions: DropdownOption[] = [];

  location: ShowLocation = {
    country: '',
    city: '',
    venue: null,
  };

  review: string | null = null;
  favoriteMoment: string | null = null;
  rating: number | null = null;

  ticket: Ticket = {
    cost: null,
    tier: null,
  };

  travellingCost: number | null = null;
  otherCosts: number | null = null;

  merchItemDraft = '';
  merchPriceDraft: number | null = null;
  merchItems: MerchItem[] = [];

  isSubmitting = false;

  private uploads = inject(UploadService);
  readonly maxPhotos = 20;
  photoUrls: string[] = [];
  snapshotUrl: string | null = null;
  uploadingPhotos = false;
  uploadingSnapshot = false;

  get maxHeadliningArtists(): number {
    return this.activeTab === 'festival' ? 50 : 5;
  }

  ngOnInit(): void {
    const today = this.getTodayLocalDate();
    this.startDate = today;
    this.endDate = today;

    this.artistSearch$
      .pipe(
        debounceTime(180),
        distinctUntilChanged((a, b) => a.type === b.type && a.query === b.query),
        switchMap(({ type, query }) => {
          const cfg = this.getArtistConfig(type);
          const q = query.trim();
          if (q.length < 2) {
            cfg.setSuggestions([]);
            this.cdr.detectChanges();
            return of(null);
          }

          return this.logs.searchArtist(q).pipe(
            map((artists) => {
              const options: ArtistDropdownOption[] = artists.map((artist) => ({
                artist,
                title: artist.name,
                description: [artist.disambiguation, artist.country].filter(Boolean).join(' ★ ') || undefined,
                imageUrl: artist.image ?? undefined,
              }));
              return { type, options };
            }),
            catchError(() => of({ type, options: [] as ArtistDropdownOption[] }))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((result) => {
        if (!result) return;
        const cfg = this.getArtistConfig(result.type);
        cfg.setSuggestions(result.options);
        this.cdr.detectChanges();
      });

    const rawId = this.route.snapshot.paramMap.get('id')?.trim();
    const parsedId = rawId ? Number(rawId) : NaN;
    if (rawId && Number.isInteger(parsedId) && parsedId > 0) {
      this.editLogId = parsedId;
      this.loadLogForEdit(parsedId);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private hasEnteredData(): boolean {
    return Boolean(
      this.showName.trim() ||
      this.headliningInput.trim() ||
      this.headliningArtists.length > 0 ||
      this.supportingInput.trim() ||
      this.supportingArtists.length > 0 ||
      this.startTime.trim() ||
      this.addEndTime ||
      this.endTime.trim() ||
      this.countryInput.trim() ||
      this.location.country.trim() ||
      this.location.city.trim() ||
      (this.location.venue ?? '').trim() ||
      (this.review ?? '').trim() ||
      (this.favoriteMoment ?? '').trim() ||
      this.rating !== null ||
      this.ticket.cost !== null ||
      (this.ticket.tier ?? '').trim() ||
      this.travellingCost !== null ||
      this.otherCosts !== null ||
      this.merchItemDraft.trim() ||
      this.merchPriceDraft !== null ||
      this.merchItems.length > 0
    );
  }

  private async confirmAction(message: string): Promise<boolean> {
    const result: unknown = this.overlay.confirm(message);
    if (isObservable(result)) {
      return Boolean(await firstValueFrom(result));
    }
    return Boolean(await result);
  }

  async setTab(tab: LogTab): Promise<void> {
    if (tab === this.activeTab) return;

    if (this.hasEnteredData()) {
      const confirmation = await this.confirmAction(
        `Are you sure you want to switch to logging a ${tab}? Some entered data may become invalid or be cleared.`
      );
      if (!confirmation) {
        return;
      }
    }

    this.activeTab = tab;
    if (tab === 'festival') {
      this.supportingInput = '';
      this.supportingArtists = [];
      this.supportingArtistMap.clear();
      this.supportingSuggestions = [];
      if (this.headliningArtists.length > this.maxHeadliningArtists) {
        this.headliningArtists.splice(this.maxHeadliningArtists);
      }
    }
    this.cdr.detectChanges();
  }

  private prefetchArtist(id: number): void {
    if (this.artistDetailsCache.has(id)) return;
    this.logs
      .getArtist(id)
      .pipe(catchError(() => of(null)))
      .subscribe((detail) => {
        if (detail) this.artistDetailsCache.set(id, detail);
      });
  }

  private matchArtist(list: ArtistPreview[], name: string): ArtistPreview | undefined {
    const plain = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const wanted = plain(name);
    return list.find((a) => plain(a.name) === wanted) ?? list.find((a) => plain(a.name).includes(wanted));
  }

  private findArtistId(name: string, knownIds: Map<string, number>): Observable<number | null> {
    const known = knownIds.get(name);
    if (known !== undefined) return of(known);

    const running = this.artistLookups.get(name);
    if (running) return running;

    const picked = this.pickedArtists.get(name);
    const artist$ = picked
      ? of(picked)
      : this.logs
        .searchArtist(name)
        .pipe(map((list) => this.matchArtist(list, name)));

    const lookup = artist$.pipe(
      switchMap((artist) => (artist ? this.logs.resolveArtist(artist) : of(null))),
      tap((id) => {
        if (id !== null) knownIds.set(name, id);
      }),
      finalize(() => this.artistLookups.delete(name)),
      shareReplay(1)
    );
    this.artistLookups.set(name, lookup);
    return lookup;
  }

  onPhotosSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const room = this.maxPhotos - this.photoUrls.length;
    if (files.length === 0 || room <= 0) return;
    if (files.length > room) {
      this.toast.showToast('error', `Only ${room} more image${room === 1 ? '' : 's'} allowed`);
    }
    const tooBig = files.find((f) => f.size > this.uploads.maxBytes);
    if (tooBig) {
      this.toast.showToast('error', `${tooBig.name} is bigger than 15 MB`);
      return;
    }

    this.uploadingPhotos = true;
    this.cdr.detectChanges();
    forkJoin(
      files.slice(0, room).map((file) =>
        this.uploads.upload(file, 'photo').pipe(
          catchError((err) => {
            this.toast.showToast('error', `${file.name}: ${this.uploads.errorMessage(err)}`);
            return of(null);
          })
        )
      )
    ).subscribe((urls) => {
      this.photoUrls = [...this.photoUrls, ...urls.filter((u): u is string => !!u)];
      this.uploadingPhotos = false;
      this.cdr.detectChanges();
    });
  }

  onSnapshotSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > this.uploads.maxBytes) {
      this.toast.showToast('error', `${file.name} is bigger than 15 MB`);
      return;
    }

    this.uploadingSnapshot = true;
    this.cdr.detectChanges();
    this.uploads.upload(file, 'photo').subscribe({
      next: (url) => {
        this.snapshotUrl = url;
        this.uploadingSnapshot = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.toast.showToast('error', this.uploads.errorMessage(err));
        this.uploadingSnapshot = false;
        this.cdr.detectChanges();
      },
    });
  }

  removePhoto(index: number): void {
    this.photoUrls = this.photoUrls.filter((_, i) => i !== index);
  }

  removeSnapshot(): void {
    this.snapshotUrl = null;
  }

  private loadLogForEdit(logId: number): void {
    this.logs.getSpecificShow(logId).subscribe({
      next: (raw) => {
        const entry = (((raw as { log?: LogEntryDetail })?.log ?? raw) as LogEntryDetail);
        if (!entry || entry.id == null) {
          this.toast.showToast('error', 'Could not load log for editing');
          this.cdr.detectChanges();
          return;
        }

        this.activeTab = entry.type === 'festival' ? 'festival' : 'show';
        const firstHeadliner = entry.artists?.find((a) => a.role === 'headliner')?.name;
        this.showName = entry.type !== 'festival' && entry.name === firstHeadliner ? '' : entry.name ?? '';

        this.startDate = entry.date_start || this.getTodayLocalDate();
        this.startTime = entry.time_start ?? '';
        this.endDate = entry.date_end || this.startDate;
        this.endTime = entry.time_end ?? '';
        this.addEndTime = Boolean(entry.date_end || entry.time_end);

        const code = (entry.country ?? '').trim().toUpperCase();
        this.location = {
          country: code,
          city: entry.city ?? '',
          venue: entry.venue ?? null,
        };
        this.countryInput = code ? `${countryName(code)} (${code})` : '';

        this.review = entry.notes ?? null;
        this.favoriteMoment = entry.favorite_moment ?? null;
        this.rating = entry.rating ?? null;

        this.ticket = {
          cost: entry.price ?? null,
          tier: entry.ticket_tier ?? null,
        };
        this.travellingCost = entry.travel_cost ?? null;
        this.otherCosts = entry.other_cost ?? null;
        this.merchItems = Array.isArray(entry.merch) ? entry.merch.map((m) => ({ ...m })) : [];
        this.photoUrls = Array.isArray(entry.photos) ? entry.photos.map((p) => p.url) : [];
        this.snapshotUrl = entry.snapshot_url ?? null;

        this.populateArtistsFromEntry(entry);
        this.editLoaded = true;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to load log for edit:', err);
        this.toast.showToast('error', 'Could not load log for editing');
        this.cdr.detectChanges();
      },
    });
  }

  private populateArtistsFromEntry(entry: LogEntryDetail): void {
    const isFestival = entry.type === 'festival';

    const extractGroup = (group: 'headliner' | 'support'): Array<{ name?: string; id: number | null }> => {
      if (isFestival && group === 'support') {
        return [];
      }

      if (Array.isArray(entry.artists) && entry.artists.length > 0) {
        return entry.artists
          .filter((a) => {
            if (isFestival) return true;
            if (typeof a === 'string') return group === 'headliner';
            const role = String(a?.role ?? '').toLowerCase();
            const isSupport = role === 'support' || role === 'supporting';
            return group === 'headliner' ? !isSupport : isSupport;
          })
          .map((a) => {
            if (typeof a === 'string') return { name: a, id: null };
            const id = Number(a?.id ?? a?.artist_id);
            return {
              name: typeof a?.name === 'string' ? a.name.trim() : undefined,
              id: Number.isInteger(id) && id > 0 ? id : null,
            };
          });
      }

      const names = group === 'headliner' ? entry.headliner_names ?? [] : entry.support_names ?? [];
      const rawIds = group === 'headliner' ? entry.headliners ?? [] : entry.supports ?? [];
      const maxLen = Math.max(names.length, rawIds.length);
      const out: Array<{ name?: string; id: number | null }> = [];

      for (let i = 0; i < maxLen; i++) {
        const raw = rawIds[i];
        const objId = typeof raw === 'object' && raw !== null ? Number(raw.id ?? raw.artist_id) : NaN;
        const primId =
          typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
        const id =
          Number.isInteger(objId) && objId > 0
            ? objId
            : Number.isInteger(primId) && primId > 0
              ? primId
              : null;
        const objName = typeof raw === 'object' && raw !== null && typeof raw.name === 'string' ? raw.name.trim() : '';
        out.push({ name: names[i] || objName || undefined, id });
      }
      return out;
    };

    const resolveList = (
      rawItems: Array<{ name?: string; id: number | null }>,
      targetList: string[],
      targetMap: Map<string, number>
    ) => {
      if (!rawItems.length) return;
      const calls = rawItems.map((item) => {
        if (item.name && item.name.trim()) {
          if (item.id !== null) {
            this.prefetchArtist(item.id);
          }
          return of({ name: item.name.trim(), id: item.id });
        }
        if (item.id !== null) {
          return this.logs.getArtist(item.id).pipe(
            map((res) => {
              this.artistDetailsCache.set(item.id!, res);
              return {
                name: String(res?.artist?.name ?? res?.name ?? `Artist #${item.id}`).trim(),
                id: item.id,
              };
            }),
            catchError(() => of({ name: `Artist #${item.id}`, id: item.id }))
          );
        }
        return of(null);
      });

      forkJoin(calls).subscribe((resolved) => {
        for (const r of resolved) {
          if (!r?.name) continue;
          if (!targetList.includes(r.name)) {
            targetList.push(r.name);
          }
          if (typeof r.id === 'number') {
            targetMap.set(r.name, r.id);
          }
        }
        this.cdr.detectChanges();
      });
    };

    resolveList(extractGroup('headliner'), this.headliningArtists, this.headliningArtistMap);
    if (!isFestival) {
      resolveList(extractGroup('support'), this.supportingArtists, this.supportingArtistMap);
    }
  }

  removeRating(): void {
    this.rating = null;
  }

  toggleActivePageShow() {
    this.activePageShow = this.activePageShow === 'essentials' ? 'details' : 'essentials';
  }

  private getTodayLocalDate(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private getArtistConfig(type: ArtistRole) {
    return type === 'headlining'
      ? {
        list: this.headliningArtists,
        map: this.headliningArtistMap,
        max: this.maxHeadliningArtists,
        getInput: () => this.headliningInput,
        setInput: (v: string) => (this.headliningInput = v),
        setSuggestions: (s: ArtistDropdownOption[]) => (this.headliningSuggestions = s),
      }
      : {
        list: this.supportingArtists,
        map: this.supportingArtistMap,
        max: 10,
        getInput: () => this.supportingInput,
        setInput: (v: string) => (this.supportingInput = v),
        setSuggestions: (s: ArtistDropdownOption[]) => (this.supportingSuggestions = s),
      };
  }

  onArtistChange(type: ArtistRole, query: string): void {
    const cfg = this.getArtistConfig(type);
    cfg.setInput(query);
    if (!query.trim()) {
      cfg.setSuggestions([]);
      return;
    }
    this.artistSearch$.next({ type, query });
  }

  onArtistSelect(type: ArtistRole, option: DropdownOption): void {
    const cfg = this.getArtistConfig(type);
    const { artist } = option as ArtistDropdownOption;
    cfg.setInput(artist.name);
    if (!cfg.list.includes(artist.name)) {
      this.pickedArtists.set(artist.name, artist);
    }
    this.addArtist(type);
  }

  addArtist(type: ArtistRole): void {
    const cfg = this.getArtistConfig(type);
    const name = cfg.getInput().trim();
    if (!name) {
      this.toast.showToast('error', 'Enter an artist first');
      return;
    }
    if (cfg.list.length >= cfg.max) return;
    cfg.setInput('');
    cfg.setSuggestions([]);
    this.artistSearch$.next({ type, query: '' });
    if (cfg.list.includes(name)) return;
    cfg.list.push(name);

    this.findArtistId(name, cfg.map).subscribe({
      next: (id) => {
        if (id === null) this.rejectArtist(type, name, `Could not find ${name}, try picking from the suggestions`);
        else this.prefetchArtist(id);
      },
      error: (err) => {
        if (err?.status === 404) this.rejectArtist(type, name, `${name} is not on MusicBrainz, so we can't add them`);
      },
    });
  }

  private rejectArtist(type: ArtistRole, name: string, message: string): void {
    const index = this.getArtistConfig(type).list.indexOf(name);
    if (index !== -1) this.removeArtist(type, index);
    this.toast.showToast('error', message);
    this.cdr.detectChanges();
  }

  removeArtist(type: ArtistRole, index: number): void {
    const cfg = this.getArtistConfig(type);
    const [removed] = cfg.list.splice(index, 1);
    if (!removed) return;
    cfg.map.delete(removed);
    this.pickedArtists.delete(removed);
  }

  onCountryChange(query: string): void {
    this.countryInput = query;
    const q = query.trim().toLowerCase();
    if (!q) {
      this.location.country = '';
      this.countrySuggestions = [];
      return;
    }

    if (/^[a-z]{2}$/i.test(q)) {
      this.location.country = q.toUpperCase();
    }

    this.countrySuggestions = searchCountries(q);
  }

  onCountrySelect(option: DropdownOption): void {
    this.countryInput = option.title;
    this.location.country = option.title.match(/\(([A-Za-z]{2})\)$/)?.[1]?.toUpperCase() ?? '';
    this.countrySuggestions = [];
  }

  addMerchItem(): void {
    const item = this.merchItemDraft.trim();
    if (!item) {
      this.toast.showToast('error', 'Enter an item first');
      return;
    }
    if (this.merchItems.length >= 10) return;
    this.merchItems.push({ item, price: this.merchPriceDraft ?? 0 });
    this.merchItemDraft = '';
    this.merchPriceDraft = null;
  }

  removeMerchItem(index: number): void {
    this.merchItems.splice(index, 1);
  }

  private collectWithPending(
    current: string[],
    pendingRaw: string,
    max: number,
    dedupe: boolean
  ): string[] {
    const items = [...current];
    const pending = pendingRaw.trim();
    if (pending && items.length < max && (!dedupe || !items.includes(pending))) {
      items.push(pending);
    }
    return items;
  }

  private resolveArtistIds(names: string[], knownIds: Map<string, number>) {
    if (names.length === 0) {
      return of([] as number[]);
    }

    const lookups = names.map((name) => this.findArtistId(name, knownIds).pipe(catchError(() => of(null))));

    return forkJoin(lookups).pipe(map((ids) => ids.filter((id): id is number => typeof id === 'number')));
  }

  logFestival(): void {
    this.activeTab = 'festival';
    this.submitLog('festival');
  }

  logShow(): void {
    this.submitLog(this.activeTab === 'festival' ? 'festival' : 'show');
  }

  private submitLog(kind: LogTab): void {
    if (this.isEditMode && !this.editLoaded) {
      this.toast.showToast('error', 'The log is not loaded yet');
      return;
    }

    const isFestival = kind === 'festival';
    const headlinerNames = this.collectWithPending(
      this.headliningArtists,
      this.headliningInput,
      isFestival ? 50 : 5,
      true
    );
    const supportNames = isFestival
      ? []
      : this.collectWithPending(this.supportingArtists, this.supportingInput, 10, true);

    const merch: MerchItem[] = [...this.merchItems];
    const pendingMerch = this.merchItemDraft.trim();
    if (pendingMerch && merch.length < 10) {
      merch.push({ item: pendingMerch, price: this.merchPriceDraft ?? 0 });
    }

    const countryCode =
      this.location.country.trim() ||
      this.countryInput.trim().match(/\(([A-Za-z]{2})\)$/)?.[1]?.toUpperCase() ||
      this.countryInput.trim().toUpperCase();

    const city = this.location.city.trim();
    const dateStart = this.startDate || this.getTodayLocalDate();
    const trimmedName = this.showName.trim();

    if (isFestival && !trimmedName) {
      this.toast.showToast('error', 'Enter a festival name');
      return;
    }
    if (!isFestival && headlinerNames.length === 0) {
      this.toast.showToast('error', 'Add at least one headlining artist');
      return;
    }
    if (!/^[A-Za-z]{2}$/.test(countryCode)) {
      this.toast.showToast('error', 'Select a valid country (2-letter code)');
      return;
    }
    if (!city) {
      this.toast.showToast('error', 'Enter a city');
      return;
    }

    if (this.uploadingPhotos || this.uploadingSnapshot) {
      this.toast.showToast('error', 'Wait until the images are uploaded');
      return;
    }

    this.isSubmitting = true;

    forkJoin({
      headliners: this.resolveArtistIds(headlinerNames, this.headliningArtistMap),
      supports: isFestival
        ? of([] as number[])
        : this.resolveArtistIds(supportNames, this.supportingArtistMap),
    })
      .pipe(
        switchMap(({ headliners, supports }) => {
          const missing = [
            ...headlinerNames.filter((name) => !this.headliningArtistMap.has(name)),
            ...supportNames.filter((name) => !this.supportingArtistMap.has(name)),
          ];
          if (missing.length > 0) {
            throw new Error(`Could not find ${missing.join(', ')}. Try again in a moment or remove them`);
          }

          const optional = <K extends keyof Show>(key: K, value: Show[K] | null | undefined | ''): Partial<Show> => {
            if (value !== null && value !== undefined && value !== '') return { [key]: value } as Partial<Show>;
            return this.isEditMode ? ({ [key]: null } as Partial<Show>) : {};
          };

          const payload: Show = {
            type: isFestival ? 'festival' : 'show',
            name: trimmedName || headlinerNames[0] || (isFestival ? 'Untitled Festival' : 'Untitled Show'),
            ...(isFestival
              ? { artists: headliners }
              : {
                headliners,
                ...(this.isEditMode || supports.length > 0 ? { supports } : {}),
              }),
            date_start: dateStart,
            ...optional('time_start', this.startTime),
            ...optional('date_end', this.addEndTime ? this.endDate : null),
            ...optional('time_end', this.addEndTime ? this.endTime : null),
            country: countryCode,
            city,
            ...optional('venue', this.location.venue?.trim()),
            ...optional('rating', this.rating),
            ...optional('notes', this.review?.trim()),
            ...optional('favorite_moment', this.favoriteMoment?.trim()),
            ...optional('price', this.ticket.cost),
            ...optional('ticket_tier', this.ticket.tier?.trim()),
            ...optional('travel_cost', this.travellingCost),
            ...optional('other_cost', this.otherCosts),
            ...(this.isEditMode || merch.length > 0 ? { merch } : {}),
            ...(this.isEditMode || this.photoUrls.length > 0
              ? { photos: this.photoUrls.map((url) => ({ url })) }
              : {}),
            ...(this.isEditMode || this.snapshotUrl ? { snapshot_url: this.snapshotUrl } : {}),
          };

          return this.isEditMode && this.editLogId !== null
            ? this.logs.editLog(this.editLogId, payload)
            : this.logs.log(payload);
        })
      )
      .subscribe({
        next: (response) => {
          this.isSubmitting = false;
          this.toast.showToast(
            'success',
            this.isEditMode ? 'Updated log' : isFestival ? 'Logged festival' : 'Logged show'
          );

          const targetId = this.isEditMode ? this.editLogId : this.extractCreatedLogId(response);
          if (targetId != null) {
            this.router.navigate(['/log', targetId]);
          } else {
            this.router.navigate(['/feed']);
          }
        },
        error: (err) => {
          this.isSubmitting = false;
          const backendDetail = Array.isArray(err?.error?.detail)
            ? err.error.detail.map((d: any) => d?.msg).filter(Boolean).join(', ')
            : typeof err?.error?.detail === 'string'
              ? err.error.detail
              : null;

          const message =
            err?.message && !err?.status
              ? err.message
              : backendDetail ||
              (this.isEditMode
                ? 'Could not update log.'
                : isFestival
                  ? 'Could not log festival. Please try again.'
                  : 'Could not log show. Please try again.');

          this.toast.showToast('error', message);
          console.error('Failed to save log:', err?.status, err?.error ?? err);
          this.cdr.detectChanges();
        },
      });
  }

  private extractCreatedLogId(response: unknown): string | number | null {
    if (!response || typeof response !== 'object') return null;
    const obj = response as Record<string, unknown>;
    const nested =
      (obj['log'] && typeof obj['log'] === 'object' ? (obj['log'] as Record<string, unknown>) : null) ??
      (obj['data'] && typeof obj['data'] === 'object' ? (obj['data'] as Record<string, unknown>) : null);

    const candidate = obj['id'] ?? obj['log_id'] ?? nested?.['id'] ?? nested?.['log_id'];
    if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    return null;
  }
}