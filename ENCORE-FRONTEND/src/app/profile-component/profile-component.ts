import { Component, OnInit } from '@angular/core';
import { GatewayService, User } from '../services/gateway-service';
import { OverlayService } from '../services/overlay-service';
import { CommonModule } from '@angular/common';

@Component({
  imports: [CommonModule],
  selector: 'app-profile-component',
  styleUrl: './profile-component.css',
  templateUrl: './profile-component.html',
})
export class ProfileComponent implements OnInit{

  user: User | null = null;
  activeTab: string = 'profile'

  constructor(
    public gateway: GatewayService,
    private overlay: OverlayService
  ) { }

  ngOnInit(): void {
    this.gateway.getProfile().subscribe({
      next: (response) => {
        /*
        this.username = response.username; 
        this.bio = response.bio || ' ';
        this.links = response.links || {};
        */
       this.user = response;
      },
      error: (err) => {
        console.error('Error loading profile:', err);
        //this.username = 'Not logged in';
      }
    });
  }

  openGatewayOverlay() {
    this.overlay.showOverlay("gateway");
  }

  openProfileInfoOverlay() {
    this.overlay.showOverlay('profileInfo', '', '');
  }
}

