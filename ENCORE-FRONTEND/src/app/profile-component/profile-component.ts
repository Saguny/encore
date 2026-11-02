import { Component } from '@angular/core';
import { GatewayService } from '../services/gateway-service';
import { OverlayService } from '../services/overlay-service';

@Component({
  imports: [],
  selector: 'app-profile-component',
  styleUrl: './profile-component.css',
  templateUrl: './profile-component.html',
})
export class ProfileComponent {
  constructor(
    public gateway: GatewayService,
    private overlay: OverlayService
  ) { }

  activeTab: string = 'profile';

  openProfileInfoOverlay() {
    this.overlay.showOverlay('profileInfo', '', '', this.gateway.getProfile().username);
  }
}
