import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, of } from 'rxjs';
import { catchError, finalize, switchMap, takeUntil, tap } from 'rxjs/operators';
import { ListArtist, ListDetail, ListLog, ListService } from '../services/list-service';
import { GatewayService } from '../services/gateway-service';
import { copyText } from '../services/clipboard';
import { ToastService } from '../services/toast-service';
import { OverlayService } from '../services/overlay-service';
import { DecimalSeparator, SettingsService, TimeFormat } from '../services/settings-service';

@Component({
  imports: [RouterLink],
  selector: 'app-list-entry-component',
  styleUrl: './list-entry-component.css',
  templateUrl: './list-entry-component.html',
})
export class ListEntryComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private lists = inject(ListService);
  private gateway = inject(GatewayService);
  private toast = inject(ToastService);
  private overlay = inject(OverlayService);
  private cdr = inject(ChangeDetectorRef);
  private settings = inject(SettingsService);
  private destroy$ = new Subject<void>();

  list: ListDetail | null = null;
  isLoading = true;
  errorMessage: string | null = null;
  isDeleting = false;
  isTogglingFeatured = false;
  private currentRole: string | null = null;

  decimalSeparator: DecimalSeparator = this.settings.getDecimalSeparator();
  timeFormat: TimeFormat = this.settings.getTimeFormat();

  ngOnInit(): void {
    this.loadRole();
    this.subscribeToSettings();

    this.route.paramMap
      .pipe(
        takeUntil(this.destroy$),
        tap(() => {
          this.isLoading = true;
          this.errorMessage = null;
          this.list = null;
          this.cdr.markForCheck();
        }),
        switchMap((params) => {
          const rawId = params.get('id')?.trim();
          const listId = rawId ? Number(rawId) : NaN;

          if (!rawId || !Number.isInteger(listId) || listId <= 0) {
            this.errorMessage = 'Invalid list ID.';
            this.overlay.showOverlay('error', this.errorMessage);
            return of(null);
          }

          return this.lists.getList(listId).pipe(
            catchError((err) => {
              console.error('Failed to load list:', err);
              const detail = err?.error?.detail;
              this.errorMessage =
                err?.status === 404
                  ? `List #${listId} was not found.`
                  : err?.status === 401
                    ? 'Please log in to view this list.'
                    : typeof detail === 'string' && detail.trim()
                      ? detail
                      : 'Could not load this list.';
              this.overlay.showOverlay('error', this.errorMessage);
              return of(null);
            })
          );
        })
      )
      .subscribe((list) => {
        this.list = list;
        this.isLoading = false;
        this.cdr.detectChanges();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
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

  private loadRole(): void {
    if (!this.gateway.isLoggedIn()) return;
    this.gateway
      .getProfile()
      .pipe(takeUntil(this.destroy$), catchError(() => of(null)))
      .subscribe((profile) => {
        this.currentRole = typeof profile?.role === 'string' ? profile.role : null;
        this.cdr.markForCheck();
      });
  }

  get isOwner(): boolean {
    if (!this.list || !this.gateway.isLoggedIn()) return false;
    return this.list.user.username.trim().toLowerCase() === this.gateway.username().trim().toLowerCase();
  }

  get canEdit(): boolean {
    return this.isOwner;
  }

  get canDelete(): boolean {
    return this.isOwner || this.currentRole === 'admin';
  }

  get canFeature(): boolean {
    return this.currentRole === 'curator' || this.currentRole === 'admin';
  }

  get artists(): ListArtist[] {
    return this.list?.type === 'artist' ? this.list.artists : [];
  }

  get logs(): ListLog[] {
    return this.list?.type === 'log' ? this.list.logs : [];
  }

  get isEmpty(): boolean {
    return this.artists.length === 0 && this.logs.length === 0;
  }

  get coverImage(): string | null {
    return this.list?.preview[0] ?? null;
  }

  get currencyCode(): string {
    return this.settings.getCurrencyCode() || 'EUR';
  }

  logTitle(log: ListLog): string {
    return log.name?.trim() || log.artists[0] || 'Untitled Log';
  }

  logArtistsLabel(log: ListLog): string {
    return log.artists.join(', ');
  }

  rank(index: number): number | null {
    return this.list?.is_ranked ? index + 1 : null;
  }

  formatNumber(value: number | string | null | undefined, fractionDigits = 2): string {
    if (value === null || value === undefined || value === '') return '';
    const normalized = typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'));
    if (Number.isNaN(normalized)) return String(value);

    const sepChar = this.decimalSeparator === 'point' ? '.' : ',';
    const otherSep = sepChar === ',' ? '.' : ',';

    // format with a fixed base first, then put in the decimal separator
    const fixed = normalized.toFixed(fractionDigits);
    const [intPart, decPart] = fixed.split('.');

    // thousands separator for the integer part, always the other one so it never clashes with the decimal separator
    const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, otherSep);

    if (!decPart || fractionDigits === 0) {
      return groupedInt;
    }
    return `${groupedInt}${sepChar}${decPart}`;
  }

  formatAmount(value: number | string | null | undefined, fractionDigits = 2): string {
    const formatted = this.formatNumber(value, fractionDigits);
    if (!formatted) return '';
    return `${formatted} ${this.currencyCode}`;
  }

  formatTimeDisplay(timeOrDateStr?: string | null): string {
    if (!timeOrDateStr) return '';
    const trimmed = timeOrDateStr.trim();

    // 1. time only: HH:mm, HH:mm:ss or HH.mm
    const timeOnlyMatch = /^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/.exec(trimmed);
    if (timeOnlyMatch) {
      return this.formatHoursMinutes(Number(timeOnlyMatch[1]), timeOnlyMatch[2]);
    }

    // 2. datetime / ISO string with a time (e.g. 2026-05-10T20:30:00 or 2026-05-10 20:30)
    const isoTimeMatch = /[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(trimmed);
    if (isoTimeMatch) {
      return this.formatHoursMinutes(Number(isoTimeMatch[1]), isoTimeMatch[2]);
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: this.timeFormat === '12h',
      });
    }

    return trimmed;
  }

  private formatHoursMinutes(hours24: number, minutes: string): string {
    if (Number.isNaN(hours24) || hours24 < 0 || hours24 > 23) {
      return `${hours24}:${minutes}`;
    }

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

    const isoDateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(trimmed);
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
    const date = new Date(dateTimeStr.trim());
    if (Number.isNaN(date.getTime())) return dateTimeStr;
    return date.toLocaleString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: this.timeFormat === '12h',
    });
  }

  async shareList(): Promise<void> {
    if (await copyText(window.location.href)) {
      this.toast.showToast('success', 'Link copied to clipboard');
    } else {
      this.toast.showToast('error', 'Could not copy the link, please copy it from the address bar');
    }
  }

  editList(): void {
    if (!this.list || !this.canEdit) return;
    this.router.navigate(['/list', this.list.id, 'edit']);
  }

  toggleFeatured(): void {
    if (!this.list || !this.canFeature || this.isTogglingFeatured) return;
    const featured = !this.list.featured;
    if (featured && this.list.visibility !== 'public') {
      this.toast.showToast('error', 'Only public lists can be featured');
      return;
    }

    this.isTogglingFeatured = true;
    this.lists
      .editList(this.list.id, { featured })
      .pipe(
        finalize(() => {
          this.isTogglingFeatured = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (list) => {
          this.list = list;
          this.toast.showToast('success', featured ? 'List is now featured' : 'List is no longer featured');
        },
        error: (err) => {
          console.error('Failed to toggle featured:', err);
          this.toast.showToast('error', typeof err?.error?.detail === 'string' ? err.error.detail : 'Could not change featured status');
        },
      });
  }

  async deleteList() {
    if (!this.list || !this.canDelete || this.isDeleting) return;

    const confirmed = await this.overlay.confirm(
      'Are you sure you want to delete this list? This action cannot be undone.',
      { confirmText: 'Delete List', cancelText: 'Cancel' }
    );
    if (!confirmed) return;

    this.isDeleting = true;
    this.cdr.markForCheck();

    const deletedId = this.list.id;
    const owner = this.list.user.username;

    this.lists
      .deleteList(deletedId)
      .pipe(
        finalize(() => {
          this.isDeleting = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: () => {
          this.list = null;
          this.cdr.detectChanges();
          this.toast.showToast('success', 'List deleted');
          this.router.navigate(['/user', owner], {
            state: { deletedListId: deletedId },
          });
        },
        error: (err) => {
          console.error('Failed to delete list:', err);
          this.toast.showToast('error', 'Could not delete list');
        },
      });
  }
}