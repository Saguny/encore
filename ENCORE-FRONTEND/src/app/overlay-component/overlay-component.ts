import { Component, OnInit, Renderer2, HostListener, ChangeDetectorRef, Inject, PLATFORM_ID } from '@angular/core';
import { OverlayService, OverlayState } from '../services/overlay-service';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { CustomizationService, AccentColor, BackgroundColor } from '../services/customization-service';
import { GatewayService } from '../services/gateway-service';
import { FormsModule } from '@angular/forms';

@Component({
  imports: [CommonModule, FormsModule],
  selector: 'app-overlay-component',
  styleUrl: './overlay-component.css',
  templateUrl: './overlay-component.html',
})
export class OverlayComponent implements OnInit {
  constructor(
    private overlay: OverlayService,
    private renderer: Renderer2,
    private cdr: ChangeDetectorRef,
    private customization: CustomizationService,
    private gateway: GatewayService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  overlayState: OverlayState = { show: false, type: 'info' };

  activeTabGateway: string = 'login';
  activeTabCustomization: string = 'accent';
  activeTabSearch: string = 'all';

  selectedAccentColor: AccentColor = 'white';
  selectedBackgroundColor: BackgroundColor = 'void-black';

  usernameInput: string = '';
  emailInput: string = '';
  passwordInput: string = '';
  passwordRepeatInput: string = '';
  inviteCodeInput: string = '';
  searchInput: string = '';

  searchType: string = 'Search:';

  ngOnInit() {
    this.overlay.overlay$.subscribe(state => {
      this.overlayState = state;

      if (isPlatformBrowser(this.platformId)) {
        this.renderer.setStyle(document.body, 'overflow', state.show ? 'hidden' : '');
      }

      this.cdr.detectChanges();
    });

    this.selectedAccentColor = this.customization.getAccentColor();
    this.selectedBackgroundColor = this.customization.getBackgroundColor();

    this.customization.currentAccentColor$.subscribe(v => this.selectedAccentColor = v);
    this.customization.currentBackgroundColor$.subscribe(v => this.selectedBackgroundColor = v);
  }

  changeAccentColor(accentColor: AccentColor) {
    this.customization.setAccentColor(accentColor);
  }

  changeBackgroundColor(backgroundColor: BackgroundColor) {
    this.customization.setBackgroundColor(backgroundColor);
  }

  randomTheme() {
    this.customization.initRandomTheme();
  }

  close() {
    this.clearForm();
    this.overlay.hideOverlay();
  }

  login(): void {


    this.gateway.login(this.usernameInput, this.passwordInput).subscribe({
      next: (response) => {
        console.log('login success', response);
        
        //this.gateway.isLoggedIn.set(true);

        this.close();
      },
      error: (err) => {
        console.error('Login failed:', err);
        alert('Wrong username or password');
      }
    });
  }

  register(): void {


    if (this.passwordInput != this.passwordRepeatInput) {
      alert('Passwords do not match');
      return;
    }
    search(): void {
      //implement search here
    }

    onInputChange() {
      if (this.searchInput.length > 0 && this.searchInput.startsWith('/')) {
        this.searchType = "Command:";
      } else {
        this.searchType = "Search:";
      }
      this.search();
    }

    @HostListener('document:keydown.escape')
    onEscHandler() {
      if (this.overlayState.show) {
        this.close();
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

  @HostListener('document:keydown', ['$event'])
  onGlobalKeydown(event: KeyboardEvent) {
    if (this.overlayState.show && this.overlayState.type === "search") {
      if (event.key === "/" && document.activeElement?.id !== 'search-input') {
        this.searchInput = "/";
        this.searchType = "Command:";
        event.preventDefault();
      }
    }
  }

  @HostListener("document:keydown.enter", ["$event"])
  onEnterHandler(event: Event) {
    event.preventDefault();
    if (this.overlayState.show && this.overlayState.type === 'gateway' && this.activeTabGateway === 'login') {
      this.login();
    } else if (this.overlayState.show && this.overlayState.type === 'gateway' && this.activeTabGateway === 'register') {
      this.register();
    }
  }

  clearForm() {
    this.usernameInput = '';
    this.emailInput = '';
    this.passwordInput = '';
    this.passwordRepeatInput = '';
    this.inviteCodeInput = '';
  }
}
