import { Component, input } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-spinner-component',
  styleUrl: './spinner-component.css',
  templateUrl: './spinner-component.html',
})
export class SpinnerComponent {
  loading = input(false);
}
