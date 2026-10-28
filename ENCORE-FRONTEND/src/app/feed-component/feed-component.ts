import { Component } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-feed-component',
  styleUrl: './feed-component.css',
  templateUrl: './feed-component.html',
})
export class FeedComponent {
  activeTab: string = 'tab1';
}
