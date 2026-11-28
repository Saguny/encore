import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { LogService, Show, ShowLocation, Ticket, MerchItem } from '../services/log-service';
import { DropdownComponent, DropdownOption } from '../dropdown-component/dropdown-component';
import { ToastService } from '../services/toast-service';

type ArtistRole = 'headlining' | 'supporting';

@Component({
  selector: 'app-log-component',
  imports: [FormsModule, DropdownComponent],
  styleUrl: './log-component.css',
  templateUrl: './log-component.html',
})
export class LogComponent implements OnInit {
  constructor(
    private logs: LogService,
    private toast: ToastService,
    private router: Router
  ) { }

  activePageShow = 'essentials';
  activeTab = 'show';

  headliningInput = '';
  headliningArtists: string[] = [];
  headliningArtistMap = new Map<string, number>();
  headliningSuggestions: DropdownOption[] = [];

  supportingInput = '';
  supportingArtists: string[] = [];
  supportingArtistMap = new Map<string, number>();
  supportingSuggestions: DropdownOption[] = [];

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
  rating: number | string | null = null;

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

  private readonly exampleArtists: DropdownOption[] = [
    { title: 'The 1975', description: 'Indie Pop / Alt-Rock' },
    { title: 'The Cure', description: 'Post-Punk / Gothic Rock' },
    { title: 'The Strokes', description: 'Indie Rock' },
    { title: 'Fred again..', description: 'Electronic / UK Garage' },
    { title: 'Fontaines D.C.', description: 'Post-Punk' },
    { title: 'Floating Points', description: 'Electronic / Jazz' },
    { title: 'Paramore', description: 'Pop Punk / Alternative' },
    { title: 'Arctic Monkeys', description: 'Indie Rock' },
    { title: 'LCD Soundsystem', description: 'Dance-Punk' },
    { title: 'Phoebe Bridgers', description: 'Indie Folk / Rock' },
  ];

  private readonly countries: DropdownOption[] = [
    { title: 'Germany (DE)' },
    { title: 'United Kingdom (GB)' },
    { title: 'United States (US)' },
    { title: 'France (FR)' },
    { title: 'Netherlands (NL)' },
    { title: 'Belgium (BE)' },
    { title: 'Austria (AT)' },
    { title: 'Switzerland (CH)' },
    { title: 'Spain (ES)' },
    { title: 'Italy (IT)' },
    { title: 'Sweden (SE)' },
    { title: 'Norway (NO)' },
    { title: 'Denmark (DK)' },
    { title: 'Poland (PL)' },
    { title: 'Canada (CA)' },
    { title: 'Australia (AU)' },
    { title: 'Japan (JP)' },
  ];

  ngOnInit(): void {
    const today = this.getTodayLocalDate();
    this.startDate = today;
    this.endDate = today;
  }

