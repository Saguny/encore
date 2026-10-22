import { Component, OnInit, Renderer2, HostListener, ChangeDetectorRef, Inject, PLATFORM_ID } from '@angular/core';
import { OverlayService, OverlayState } from '../services/overlay-service';
import { CommonModule, isPlatformBrowser } from '@angular/common';

@Component({
  imports: [CommonModule],
  selector: 'app-overlay-component',
  styleUrl: './overlay-component.css',
  templateUrl: './overlay-component.html',
})
export class OverlayComponent implements OnInit {
  constructor(
    private overlay: OverlayService,
    private renderer: Renderer2,
    private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  overlayState: OverlayState = { show: false, type: 'info' };
  activeTabGateway: string = 'login';

  ngOnInit() {
    this.overlay.overlay$.subscribe(state => {
      this.overlayState = state;

      if (isPlatformBrowser(this.platformId)) {
        this.renderer.setStyle(document.body, 'overflow', state.show ? 'hidden' : '');
      }

      this.cdr.detectChanges();
    });
  }

  close() {
    this.overlay.hideOverlay();
  }

  @HostListener('document:keydown.escape')
  onEscHandler() {
    if (this.overlayState.show) {
      this.close();
    }
  }
}