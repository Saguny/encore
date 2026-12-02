import { Component } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-changelog-component',
  styleUrl: './changelog-component.css',
  templateUrl: './changelog-component.html',
})
export class ChangelogComponent {
  activeTab: string = 'alpha'

  scroll(element: HTMLElement): void {
    console.log('Clicked scroll with:', element);
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
