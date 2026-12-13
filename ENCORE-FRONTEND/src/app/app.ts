import { Component, Inject, PLATFORM_ID, HostListener, OnInit } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { RouterLink } from '@angular/router';
import { OverlayComponent } from './overlay-component/overlay-component';
import { ToastComponent } from './toast-component/toast-component';
import { MenuComponent } from './menu-component/menu-component';
import { OverlayService } from './services/overlay-service';
import { CustomizationService } from './services/customization-service';
import { VersionService } from './services/version-service';
import { GatewayService } from './services/gateway-service';
import { ToastService } from './services/toast-service';
import { SettingsService } from './services/settings-service';

@Component({
  imports: [RouterOutlet, RouterLink, OverlayComponent, ToastComponent, MenuComponent],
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
    private settings: SettingsService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  ngOnInit() {
    this.settings.loadSettings();
    this.gateway.loadTheme();

    if (this.version.shouldShowUpdateOverlay()) {
      this.overlay.showOverlay("update");
    }
  }

  randomTheme() {
    this.customization.randomTheme();
  }

  isLoggedIn: boolean = true;
  showScrollButton: boolean = false;
  showMenu: boolean = false;

  toggleMenu(show?: boolean) {
    this.showMenu = show !== undefined ? show : !this.showMenu;
  }

  openGatewayOverlay() {
    this.overlay.showOverlay("gateway");
  }

  openCustomizationOverlay() {
    this.overlay.showOverlay("customization");
  }

  openSearchOverlay() {
    this.overlay.showOverlay("search");
  }

  openSettingsOverlay() {
    this.overlay.showOverlay("settings");
  }

  openDebugOverlay() {
    this.overlay.showOverlay("debug");
  }

  openUpdateOverlay() {
    this.overlay.showOverlay("update");
  }

  logout() {
    this.gateway.logout();
    this.toast.showToast("success", "Logged out");
  }

  scrollToTop() {
    if (isPlatformBrowser(this.platformId)) {
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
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