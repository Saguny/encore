import { Component, EventEmitter, Input, Output, HostListener } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GatewayService } from '../services/gateway-service';
import { CustomizationService } from '../services/customization-service';
import { OverlayService } from '../services/overlay-service';

@Component({
  imports: [RouterLink],
  selector: 'app-menu-component',
  styleUrl: './menu-component.css',
  templateUrl: './menu-component.html',
})
export class MenuComponent {
  constructor(
    private overlay: OverlayService,
    private customization: CustomizationService,
    private gateway: GatewayService
  ) { }

  @Input() showMenu: boolean = false;
  @Output() showMenuChange = new EventEmitter<boolean>();

  setMenu(value: boolean) {
    this.showMenu = value;
    this.showMenuChange.emit(this.showMenu);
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

  randomTheme() {
    this.customization.randomTheme();
  }

  logout() {
    this.gateway.logout();
    this.setMenu(false);
  }

  @HostListener('document:keydown.escape')
  onEscHandler() {
    if (this.overlay.current.show) {
      this.setMenu(false);
    }
  }
}