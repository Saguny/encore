import { Component, HostListener, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { GatewayService } from '../services/gateway-service';
import { CustomizationService } from '../services/customization-service';
import { OverlayService } from '../services/overlay-service';
import { MenuService } from '../services/menu-service';

@Component({
  imports: [RouterLink],
  selector: 'app-menu-component',
  styleUrl: './menu-component.css',
  templateUrl: './menu-component.html',
})
export class MenuComponent {
  private router = inject(Router);
  private overlay = inject(OverlayService);
  private customization = inject(CustomizationService);
  private gateway = inject(GatewayService);
  readonly menu = inject(MenuService);

  isMenuOpen = toSignal(this.menu.menu$, {
    initialValue: this.menu.menuSubject.value,
  });

  currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  isRoute(path: string, exact = false): boolean {
    const cleanUrl = (this.currentUrl() ?? '').split(/[?#]/)[0];
    if (exact) {
      return cleanUrl === path;
    }
    return cleanUrl === path || cleanUrl.startsWith(`${path}/`);
  }

  setMenu(value: boolean) {
    if (value) {
      this.menu.showMenu();
    } else {
      this.menu.hideMenu();
    }
  }

  openCustomizationOverlay() {
    this.overlay.showOverlay("customization");
  }

  openSettingsOverlay() {
    this.overlay.showOverlay("settings");
  }

  openGatewayOverlay() {
    this.overlay.showOverlay("gateway");
  }

  openInviteOverlay() {
    this.overlay.showOverlay("invite");
  }

  randomTheme() {
    this.customization.randomTheme();
  }

  logout() {
    this.gateway.logout();
    this.menu.hideMenu();
  }

  @HostListener('document:keydown.escape')
  onEscHandler() {
    if (!this.overlay.current.show && this.menu.menuSubject.value) {
      this.menu.hideMenu();
    }
  }
}