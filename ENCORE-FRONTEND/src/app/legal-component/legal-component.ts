import { Component } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-legal-component',
  styleUrl: './legal-component.css',
  templateUrl: './legal-component.html',
})
export class LegalComponent {
  activeTab: string = 'privacy-policy';
}
