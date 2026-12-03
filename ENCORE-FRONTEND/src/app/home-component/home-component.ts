import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GatewayService } from '../services/gateway-service';

@Component({
  imports: [RouterLink],
  selector: 'app-home-component',
  styleUrl: './home-component.css',
  templateUrl: './home-component.html',
})
export class HomeComponent {
  constructor(
    private gateway: GatewayService
  ) { }
}
