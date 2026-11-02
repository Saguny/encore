import { Component, OnInit, Renderer2, HostListener, ChangeDetectorRef, Inject, PLATFORM_ID } from '@angular/core';
import { OverlayService, OverlayState } from '../services/overlay-service';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ThemeService, AccentColor, BackgroundColor } from '../services/theme-service';
import { GatewayService, User } from '../services/gateway-service';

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
    private theme: ThemeService,
    private gateway: GatewayService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  overlayState: OverlayState = { show: false, type: 'info' };

  activeTabGateway: string = 'login';
  activeTabTheme: string = 'accent';

  selectedAccentColor: AccentColor = 'white';
  selectedBackgroundColor: BackgroundColor = 'pure-black';

  usernameInput: string | null = null;
  passwordInput: string | null = null;

  ngOnInit() {
    this.overlay.overlay$.subscribe(state => {
      this.overlayState = state;

      if (isPlatformBrowser(this.platformId)) {
        this.renderer.setStyle(document.body, 'overflow', state.show ? 'hidden' : '');
      }

      this.cdr.detectChanges();
    });

    this.selectedAccentColor = this.theme.getAccentColor();
    this.selectedBackgroundColor = this.theme.getBackgroundColor();

    this.theme.currentAccentColor$.subscribe(v => this.selectedAccentColor = v);
    this.theme.currentBackgroundColor$.subscribe(v => this.selectedBackgroundColor = v);
  }

  changeAccentColor(accentColor: AccentColor) {
    this.theme.setAccentColor(accentColor);
  }

  changeBackgroundColor(backgroundColor: BackgroundColor) {
    this.theme.setBackgroundColor(backgroundColor);
  }

  randomTheme() {
    this.theme.initRandomTheme();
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

  login(): void {
    this.usernameInput = (document.getElementById('username') as HTMLInputElement).value;
    this.passwordInput = (document.getElementById('password') as HTMLInputElement).value;

    this.gateway.login(this.usernameInput, this.passwordInput);
  }

  @HostListener("document:keydown.enter", ["$event"])
    onEnterHandler(event: Event) {
        event.preventDefault();
        if (this.overlayState.show && this.overlayState.type === 'search') {
            this.search();
        }
    }

    search() {
        //Implement proper logic here
        alert("works!");
    }
}