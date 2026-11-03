import { Component, OnInit } from '@angular/core';
import { GatewayService } from '../services/gateway-service';
import { OverlayService } from '../services/overlay-service';
import { CommonModule } from '@angular/common';

@Component({
  imports: [CommonModule],
  selector: 'app-profile-component',
  styleUrl: './profile-component.css',
  templateUrl: './profile-component.html',
})
export class ProfileComponent implements OnInit{

  username:string = '';
  bio: string = '';
  links: any = {};

  activeTab: string = 'profile';

  constructor(
    public gateway: GatewayService,
    private overlay: OverlayService
  ) { }

  ngOnInit(): void {
    this.gateway.getProfile().subscribe({
      next: (response) => {
        this.username = response.username; 
        this.bio = response.bio || ' ';
        this.links = response.links || {};
      },
      error: (err) => {
        console.error('Fehler beim Laden des Profils:', err);
        this.username = 'Nicht eingeloggt';
      }
    });
  }

  openGatewayOverlay() {
    this.overlay.showOverlay("gateway");
  }

  openProfileInfoOverlay() {
    this.overlay.showOverlay('profileInfo', '', '', this.username);
  }
}

