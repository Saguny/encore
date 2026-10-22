import { Component } from '@angular/core';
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
    private overlay: OverlayService
  ) { }

  isLoggedIn: boolean = true;

  openGatewayOverlay() {
    this.overlay.showOverlay("gateway");
  }
}