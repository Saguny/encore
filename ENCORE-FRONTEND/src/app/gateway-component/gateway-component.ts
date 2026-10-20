import { Component } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-gateway-component',
  styleUrl: './gateway-component.css',
  templateUrl: './gateway-component.html',
})
export class GatewayComponent {
  isLoginMode = true;

  toggleLoginMode() {
    this.isLoginMode = !this.isLoginMode;
  }
}
