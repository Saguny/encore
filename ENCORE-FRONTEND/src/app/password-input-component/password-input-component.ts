import { Component, input, model, signal } from '@angular/core';

@Component({
  imports: [],
  selector: 'password-input',
  styleUrl: './password-input-component.css',
  templateUrl: './password-input-component.html',
})
export class PasswordInputComponent {
  readonly value = model('');
  readonly inputId = input<string | null>(null);
  readonly autocomplete = input<'current-password' | 'new-password'>('current-password');

  readonly visible = signal(false);

  onInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
  }
}
