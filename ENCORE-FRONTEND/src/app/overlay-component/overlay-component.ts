import { Component, OnInit, Renderer2, HostListener, ChangeDetectorRef, Inject, PLATFORM_ID } from '@angular/core';
import { OverlayService, OverlayState } from '../services/overlay-service';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { CustomizationService, AccentColor, BackgroundColor } from '../services/customization-service';
import { GatewayService, UserUpdate } from '../services/gateway-service';
import { FormsModule } from '@angular/forms';
import { ToastService } from '../services/toast-service';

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
    private toast: ToastService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  overlayState: OverlayState = { show: false, type: 'idle' };

  activeTabGateway: string = 'login';
  activeTabCustomization: string = 'dark-bg';
  activeTabSearch: string = 'all';
  activeTabNotification: string = 'recent';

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
    this.customization.randomTheme();
  }

  close() {
    if (this.overlayState.type === 'gateway') {
      this.clearForm();
    }

    if (this.overlayState.type === 'customization') {
      this.gateway.getProfile().subscribe({
        next: (profile) => {
          if (!profile) {
            this.overlay.hideOverlay();
            return;
          }

          const hasColorChanged =
            profile.background_color !== this.selectedBackgroundColor ||
            profile.accent_color !== this.selectedAccentColor;

          if (!hasColorChanged) {
            this.overlay.hideOverlay();
            return;
          }

          const newUpdate: UserUpdate = {
            accent_color: this.selectedAccentColor,
            background_color: this.selectedBackgroundColor,
          };

          this.gateway.editProfile(newUpdate).subscribe({
            next: () => {
              this.toast.showToast('success', 'Colors were successfully saved');
              this.overlay.hideOverlay();
            },
            error: () => {
              this.toast.showToast('error', 'Failed to save colors');
              this.overlay.hideOverlay();
            },
          });
        },
        error: () => {
          this.overlay.hideOverlay();
        },
      });
      return;
    }

    this.overlay.hideOverlay();
  }

  login() {
    this.gateway.login(this.usernameInput, this.passwordInput).subscribe({
      next: () => {
        this.toast.showToast("success", "Successfully logged in");
        this.close();
      },
      error: () => {
        this.toast.showToast("error", "Wrong username or password");
      }
    });
  }

  register() {
    if (this.passwordInput != this.passwordRepeatInput) {
      this.toast.showToast("error", "Passwords do not match");
      return;
    }

    this.gateway.register(this.usernameInput, this.emailInput, this.passwordInput, this.inviteCodeInput).subscribe({
      next: () => {
        this.toast.showToast("success", "Successfully registered");
        this.gateway.isLoggedIn.set(true);
        this.gateway.loadProfile();
        this.close();
      },
      error: () => {
        this.toast.showToast("error", "Registration failed");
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
    if (this.overlayState.show && this.overlayState.type === 'gateway' && this.activeTabGateway === 'login') {
      event.preventDefault();
      this.login();
    } else if (this.overlayState.show && this.overlayState.type === 'gateway' && this.activeTabGateway === 'register') {
      event.preventDefault();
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
  }
}
