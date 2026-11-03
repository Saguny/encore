import { Component, Inject, PLATFORM_ID, HostListener, OnInit } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { RouterLink } from '@angular/router';
import { OverlayComponent } from './overlay-component/overlay-component';
import { OverlayService } from './services/overlay-service';
import { ThemeService } from './services/theme-service';
import { VersionService } from './services/version-service';
import { GatewayService } from './services/gateway-service';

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
    public gateway: GatewayService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  ngOnInit() {
    this.randomTheme();
  }

  randomTheme() {
    this.theme.initRandomTheme();
  }

  isLoggedIn: boolean = false;
  showScrollButton: boolean = false;
  showProfileSubmenu: boolean = false;

  openGatewayOverlay() {
    this.overlay.showOverlay("gateway");
  }

  openThemeOverlay() {
    this.overlay.showOverlay("theme");
  }

  @HostListener('window:scroll')
  onWindowScroll() {
    if (isPlatformBrowser(this.platformId)) {
      const scrollPosition = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
      this.showScrollButton = scrollPosition > 150;
    }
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