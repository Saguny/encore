import { Component, Inject, PLATFORM_ID, HostListener, OnInit } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { RouterLink } from '@angular/router';
import { OverlayComponent } from './overlay-component/overlay-component';
import { OverlayService } from './services/overlay-service';
import { ThemeService } from './services/theme-service';
import { VersionService } from './services/version-service';

@Component({
  imports: [RouterOutlet, RouterLink, OverlayComponent],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App implements OnInit {
  constructor(
    private overlay: OverlayService,
    private theme: ThemeService,
    public version: VersionService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  ngOnInit() {
    this.randomTheme();
  }

  randomTheme() {
    this.theme.initRandomTheme();
  }

  isLoggedIn: boolean = true;
  showScrollButton: boolean = false;
  showProfileSubmenu: boolean = false;

  openGatewayOverlay() {
    this.overlay.showOverlay("gateway");
  }

  openThemeOverlay() {
    this.overlay.showOverlay("theme");
  }

  openSearchOverlay() {
    this.overlay.showOverlay("search");
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (isPlatformBrowser(this.platformId)) {
      const target = event.target as HTMLElement;
      const clickedInside = target.closest('#profile-button') || target.closest('#profile-submenu');
      
      if (!clickedInside) {
        this.showProfileSubmenu = false;
      }
    }
  }

  @HostListener('window:scroll')
  onWindowScroll() {
    if (isPlatformBrowser(this.platformId)) {
      const scrollPosition = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
      this.showScrollButton = scrollPosition > 150;
    }
  }

  @HostListener("document:keydown.control.k", ["$event"])
  onCtrlKHandler(event: Event) {
    event.preventDefault();
    this.openSearchOverlay();
  }

  scrollToTop() {
    if (isPlatformBrowser(this.platformId)) {
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    }
  }
}