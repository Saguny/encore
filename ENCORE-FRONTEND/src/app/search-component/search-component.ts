import {
  Component,
  OnInit,
  OnDestroy,
  Renderer2,
  ChangeDetectorRef,
  PLATFORM_ID,
  Inject,
  HostListener,
  inject,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, merge, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, takeUntil } from 'rxjs/operators';
import { SearchService, SearchResult, SearchResultType, SearchType } from '../services/search-service';
import { GatewayService } from '../services/gateway-service';
import { SpinnerComponent } from '../spinner-component/spinner-component';

@Component({
  imports: [CommonModule, SpinnerComponent, FormsModule],
  selector: 'app-search-component',
  styleUrl: './search-component.css',
  templateUrl: './search-component.html',
})
export class SearchComponent implements OnInit, OnDestroy {
  @ViewChild('searchInputEl') private searchInputEl?: ElementRef<HTMLInputElement>;

  private readonly router = inject(Router);
  private readonly gateway = inject(GatewayService);
  private readonly destroy$ = new Subject<void>();
  private readonly typedQuery$ = new Subject<{ term: string; type: SearchType }>();
  private readonly immediateQuery$ = new Subject<{ term: string; type: SearchType }>();

  constructor(
    private search: SearchService,
    private renderer: Renderer2,
    private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  searchState = false;
  searchInput = '';
  loading = false;
  activeTab: SearchType = 'all';
  activeType: 'search' | 'quickCommands' = 'search';

  quickCommands: string[] = [
    'profile',
    'profile-edit',
    'home',
    'curations',
    'discover',
    'docs',
    'legal',
    'about',
    'changelog',
    'log',
    'list',
    'logout',
    'debug',
    'background',
    'accent',
    'theme',
    'customization-type',
    'update-notifications',
    'decimal-separator',
    'time-format',
    'currency',
  ];

  filteredCommands: string[] = [];
  results: SearchResult[] = [];

  readonly allSections: Array<{ type: SearchResultType; label: string }> = [
    { type: 'show', label: 'Logs' },
    { type: 'artist', label: 'Artists' },
    { type: 'user', label: 'Users' },
    { type: 'list', label: 'Lists' },
    { type: 'doc', label: 'Docs' },
  ];

  ngOnInit(): void {
    this.search.search$.pipe(takeUntil(this.destroy$)).subscribe((state) => {
      this.searchState = state;
      this.updateBodyScrollLock();
      if (state && this.activeType === 'quickCommands') {
        this.searchQuickCommand(this.searchInput.trimStart());
      }
      this.cdr.detectChanges();
      if (state) {
        this.focusSearchInput();
      }
    });

    const debounced$ = this.typedQuery$.pipe(
      debounceTime(400),
      distinctUntilChanged((a, b) => a.term === b.term && a.type === b.type)
    );

    merge(debounced$, this.immediateQuery$)
      .pipe(
        switchMap(({ term, type }) => {
          const cleaned = this.stripPrefix(term).trim();
          if (!cleaned) {
            this.results = [];
            this.loading = false;
            this.cdr.detectChanges();
            return of([] as SearchResult[]);
          }

          this.loading = true;
          this.cdr.detectChanges();

          return this.search.search(cleaned, type).pipe(
            catchError(() => of([] as SearchResult[]))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (res) => {
          this.results = Array.isArray(res) ? res : [];
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.results = [];
          this.loading = false;
          this.cdr.detectChanges();
        },
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private focusSearchInput(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    setTimeout(() => {
      const el =
        this.searchInputEl?.nativeElement ??
        (document.getElementById('search-input') as HTMLInputElement | null);
      el?.focus();
    }, 0);
  }

  resultsByType(type: SearchResultType): SearchResult[] {
    return this.results.filter((r) => r.type === type);
  }

  handleInput(value?: string) {
    if (typeof value === 'string') {
      this.searchInput = value;
    }

    const trimmed = this.searchInput.trimStart();

    if (trimmed.startsWith('/')) {
      this.activeType = 'quickCommands';
      this.results = [];
      this.loading = false;
      this.searchQuickCommand(trimmed);
      this.cdr.detectChanges();
      return;
    }

    this.activeType = 'search';

    const lower = trimmed.toLowerCase();
    if (lower.startsWith('log:') || lower.startsWith('show:')) {
      this.activeTab = 'logs';
    } else if (lower.startsWith('list:')) {
      this.activeTab = 'lists';
    } else if (lower.startsWith('artist:')) {
      this.activeTab = 'artists';
    } else if (lower.startsWith('user:')) {
      this.activeTab = 'users';
    } else if (lower.startsWith('doc:') || lower.startsWith('docs:')) {
      this.activeTab = 'docs';
    }

    this.executeSearch(this.searchInput, this.activeTab, false);
    this.cdr.detectChanges();
  }

  selectTab(tab: SearchType, event?: Event) {
    event?.preventDefault();
    event?.stopPropagation();
    this.activeTab = tab;
    this.executeSearch(this.searchInput, this.activeTab, true);
    this.cdr.detectChanges();
  }

  executeSearch(term: string, type: SearchType, immediate = false) {
    const cleaned = this.stripPrefix(term).trim();
    if (!cleaned) {
      this.results = [];
      this.loading = false;
      this.cdr.detectChanges();
      return;
    }

    if (immediate) {
      this.immediateQuery$.next({ term, type });
    } else {
      this.typedQuery$.next({ term, type });
    }
  }

  searchQuickCommand(term: string) {
    const cmdQuery = term.replace(/^\/+/, '').trim().toLowerCase();
    this.filteredCommands = cmdQuery
      ? this.quickCommands.filter((cmd) => cmd.toLowerCase().includes(cmdQuery))
      : [...this.quickCommands];
  }

  executeQuickCommand(cmd: string) {
    const normalized = cmd.replace(/^\/+/, '').trim().toLowerCase();
    const currentUsername =
      typeof (this.gateway as any)?.username === 'function' ? (this.gateway as any).username() : '';

    this.close();

    switch (normalized) {
      case 'home':
        this.router.navigate(['/']);
        break;
      case 'profile':
        this.router.navigate(currentUsername ? ['/user', currentUsername] : ['/']);
        break;
      case 'profile-edit':
        this.router.navigate(currentUsername ? ['/user', currentUsername, 'edit'] : ['/']);
        break;
      case 'curations':
        this.router.navigate(['/curations']);
        break;
      case 'discover':
        this.router.navigate(['/discover']);
        break;
      case 'docs':
        this.router.navigate(['/docs']);
        break;
      case 'legal':
        this.router.navigate(['/legal']);
        break;
      case 'about':
        this.router.navigate(['/about']);
        break;
      case 'changelog':
        this.router.navigate(['/changelog']);
        break;
      case 'log':
        this.router.navigate(['/log/new']);
        break;
      case 'list':
        this.router.navigate(['/list/new']);
        break;
      case 'logout':
        if (typeof (this.gateway as any)?.logout === 'function') {
          (this.gateway as any).logout();
        }
        this.router.navigate(['/']);
        break;
      default:
        if (
          currentUsername &&
          [
            'background',
            'accent',
            'theme',
            'customization-type',
            'update-notifications',
            'decimal-separator',
            'time-format',
            'currency',
          ].includes(normalized)
        ) {
          this.router.navigate(['/user', currentUsername, 'edit']);
        }
        break;
    }
  }

  openResult(item: SearchResult) {
    if (!item?.link) return;
    this.close();
    this.router.navigateByUrl(item.link);
  }

  private stripPrefix(raw: string): string {
    return raw.trimStart().replace(/^(log|show|list|artist|user|docs?):\s*/i, '');
  }

  close() {
    this.activeTab = 'all';
    this.activeType = 'search';
    this.searchInput = '';
    this.loading = false;
    this.results = [];
    this.search.hideSearch();
    this.cdr.detectChanges();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey() {
    if (this.searchState) {
      this.close();
    }
  }

  private updateBodyScrollLock() {
    if (isPlatformBrowser(this.platformId)) {
      const shouldLock = this.searchState;
      this.renderer.setStyle(document.body, 'overflow', shouldLock ? 'hidden' : '');
    }
  }
}