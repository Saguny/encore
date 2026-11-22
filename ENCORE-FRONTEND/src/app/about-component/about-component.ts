import { Component } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-about-component',
  styleUrl: './about-component.css',
  templateUrl: './about-component.html',
})
export class AboutComponent {
  scroll(element: HTMLElement): void {
    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
