import { Component, Inject, PLATFORM_ID, HostListener } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { RouterLink } from '@angular/router';
import { OverlayComponent } from './overlay-component/overlay-component';
import { OverlayService } from './services/overlay-service';

@Component({
  imports: [RouterOutlet, RouterLink, OverlayComponent],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  constructor(
    private overlay: OverlayService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  isLoggedIn: boolean = false;
  showScrollButton: boolean = false;
  showProfileSubmenu: boolean = false;

  openGatewayOverlay() {
    this.overlay.showOverlay("gateway");
  }

  @HostListener('window:scroll')
  onWindowScroll() {
    if (isPlatformBrowser(this.platformId)) {
      const scrollPosition = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
      this.showScrollButton = scrollPosition > 200;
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