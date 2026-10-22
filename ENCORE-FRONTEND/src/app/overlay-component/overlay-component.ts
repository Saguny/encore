import { Component } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-overlay-component',
  styleUrl: './overlay-component.css',
  templateUrl: './overlay-component.html',
})
export class OverlayComponent {
  activeTabLogin: string = 'login';
}