  toggleActivePageShow() {
    if (this.activePageShow === 'essentials') {
      this.activePageShow = 'details';
    } else {
      this.activePageShow = 'essentials';
    }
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
        max: 5,
        getInput: () => this.headliningInput,
        setInput: (v: string) => (this.headliningInput = v),
        setSuggestions: (s: DropdownOption[]) => (this.headliningSuggestions = s),
      }
      : {
        list: this.supportingArtists,
        map: this.supportingArtistMap,
        max: 10,
        getInput: () => this.supportingInput,
        setInput: (v: string) => (this.supportingInput = v),
        setSuggestions: (s: DropdownOption[]) => (this.supportingSuggestions = s),
      };
  }

  onArtistChange(type: ArtistRole, query: string): void {
    const cfg = this.getArtistConfig(type);
    const q = query.trim().toLowerCase();
    cfg.setInput(query);
    cfg.setSuggestions(q ? this.exampleArtists.filter((a) => a.title.toLowerCase().includes(q)) : []);
  }

  onArtistSelect(type: ArtistRole, option: DropdownOption): void {
    const cfg = this.getArtistConfig(type);
    const artistId = (option as DropdownOption & { id?: number }).id;
    cfg.setInput(option.title);
    if (typeof artistId === 'number') {
      cfg.map.set(option.title, artistId);
    }
    cfg.setSuggestions([]);
    this.addArtist(type);
  }

  addArtist(type: ArtistRole): void {
    const cfg = this.getArtistConfig(type);
    const value = cfg.getInput().trim();
    if (!value || cfg.list.length >= cfg.max) return;
    if (!cfg.list.includes(value)) {
      cfg.list.push(value);
    }
    cfg.setInput('');
    cfg.setSuggestions([]);
  }

  removeArtist(type: ArtistRole, index: number): void {
    const cfg = this.getArtistConfig(type);
    const [removed] = cfg.list.splice(index, 1);
    if (removed) cfg.map.delete(removed);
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

    this.countrySuggestions = this.countries.filter((c) =>
      c.title.toLowerCase().includes(q)
    );
  }

  onCountrySelect(option: DropdownOption): void {
    this.countryInput = option.title;
    this.location.country = option.title.match(/\(([A-Za-z]{2})\)$/)?.[1]?.toUpperCase() ?? '';
    this.countrySuggestions = [];
  }

  addMerchItem(): void {
    const item = this.merchItemDraft.trim();
    if (!item || this.merchItems.length >= 10) return;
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

    const lookups = names.map((name) => {
      const cached = knownIds.get(name);
      if (typeof cached === 'number') {
        return of(cached);
      }
      return this.logs.searchArtist(name).pipe(
        map((results) => {
          const match = Array.isArray(results)
            ? results.find((r: any) => r?.name?.toLowerCase() === name.toLowerCase()) ?? results[0]
            : null;
          return typeof match?.id === 'number' ? match.id : null;
        })
      );
    });

    return forkJoin(lookups).pipe(
      map((ids) => ids.filter((id): id is number => typeof id === 'number'))
    );
  }

  logShow(): void {
    const headlinerNames = this.collectWithPending(this.headliningArtists, this.headliningInput, 5, true);
    const supportNames = this.collectWithPending(this.supportingArtists, this.supportingInput, 10, true);

    const merch: MerchItem[] = [...this.merchItems];
    const pendingMerch = this.merchItemDraft.trim();
    if (pendingMerch && merch.length < 10) {
      merch.push({ item: pendingMerch, price: this.merchPriceDraft ?? 0 });
    }

    const parsedRating =
      this.rating !== null && String(this.rating).trim() !== ''
        ? Number(String(this.rating).replace(',', '.'))
        : undefined;

    const countryCode =
      this.location.country.trim() ||
      this.countryInput.trim().match(/\(([A-Za-z]{2})\)$/)?.[1]?.toUpperCase() ||
      this.countryInput.trim().toUpperCase();

    const city = this.location.city.trim();
    const dateStart = this.startDate || this.getTodayLocalDate();

    if (headlinerNames.length === 0) {
      this.toast.showToast('error', 'Please add at least one headlining artist');
      return;
    }
    if (!/^[A-Za-z]{2}$/.test(countryCode)) {
      this.toast.showToast('error', 'Please select a valid country (2-letter code)');
      return;
    }
    if (!city) {
      this.toast.showToast('error', 'Please enter a city');
      return;
    }

    this.isSubmitting = true;

    forkJoin({
      headliners: this.resolveArtistIds(headlinerNames, this.headliningArtistMap),
      supports: this.resolveArtistIds(supportNames, this.supportingArtistMap),
    })
      .pipe(
        switchMap(({ headliners, supports }) => {
          if (headliners.length === 0) {
            throw new Error('Could not match headlining artist(s). Try selecting from suggestions');
          }

          const payload: Show = {
            type: this.activeTab === 'festival' ? 'festival' : 'show',
            name: headlinerNames[0] ?? 'Untitled Show',
            headliners,
            ...(supports.length > 0 ? { supports } : {}),
            date_start: dateStart,
            ...(this.startTime ? { time_start: this.startTime } : {}),
            ...(this.addEndTime && this.endDate ? { date_end: this.endDate } : {}),
            ...(this.addEndTime && this.endTime ? { time_end: this.endTime } : {}),
            country: countryCode,
            city,
            ...(this.location.venue?.trim() ? { venue: this.location.venue.trim() } : {}),
            ...(parsedRating !== undefined && !Number.isNaN(parsedRating)
              ? { rating: parsedRating }
              : {}),
            ...(this.review?.trim() ? { notes: this.review.trim() } : {}),
            ...(this.favoriteMoment?.trim() ? { favorite_moment: this.favoriteMoment.trim() } : {}),
            ...(this.ticket.cost !== null ? { price: this.ticket.cost } : {}),
            ...(this.ticket.tier?.trim() ? { ticket_tier: this.ticket.tier.trim() } : {}),
            ...(this.travellingCost !== null ? { travel_cost: this.travellingCost } : {}),
            ...(this.otherCosts !== null ? { other_cost: this.otherCosts } : {}),
            ...(merch.length > 0 ? { merch } : {}),
          };

          return this.logs.log(payload);
        })
      )
      .subscribe({
        next: (response) => {
          this.isSubmitting = false;
          this.toast.showToast('success', 'Logged show');
          console.log('Logged successfully:', response);

          const createdId = this.extractCreatedLogId(response);
          if (createdId != null) {
            this.router.navigate(['/log', createdId]);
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
              : backendDetail || 'Could not log show. Please try again.';

          this.toast.showToast('error', message);
          console.error('Failed to log show:', err?.status, err?.error ?? err);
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