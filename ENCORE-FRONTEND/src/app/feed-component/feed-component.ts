import { Component } from '@angular/core';
import { ToastService } from '../services/toast-service';

@Component({
  imports: [],
  selector: 'app-feed-component',
  styleUrl: './feed-component.css',
  templateUrl: './feed-component.html',
})
export class FeedComponent {
  constructor(
    private toast: ToastService
  ) {}
  activeTab: string = 'tab1';

  triggerToast() {
    this.toast.showToast("success", "this works! i think i think i think i think i think i think");
  }
}
