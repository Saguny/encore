import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, switchMap, takeUntil } from 'rxjs/operators';
import { DropdownComponent, DropdownOption } from '../dropdown-component/dropdown-component';
import { ListCreate, ListDetail, ListService, ListType, ListUpdate, ListVisibility } from '../services/list-service';
import { GatewayService } from '../services/gateway-service';
import { LogService } from '../services/log-service';
import { ToastService } from '../services/toast-service';

export type ListItemDraft = {
  id: number;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
};

type ItemOption = DropdownOption & { id: number | null; deezerId?: number | null };

@Component({
  imports: [FormsModule],
  selector: 'app-list-component',
  styleUrl: './list-component.css',
  templateUrl: './list-component.html',
})
export class ListComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private lists = inject(ListService);
  private logs = inject(LogService);
  private gateway = inject(GatewayService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();
  private search$ = new Subject<string>();

  readonly maxItems = 500;

  editListId: number | null = null;
  get isEditMode(): boolean {
    return this.editListId !== null;
  }

  type: ListType = 'artist';
  title = '';
  description = '';
  isRanked = false;
  visibility: ListVisibility = 'private';
  featured = false;
  items: ListItemDraft[] = [];

  searchInput = '';
  searchSuggestions: ItemOption[] = [];

  canFeature = false;
  isLoading = false;
  isSubmitting = false;

  private ownLogs: ItemOption[] | null = null;

  ngOnInit(): void {
    this.loadRole();

    this.search$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((query) => this.findItems(query)),
        takeUntil(this.destroy$)
      )
      .subscribe((options) => {
        this.searchSuggestions = options.filter((o) => !this.items.some((item) => item.id === o.id));
        this.cdr.markForCheck();
      });

    const rawId = this.route.snapshot.paramMap.get('id')?.trim();
    const parsedId = rawId ? Number(rawId) : NaN;
    if (rawId && Number.isInteger(parsedId) && parsedId > 0) {
      this.editListId = parsedId;
      this.loadListForEdit(parsedId);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadRole(): void {
    if (!this.gateway.isLoggedIn()) return;
    this.gateway
      .getProfile()
      .pipe(takeUntil(this.destroy$), catchError(() => of(null)))
      .subscribe((profile) => {
        this.canFeature = profile?.role === 'curator' || profile?.role === 'admin';
        this.cdr.markForCheck();
      });
  }

  private loadListForEdit(listId: number): void {
    this.isLoading = true;
    this.lists.getList(listId).subscribe({
      next: (list) => {
        const owner = list.user.username.trim().toLowerCase();
        if (owner !== this.gateway.username().trim().toLowerCase()) {
          this.toast.showToast('error', 'You can only edit your own lists');
          this.router.navigate(['/list', listId]);
          return;
        }

        this.type = list.type;
        this.title = list.title;
        this.description = list.description ?? '';
        this.isRanked = list.is_ranked;
        this.visibility = list.visibility;
        this.featured = list.featured;
        this.items = this.itemsFromList(list);
        this.isLoading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isLoading = false;
        console.error('Failed to load list for edit:', err);
        this.toast.showToast('error', err?.status === 404 ? 'List not found' : 'Could not load list for editing');
        this.cdr.markForCheck();
      },
    });
  }

  private itemsFromList(list: ListDetail): ListItemDraft[] {
    if (list.type === 'artist') {
      return list.artists.map((a) => ({ id: a.id, title: a.name, subtitle: null, imageUrl: a.image }));
    }
    return list.logs.map((l) => ({
      id: l.id,
      title: this.logTitle(l.name, l.artists),
      subtitle: this.logSubtitle(l.venue, l.city, l.date_start),
      imageUrl: l.snapshot_url,
    }));
  }

  setType(type: ListType): void {
    if (this.isEditMode || this.type === type) return;
    this.type = type;
    this.items = [];
    this.searchInput = '';
    this.searchSuggestions = [];
  }

  setVisibility(visibility: ListVisibility): void {
    this.visibility = visibility;
    if (visibility === 'private') {
      this.featured = false;
    }
  }

  setFeatured(featured: boolean): void {
    if (!this.canFeature) return;
    this.featured = featured;
    if (featured) {
      this.visibility = 'public';
    }
  }

  onSearchChange(query: string): void {
    this.searchInput = query;
    if (!query.trim()) {
      this.searchSuggestions = [];
    }
    this.search$.next(query.trim());
  }

  onSearchSelect(option: DropdownOption): void {
    const picked = option as ItemOption;
    this.searchInput = '';
    this.searchSuggestions = [];

    this.logs
      .resolveArtist({ id: picked.id, deezer_id: picked.deezerId ?? null })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (id) => {
          this.addItem({
            id,
            title: picked.title,
            subtitle: picked.description ?? null,
            imageUrl: picked.imageUrl ?? null,
          });
          this.cdr.markForCheck();
        },
        error: (err) => {
          console.error('Failed to save artist:', err);
          this.toast.showToast('error', `Could not add ${picked.title}`);
        },
      });
  }

  private findItems(query: string): Observable<ItemOption[]> {
    if (this.type === 'artist') {
      if (query.length < 2) return of([]);
      return this.logs.searchArtist(query).pipe(
        map((results) =>
          results.map((a) => ({
            id: a.id,
            deezerId: a.deezer_id,
            title: a.name,
            description: [a.disambiguation, a.country].filter(Boolean).join(' ★ ') || undefined,
            imageUrl: a.image ?? undefined,
          }))
        ),
        catchError(() => of([]))
      );
    }

    return this.loadOwnLogs().pipe(
      map((logs) => {
        const q = query.toLowerCase();
        if (!q) return logs.slice(0, 10);
        return logs
          .filter((l) => `${l.title} ${l.description ?? ''}`.toLowerCase().includes(q))
          .slice(0, 10);
      })
    );
  }

  private loadOwnLogs(): Observable<ItemOption[]> {
    if (this.ownLogs) return of(this.ownLogs);
    const username = this.gateway.username();
    if (!username) return of([]);
    return this.lists.getUserLogs(username).pipe(
      map((logs) =>
        (Array.isArray(logs) ? logs : []).map((l: any) => {
          const artistNames = Array.isArray(l.artists) ? l.artists.map((a: any) => a?.name).filter(Boolean) : [];
          return {
            id: l.id,
            title: this.logTitle(l.name, artistNames),
            description: this.logSubtitle(l.venue, l.city, l.date_start),
            imageUrl: l.snapshot_url ?? l.artists?.find((a: any) => a?.image)?.image ?? undefined,
          };
        })
      ),
      map((options) => (this.ownLogs = options)),
      catchError(() => of([]))
    );
  }

  private logTitle(name: string | null, artists: string[]): string {
    return name?.trim() || artists[0] || 'Untitled Log';
  }

  private logSubtitle(venue: string | null, city: string | null, dateStart: string): string {
    return [venue, city, dateStart].filter(Boolean).join(' ★ ');
  }

  addItem(item: ListItemDraft): void {
    if (this.items.length >= this.maxItems) {
      this.toast.showToast('error', `A list can hold up to ${this.maxItems} items`);
      return;
    }
    if (this.items.some((existing) => existing.id === item.id)) return;
    this.items.push(item);
  }

  removeItem(index: number): void {
    this.items.splice(index, 1);
  }

  moveItem(index: number, direction: -1 | 1): void {
    const target = index + direction;
    if (index < 0 || index >= this.items.length || target < 0 || target >= this.items.length) return;
    [this.items[index], this.items[target]] = [this.items[target], this.items[index]];
  }

  moveItemTo(from: number, to: number): void {
    if (from === to || from < 0 || to < 0 || from >= this.items.length || to >= this.items.length) return;
    const [moved] = this.items.splice(from, 1);
    this.items.splice(to, 0, moved);
  }

  saveList(): void {
    const title = this.title.trim();
    if (!title) {
      this.toast.showToast('error', 'Give your list a title');
      return;
    }
    if (this.isSubmitting) return;

    const description = this.description.trim() || null;
    const items = this.items.map((item) => item.id);
    const featureFields = this.canFeature ? { featured: this.featured } : {};

    this.isSubmitting = true;

    const request$ =
      this.isEditMode && this.editListId !== null
        ? this.lists.editList(this.editListId, {
          title,
          description,
          is_ranked: this.isRanked,
          visibility: this.visibility,
          items,
          ...featureFields,
        } satisfies ListUpdate)
        : this.lists.createList({
          type: this.type,
          title,
          description,
          is_ranked: this.isRanked,
          visibility: this.visibility,
          items,
          ...featureFields,
        } satisfies ListCreate);

    request$.subscribe({
      next: (list) => {
        this.isSubmitting = false;
        this.toast.showToast('success', this.isEditMode ? 'Updated list' : 'Created list');
        this.router.navigate(['/list', list.id]);
      },
      error: (err) => {
        this.isSubmitting = false;
        const detail = Array.isArray(err?.error?.detail)
          ? err.error.detail.map((d: any) => d?.msg).filter(Boolean).join(', ')
          : typeof err?.error?.detail === 'string'
            ? err.error.detail
            : null;
        this.toast.showToast('error', detail || (this.isEditMode ? 'Could not update list' : 'Could not create list'));
        console.error('Failed to save list:', err?.status, err?.error ?? err);
        this.cdr.markForCheck();
      },
    });
  }
}
