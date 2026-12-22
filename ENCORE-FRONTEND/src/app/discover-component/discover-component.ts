import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SpinnerMiniComponent } from '../spinner-mini-component/spinner-mini-component';
import { Subject, Subscription, timer } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';
import { DiscoverItem, DiscoverResponse, DiscoverService, DiscoverStatus } from '../services/discover-service';
import { ToastService } from '../services/toast-service';

@Component({
  imports: [RouterLink, SpinnerMiniComponent],
  selector: 'app-discover-component',
  styleUrl: './discover-component.css',
  templateUrl: './discover-component.html',
})
export class DiscoverComponent implements OnInit, OnDestroy {
  private discover = inject(DiscoverService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();
  private reload?: Subscription;
  private reloadCount = 0;

  private readonly pendingRetryMs = 15000;
  private readonly imageRetryMs = 10000;
  private readonly maxReloads = 8;

  status: DiscoverStatus | null = null;
  items: DiscoverItem[] = [];
  encoredIds = new Set<number>();

  isLoading = true;
  isRefreshing = false;
  errorMessage: string | null = null;

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.reload?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  get hasNoTaste(): boolean {
    return this.status === 'no_taste';
  }

  get isPending(): boolean {
    return this.status === 'pending';
  }

  get isEmpty(): boolean {
    return this.status === 'ok' && this.items.length === 0;
  }

  load(): void {
    this.discover
      .getDiscover()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => this.apply(res),
        error: (err) => this.fail(err, 'Could not load recommendations'),
      });
  }

  refresh(): void {
    if (this.isRefreshing) return;
    this.isRefreshing = true;
    this.reloadCount = 0;
    this.discover
      .refresh()
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.isRefreshing = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (res) => this.apply(res),
        error: (err) => this.fail(err, 'Could not roll new recommendations'),
      });
  }

  dismiss(item: DiscoverItem): void {
    const index = this.items.indexOf(item);
    if (index === -1) return;
    this.items.splice(index, 1);

    this.discover.dismiss(item.artist.id).subscribe({
      next: () => this.toast.showToast('success', `We won't suggest ${item.artist.name} again`),
      error: (err) => {
        this.items.splice(index, 0, item);
        this.toast.showToast('error', 'Could not hide this artist');
        console.error('Failed to dismiss artist:', err);
        this.cdr.markForCheck();
      },
    });
  }

  isEncored(item: DiscoverItem): boolean {
    return this.encoredIds.has(item.artist.id);
  }

  toggleEncore(item: DiscoverItem): void {
    const id = item.artist.id;
    const wasEncored = this.encoredIds.has(id);
    if (wasEncored) {
      this.encoredIds.delete(id);
    } else {
      this.encoredIds.add(id);
    }

    const request$ = wasEncored ? this.discover.removeEncore(id) : this.discover.encore(id);
    request$.subscribe({
      next: () => {
        if (!wasEncored) {
          this.toast.showToast('success', `Encored ${item.artist.name}`);
        }
      },
      error: (err) => {
        if (wasEncored) {
          this.encoredIds.add(id);
        } else {
          this.encoredIds.delete(id);
        }
        this.toast.showToast('error', 'Could not update encore');
        console.error('Failed to toggle encore:', err);
        this.cdr.markForCheck();
      },
    });
  }

  becauseLabel(item: DiscoverItem): string {
    return `Similar to ${item.because.name}`;
  }

  background(url: string | null | undefined): string | null {
    return url ? `url("${url}")` : null;
  }

  artistDescription(item: DiscoverItem): string {
    const parts = [item.artist.disambiguation, item.artist.genres.slice(0, 3).join(', ')];
    return parts.filter(Boolean).join(' ★ ');
  }

  private apply(res: DiscoverResponse): void {
    this.status = res.status;
    this.items = res.items;
    this.errorMessage = null;
    this.isLoading = false;
    this.scheduleReload();
    this.cdr.markForCheck();
  }

  private fail(err: any, fallback: string): void {
    this.isLoading = false;
    this.errorMessage = typeof err?.error?.detail === 'string' ? err.error.detail : fallback;
    this.toast.showToast('error', this.errorMessage ?? fallback);
    console.error(fallback, err);
    this.cdr.markForCheck();
  }

  private scheduleReload(): void {
    this.reload?.unsubscribe();
    if (this.reloadCount >= this.maxReloads) return;

    const missingImages = this.status === 'ok' && this.items.some((item) => !item.artist.image);
    const delay = this.isPending ? this.pendingRetryMs : missingImages ? this.imageRetryMs : null;
    if (delay === null) return;

    this.reloadCount++;
    this.reload = timer(delay)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.load());
  }
}
