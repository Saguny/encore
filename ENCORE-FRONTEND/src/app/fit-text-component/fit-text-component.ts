import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, signal, viewChild } from '@angular/core';

const MAX_LINES = 2;

@Component({
  imports: [],
  selector: 'fit-text',
  styleUrl: './fit-text-component.css',
  templateUrl: './fit-text-component.html',
  host: { '[title]': 'full()' },
})
export class FitTextComponent {
  readonly full = input.required<string>();
  readonly short = input.required<string>();
  readonly fits = signal(true);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly probe = viewChild.required<ElementRef<HTMLElement>>('probe');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const host = this.host.nativeElement;
      const probe = this.probe().nativeElement;
      const text = probe.firstElementChild!;
      const observer = new ResizeObserver(() =>
        this.fits.set(text.getClientRects().length <= MAX_LINES && probe.scrollWidth <= host.clientWidth)
      );
      observer.observe(host);
      observer.observe(probe);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
