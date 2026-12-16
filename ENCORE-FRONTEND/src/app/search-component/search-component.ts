import { Component, OnInit, Renderer2, ChangeDetectorRef, PLATFORM_ID, Inject, HostListener } from '@angular/core';
import { SearchService, SearchResult } from '../services/search-service';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SpinnerComponent } from '../spinner-component/spinner-component';

@Component({
  imports: [SpinnerComponent, FormsModule],
  selector: 'app-search-component',
  styleUrl: './search-component.css',
  templateUrl: './search-component.html',
})
export class SearchComponent implements OnInit {
  constructor(
    private search: SearchService,
    private renderer: Renderer2,
    private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  searchState: boolean = false;
  searchInput: string = "";
  loading: boolean = true;
  activeTab: string = "all";
  activeType: string = "search";

  quickCommands: string[] = ["profile", "profile-edit", "home", "curations", "discover", "docs", "legal", "about", "changelog", "log", "list",
    "logout", "debug", "background", "accent", "theme", "customization-type", "update-notifications", "decimal-separator", "time-format", "currency"];

  ngOnInit(): void {
    this.search.search$.subscribe(state => {
      this.searchState = state;
      this.updateBodyScrollLock();
      this.cdr.markForCheck();
    });
  }

  handleInput() {
    const trimmed = this.searchInput.trimStart();

    if (trimmed.startsWith("/")) {
      this.activeType = "quickCommands";
      this.searchQuickCommand(trimmed);
      return;
    }

    this.activeType = "search";

    const lower = trimmed.toLowerCase();
    if (lower.startsWith("log:")) {
      this.activeTab = "logs";
    } else if (lower.startsWith("list:")) {
      this.activeTab = "lists";
    } else if (lower.startsWith("artist:")) {
      this.activeTab = "artists";
    } else if (lower.startsWith("user:")) {
      this.activeTab = "users";
    } else {
      this.activeTab = "all";
    }

    this.executeSearch(this.searchInput, this.activeTab);
  }

  executeSearch(term: string, type: string) {
    //this.search.search()
  }

  searchQuickCommand(term: string) { }

  executeQuickCommand(term: string) { }

  close() {
    this.activeTab = "all";
    this.activeType = "search";
    this.searchInput = "";
    this.search.hideSearch();
  }

  @HostListener("document:keydown.escape")
  onEscapeKey() {
    if (this.searchState) {
      this.close();
    }
  }

  private updateBodyScrollLock() {
    if (isPlatformBrowser(this.platformId)) {
      const shouldLock = this.searchState;
      this.renderer.setStyle(document.body, "overflow", shouldLock ? "hidden" : "");
    }
  }
}