import { Component } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-changelog-component',
  styleUrl: './changelog-component.css',
  templateUrl: './changelog-component.html',
})
export class ChangelogComponent {
  activeTab: string = 'alpha'
}
