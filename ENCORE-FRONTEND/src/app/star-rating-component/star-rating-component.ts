import { Component, ElementRef, computed, input, model, signal, viewChild } from '@angular/core';

const MAX = 10;

const STARS = [0, 1, 2, 3, 4]
  .map((star) => {
    const points = Array.from({ length: 10 }, (_, i) => {
      const radius = i % 2 ? 4.6 : 10.5;
      const angle = (i * Math.PI) / 5;
      return `${(star * 24 + 12 + radius * Math.sin(angle)).toFixed(2)} ${(13 - radius * Math.cos(angle)).toFixed(2)}`;
    });
    return `M${points.join('L')}Z`;
  })
  .join('');

@Component({
  imports: [],
  selector: 'star-rating',
  styleUrl: './star-rating-component.css',
  templateUrl: './star-rating-component.html',
  host: {
    '[class.readonly]': 'readonly()',
    '[attr.role]': "readonly() ? 'img' : 'slider'",
    '[attr.tabindex]': 'readonly() ? null : 0',
    '[attr.aria-label]': "readonly() ? text() : 'Rating'",
    '[attr.aria-valuemin]': 'readonly() ? null : 0',
    '[attr.aria-valuemax]': 'readonly() ? null : 5',
    '[attr.aria-valuenow]': 'readonly() ? null : (value() ?? 0) / 2',
    '[attr.aria-valuetext]': 'readonly() ? null : text()',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointerleave)': 'reset()',
    '(pointercancel)': 'reset()',
    '(keydown)': 'onKey($event)',
  },
})
export class StarRatingComponent {
  readonly value = model<number | null>(null);
  readonly readonly = input(false);

  readonly path = STARS;
  readonly preview = signal<number | null>(null);
  readonly clip = computed(() => `inset(0 ${100 - ((this.preview() ?? this.value() ?? 0) / MAX) * 100}% 0 0)`);
  readonly text = computed(() => {
    const value = this.value();
    return value ? `${value / 2} out of 5 stars` : 'Not rated';
  });

  private readonly stars = viewChild.required<ElementRef<SVGElement>>('stars');
  private pressed = false;

  onPointerDown(event: PointerEvent): void {
    if (this.readonly() || event.button !== 0) return;
    this.pressed = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.preview.set(this.valueAt(event));
  }

  onPointerMove(event: PointerEvent): void {
    if (this.readonly()) return;
    if (this.pressed || event.pointerType === 'mouse') this.preview.set(this.valueAt(event));
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.pressed) return;
    this.value.set(this.valueAt(event));
    this.reset();
  }

  reset(): void {
    this.pressed = false;
    this.preview.set(null);
  }

  onKey(event: KeyboardEvent): void {
    if (this.readonly()) return;
    const current = this.value() ?? 0;
    const next = {
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      Home: 0,
      End: MAX,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.value.set(Math.min(MAX, Math.max(0, next)) || null);
  }

  private valueAt(event: PointerEvent): number {
    const { left, width } = this.stars().nativeElement.getBoundingClientRect();
    return Math.min(MAX, Math.max(1, Math.ceil(((event.clientX - left) / width) * MAX)));
  }
}
