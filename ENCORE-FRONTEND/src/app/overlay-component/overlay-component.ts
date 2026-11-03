import { Component, OnInit, Renderer2, HostListener, ChangeDetectorRef, Inject, PLATFORM_ID } from '@angular/core';
import { OverlayService, OverlayState } from '../services/overlay-service';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ThemeService, AccentColor, BackgroundColor } from '../services/theme-service';
import { GatewayService, User } from '../services/gateway-service';
import { response } from 'express';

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
  emailInput: string | null = null;
  repeatPasswordInput: string | null = null;
  inviteCodeInput: string | null = null;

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

    this.gateway.login(this.usernameInput, this.passwordInput).subscribe({
      next: (response) => {
        console.log('login success', response);
        
        this.gateway.isLoggedIn.set(true);

        this.close();
      },
      error: (err) => {
        console.error('Login failed:', err);
        alert('Wrong username or password');
      }
    });
  }

  register(): void {
    this.usernameInput = (document.getElementById('regUsername') as HTMLInputElement).value;
    this.emailInput = (document.getElementById('regEmail') as HTMLInputElement).value;
    this.passwordInput = (document.getElementById('regPassword') as HTMLInputElement).value;
    this.repeatPasswordInput = (document.getElementById('regRepeatPassword') as HTMLInputElement).value;
    this.inviteCodeInput = (document.getElementById('inviteCode') as HTMLInputElement).value;

    if (this.passwordInput != this.repeatPasswordInput) {
      alert('Passwords do not match');
      return;
    }

    this.gateway.register(this.usernameInput, this.emailInput, this.passwordInput, this.inviteCodeInput).subscribe({
      next: (response) => {
        console.log('register success', response);
        
        this.close();
      },
      error: (err) => {
        console.error('register failed:', err);
        alert('invalid');
      }
    });
  }
}