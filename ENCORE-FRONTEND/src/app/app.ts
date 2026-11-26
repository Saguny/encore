import { Component, Inject, PLATFORM_ID, HostListener, OnInit } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { RouterLink } from '@angular/router';
import { OverlayComponent } from './overlay-component/overlay-component';
import { ToastComponent } from './toast-component/toast-component';
import { OverlayService } from './services/overlay-service';
import { CustomizationService } from './services/customization-service';
import { VersionService } from './services/version-service';
import { GatewayService } from './services/gateway-service';
import { ToastService } from './services/toast-service';

@Component({
  imports: [RouterOutlet, RouterLink, OverlayComponent, ToastComponent],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App implements OnInit {
  constructor(
    private overlay: OverlayService,
    private customization: CustomizationService,
    public version: VersionService,
    public gateway: GatewayService,
    private toast: ToastService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  ngOnInit() {
    this.gateway.loadTheme();
  }

  randomTheme() {
    this.customization.randomTheme();
  }

  isLoggedIn: boolean = true;
  showScrollButton: boolean = false;
  showProfileSubmenu: boolean = false;

  openGatewayOverlay() {
    this.overlay.showOverlay("gateway");
  }

  openCustomizationOverlay() {
    this.overlay.showOverlay("customization");
  }

  openSearchOverlay() {
    this.overlay.showOverlay("search");
  }

  openNotificationOverlay() {
    this.overlay.showOverlay("notification");
  }

  openSettingsOverlay() {
    this.overlay.showOverlay("settings");
  }

  openDebugOverlay() {
    this.overlay.showOverlay("debug");
  }

  logout() {
    this.gateway.logout();
    this.toast.showToast("success", "Successfully logged out");
  }

  scrollToTop() {
    if (isPlatformBrowser(this.platformId)) {
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    }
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

  @HostListener("document:keydown", ["$event"])
  onCtrlKHandler(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.toggleSearchOverlay();
    }
  }

  @HostListener("document:keydown", ["$event"])
  onCtrlShiftDHandler(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      this.openDebugOverlay();
    }
  }

  toggleSearchOverlay() {
    const currentState = this.overlay.current;

    if (currentState.show && currentState.type === 'search') {
      this.overlay.hideOverlay();
    } else {
      this.openSearchOverlay()
    }
  }
}