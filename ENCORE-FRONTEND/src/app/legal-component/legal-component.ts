import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  selector: 'app-legal-component',
  styleUrl: './legal-component.css',
  templateUrl: './legal-component.html',
})
export class LegalComponent {
  activeTab: string = 'privacy-policy';
}
