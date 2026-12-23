import { Component, OnInit, Renderer2, HostListener, ChangeDetectorRef, Inject, PLATFORM_ID } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { OverlayService, OverlayState, ConfirmState } from '../services/overlay-service';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { CustomizationService, AccentColor, BackgroundColor } from '../services/customization-service';
import { GatewayService, UserUpdate } from '../services/gateway-service';
import { UserService } from '../services/user-service';
import { FormsModule } from '@angular/forms';
import { ToastService } from '../services/toast-service';
import { DropdownComponent } from '../dropdown-component/dropdown-component';
import { SettingsService, CustomizationType, UpdateNotifications, CurrencyCode, DecimalSeparator, TimeFormat } from '../services/settings-service';
import { VersionService } from '../services/version-service';
import { MenuService } from '../services/menu-service';
import { SpinnerMiniComponent } from '../spinner-mini-component/spinner-mini-component';

@Component({
  imports: [CommonModule, FormsModule, DropdownComponent, RouterLink, SpinnerMiniComponent],
  selector: 'app-overlay-component',
  styleUrl: './overlay-component.css',
  templateUrl: './overlay-component.html',
})
export class OverlayComponent implements OnInit {
  constructor(
    public overlay: OverlayService,
    private renderer: Renderer2,
    private cdr: ChangeDetectorRef,
    private customization: CustomizationService,
    private gateway: GatewayService,
    private userService: UserService,
    private settings: SettingsService,
    private toast: ToastService,
    public menu: MenuService,
    private router: Router,
    private version: VersionService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  overlayState: OverlayState = { show: false, type: 'idle' };
  confirmState: ConfirmState = { open: false, message: '', confirmText: 'Confirm', cancelText: 'Cancel' };
  displayVersion: string = "";

  activeTabGateway: string = 'login';
  activeTabCustomization: string = 'dark-mode';
  activeTabNotification: string = 'recent';

  selectedAccentColor: AccentColor = 'white';
  selectedBackgroundColor: BackgroundColor = 'void-black';

  selectedCustomizationType: CustomizationType = 'themes';
  selectedUpdateNotifications: UpdateNotifications = "show";
  selectedDecimalSeparator: DecimalSeparator = 'comma';
  selectedCurrencyCode: CurrencyCode = 'EUR';
  selectedTimeFormat: TimeFormat = '24h';

  readonly currencyCodes: CurrencyCode[] = ['EUR', 'USD', 'GBP', 'CHF', 'SEK', 'NOK', 'PLN', 'CAD', 'AUD', 'BRL', 'JPY', 'CNY', 'KRW', 'SGD', 'INR'];

  usernameInput: string = '';
  emailInput: string = '';
  passwordInput: string = '';
  passwordRepeatInput: string = '';
  inviteCodeInput: string = '';

  generatedInviteCode: string = '';
  inviteLoading: boolean = false;
  inviteError: string | null = null;

  verifyCodeInput: string = '';
  verifyEmailAddress: string = '';
  verifyLoading: boolean = false;
  resendLoading: boolean = false;

  resetStep: 'email' | 'code' = 'email';
  resetEmail: string = '';
  resetCode: string = '';
  resetPasswordInput: string = '';
  resetPasswordRepeat: string = '';
  resetLoading: boolean = false;

  ngOnInit() {
    this.overlay.overlay$.subscribe(state => {
      this.overlayState = state;
      if (state.show && state.type === 'invite') {
        this.loadInviteCode();
      }
      if (state.show && state.type === 'verify' && !this.verifyEmailAddress) {
        this.loadVerifyEmailAddress();
      }
      this.updateBodyScrollLock();
      this.cdr.markForCheck();
    });

    this.overlay.confirm$.subscribe(state => {
      this.confirmState = state;
      this.updateBodyScrollLock();
      this.cdr.markForCheck();
    });

    this.displayVersion = this.version.getDisplayVersion();

    this.selectedAccentColor = this.customization.getAccentColor();
    this.selectedBackgroundColor = this.customization.getBackgroundColor();

    this.customization.currentAccentColor$.subscribe(v => this.selectedAccentColor = v);
    this.customization.currentBackgroundColor$.subscribe(v => this.selectedBackgroundColor = v);

    this.settings.currentCustomizationType$.subscribe(v => this.selectedCustomizationType = v);
    this.settings.currentUpdateNotifications$.subscribe(v => this.selectedUpdateNotifications = v);
    this.settings.currentDecimalSeparator$.subscribe(v => this.selectedDecimalSeparator = v);
    this.settings.currentCurrencyCode$.subscribe(v => this.selectedCurrencyCode = v);
    this.settings.currentTimeFormat$.subscribe(v => this.selectedTimeFormat = v);
  }

  private updateBodyScrollLock() {
    if (isPlatformBrowser(this.platformId)) {
      const shouldLock = this.overlayState.show || this.confirmState.open;
      this.renderer.setStyle(document.body, 'overflow', shouldLock ? 'hidden' : '');
    }
  }

  changeAccentColor(accentColor: AccentColor) {
    this.customization.setAccentColor(accentColor, false, true);
  }

  changeBackgroundColor(backgroundColor: BackgroundColor) {
    this.customization.setBackgroundColor(backgroundColor, false, true);
  }

  changeTheme(name: string, mode: string) {
    this.customization.applyCuratedTheme(name, mode);
  }

  changeCustomizationType() {
    if (this.selectedCustomizationType === 'themes') {
      this.settings.setCustomizationType('custom');
    } else {
      this.settings.setCustomizationType('themes');
    }
  }

  changeUpdateNotifications() {
    if (this.selectedUpdateNotifications === "show") {
      this.settings.setUpdateNotifications('hide');
    } else {
      this.settings.setUpdateNotifications('show');
    }
  }

  changeDecimalSeparator() {
    if (this.selectedDecimalSeparator === 'comma') {
      this.settings.setDecimalSeparator('point');
    } else {
      this.settings.setDecimalSeparator('comma');
    }
  }

  changeTimeFormat() {
    if (this.selectedTimeFormat === '24h') {
      this.settings.setTimeFormat('12h');
    } else {
      this.settings.setTimeFormat('24h');
    }
  }

  changeCurrencyCode(currencyCode: CurrencyCode) {
    this.settings.setCurrencyCode(currencyCode);
  }

  async resetSettings() {
    const confirmed = await this.overlay.confirm(
      'Reset all settings to their default values?',
      { confirmText: 'Reset all', cancelText: 'Cancel' }
    );
    if (!confirmed) {
      return;
    }

    this.settings.resetSettings();
    this.toast.showToast('success', 'Settings reset to default');
  }

  loadInviteCode(): void {
    this.inviteLoading = true;
    this.inviteError = null;
    this.generatedInviteCode = '';
    this.cdr.markForCheck();

    this.userService.createInviteCode().subscribe({
      next: (code) => {
        this.inviteLoading = false;
        this.generatedInviteCode = code;
        if (!code) {
          this.inviteError = 'No invite code returned.';
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('Failed to generate invite code:', err);
        this.inviteLoading = false;
        const message =
          typeof err?.error?.detail === 'string' && err.error.detail.trim()
            ? err.error.detail
            : 'Could not generate invite code.';
        this.inviteError = message;
        this.toast.showToast('error', message);
        this.cdr.markForCheck();
      },
    });
  }

  async copyInviteCode(): Promise<void> {
    if (!this.generatedInviteCode) {
      this.toast.showToast('error', 'No invite code to copy');
      return;
    }

    await navigator.clipboard.writeText(this.generatedInviteCode);
    this.toast.showToast('success', 'Copied invite code');
  }

  close() {
    if (this.overlayState.type === 'error') {
      this.overlay.hideOverlay();
      this.router.navigate(['/']);
      return;
    }

    if (this.overlayState.type === 'update') {
      this.overlay.hideOverlay();
      this.version.acknowledgeCurrentVersion();
      return;
    }

    if (this.overlayState.type === 'gateway') {
      this.overlay.hideOverlay();
      this.clearForm();
      return;
    }

    if (this.overlayState.type === 'reset') {
      this.resetCode = '';
      this.resetPasswordInput = '';
      this.resetPasswordRepeat = '';
      this.overlay.hideOverlay();
      return;
    }

    if (this.overlayState.type === 'verify') {
      this.verifyCodeInput = '';
      this.verifyEmailAddress = '';
      this.overlay.hideOverlay();
      return;
    }

    if (this.overlayState.type === 'invite') {
      this.generatedInviteCode = '';
      this.inviteError = null;
      this.inviteLoading = false;
      this.overlay.hideOverlay();
      return;
    }

    if (this.overlayState.type === 'settings') {
      this.gateway.getProfile().subscribe({
        next: (profile) => {
          if (!profile) {
            this.overlay.hideOverlay();
            return;
          }

          const hasSettingsChanged =
            profile.currency !== this.selectedCurrencyCode ||
            profile.decimal_separator !== this.selectedDecimalSeparator ||
            profile.time_format !== this.selectedTimeFormat;

          if (!hasSettingsChanged) {
            this.overlay.hideOverlay();
            return;
          }

          const newUpdate: UserUpdate = {
            currency: this.selectedCurrencyCode,
            decimal_separator: this.selectedDecimalSeparator,
            time_format: this.selectedTimeFormat
          };

          this.gateway.editProfile(newUpdate).subscribe({
            next: () => {
              this.toast.showToast('success', 'Saved settings');
              this.overlay.hideOverlay();
            },
            error: () => {
              this.toast.showToast('error', 'Failed to save settings');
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
              this.toast.showToast('success', 'Saved colors');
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
        this.gateway.getProfile().subscribe({
          next: (profile) => {
            this.toast.showToast("success", `Welcome back, ${profile.username}!`);
            if (profile.email_verified === false) {
              this.verifyEmailAddress = profile.email;
              this.overlay.showOverlay('verify');
            }
          }
        });

        this.close();
      },
      error: (err) => {
        const detail = err?.error?.detail;
        const message = (err?.status === 403 || err?.status === 429) && typeof detail === 'string'
          ? detail
          : err?.status === 401 || err?.status === 422
            ? "Wrong username or password"
            : "Could not log in, try again later";
        this.toast.showToast("error", message);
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
        const email = this.emailInput;
        this.clearForm();
        this.gateway.getProfile().subscribe({
          next: (profile) => {
            if (profile?.email_verified === false) {
              this.toast.showToast("success", "Account created, we sent you a code via email");
              this.verifyEmailAddress = email;
              this.overlay.showOverlay('verify');
            } else {
              this.toast.showToast("success", `Welcome to ENCORE, ${profile?.username ?? ''}!`);
              this.overlay.hideOverlay();
            }
          },
          error: () => this.overlay.hideOverlay(),
        });
      },
      error: (err) => {
        const detail = err?.error?.detail;
        const message = typeof detail === 'string'
          ? detail
          : Array.isArray(detail) && detail[0]?.msg
            ? `${detail[0].loc?.at(-1) ?? 'input'}: ${detail[0].msg}`
            : 'Registration failed';
        this.toast.showToast("error", message);
      }
    });
  }

  loadVerifyEmailAddress(): void {
    this.gateway.getProfile().subscribe({
      next: (profile) => {
        this.verifyEmailAddress = profile?.email ?? '';
        this.cdr.markForCheck();
      },
    });
  }

  verify(): void {
    const code = this.verifyCodeInput.replace(/\s/g, '');
    if (!/^\d{6}$/.test(code)) {
      this.toast.showToast("error", "The code has 6 digits");
      return;
    }

    this.verifyLoading = true;
    this.cdr.markForCheck();
    this.gateway.verifyEmail(code).subscribe({
      next: () => {
        this.verifyLoading = false;
        this.toast.showToast("success", "Email verified, have fun!");
        this.close();
        this.cdr.markForCheck();
      },
      error: () => {
        this.verifyLoading = false;
        this.toast.showToast("error", "This code is wrong or expired");
        this.cdr.markForCheck();
      },
    });
  }

  resendCode(): void {
    this.resendLoading = true;
    this.cdr.markForCheck();
    this.gateway.resendVerifyCode().subscribe({
      next: () => {
        this.resendLoading = false;
        this.verifyCodeInput = '';
        this.toast.showToast("success", "Sent you a new code");
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.resendLoading = false;
        const message = err?.status === 429 ? "Too many codes, try again in an hour" : "Could not send a new code";
        this.toast.showToast("error", message);
        this.cdr.markForCheck();
      },
    });
  }

  resetPassword() {
    this.resetStep = 'email';
    this.resetEmail = this.usernameInput.includes('@') ? this.usernameInput.trim() : '';
    this.resetCode = '';
    this.resetPasswordInput = '';
    this.resetPasswordRepeat = '';
    this.overlay.showOverlay('reset');
  }

  sendResetCode(): void {
    const email = this.resetEmail.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      this.toast.showToast("error", "Enter the email of your account");
      return;
    }

    this.resetLoading = true;
    this.cdr.markForCheck();
    this.gateway.forgotPassword(email).subscribe({
      next: () => {
        this.resetLoading = false;
        this.resetStep = 'code';
        this.toast.showToast("success", `If there is an account for ${email}, we sent a code`);
        this.cdr.markForCheck();
      },
      error: () => {
        this.resetLoading = false;
        this.toast.showToast("error", "Could not send a code");
        this.cdr.markForCheck();
      },
    });
  }

  confirmReset(): void {
    const code = this.resetCode.replace(/\s/g, '');
    if (!/^\d{6}$/.test(code)) {
      this.toast.showToast("error", "The code has 6 digits");
      return;
    }
    if (this.resetPasswordInput.length < 8) {
      this.toast.showToast("error", "The new password needs at least 8 characters");
      return;
    }
    if (this.resetPasswordInput !== this.resetPasswordRepeat) {
      this.toast.showToast("error", "Passwords do not match");
      return;
    }

    this.resetLoading = true;
    this.cdr.markForCheck();
    this.gateway.resetPassword(this.resetEmail.trim(), code, this.resetPasswordInput).subscribe({
      next: () => {
        this.resetLoading = false;
        this.toast.showToast("success", "Password changed, you can log in now");
        this.usernameInput = this.resetEmail.trim();
        this.resetCode = '';
        this.resetPasswordInput = '';
        this.resetPasswordRepeat = '';
        this.activeTabGateway = 'login';
        this.overlay.showOverlay('gateway');
        this.cdr.markForCheck();
      },
      error: () => {
        this.resetLoading = false;
        this.toast.showToast("error", "This code is wrong or expired");
        this.cdr.markForCheck();
      },
    });
  }

  clearForm() {
    this.usernameInput = '';
    this.emailInput = '';
    this.passwordInput = '';
    this.passwordRepeatInput = '';
    this.inviteCodeInput = '';
  }

  getDebugInfo() {
    const ua = navigator.userAgent;

    const os = this.detectOS(ua);
    const browser = this.detectBrowser(ua);

    return {
      os,
      browser: browser.name,
      version: browser.version,
      userAgent: ua
    };
  }

  private detectOS(ua: string): string {
    if (ua.includes('Windows NT 10.0')) return 'Windows 10/11';
    if (ua.includes('Windows NT 6.3')) return 'Windows 8.1';
    if (ua.includes('Windows NT 6.2')) return 'Windows 8';
    if (ua.includes('Windows NT 6.1')) return 'Windows 7';

    if (ua.includes('Mac OS X')) return 'macOS';
    if (ua.includes('Android')) return 'Android';
    if (ua.includes('iPhone') || ua.includes('iPad')) return 'iOS / iPadOS';
    if (ua.includes('Linux')) return 'Linux';

    return 'Unknown OS';
  }

  private detectBrowser(ua: string): { name: string; version: string } {
    let match;

    if ((match = ua.match(/Edg\/([\d.]+)/))) {
      return { name: 'Edge', version: match[1] };
    }

    if ((match = ua.match(/Chrome\/([\d.]+)/))) {
      return { name: 'Chrome', version: match[1] };
    }

    if ((match = ua.match(/Firefox\/([\d.]+)/))) {
      return { name: 'Firefox', version: match[1] };
    }

    if ((match = ua.match(/Version\/([\d.]+).*Safari/))) {
      return { name: 'Safari', version: match[1] };
    }

    return { name: 'Unknown', version: '0' };
  }

  async copyDebugInfo() {
    this.toast.showToast("success", "Copied debug information");
    const info = this.getDebugInfo();
    const text = [
      `Browser: ${info.browser} ${info.version}`,
      `OS: ${info.os}`,
      `User-Agent: ${info.userAgent}`
    ].join('\n');

    await navigator.clipboard.writeText(text);
  }

  async clearData() {
    const confirmed = await this.overlay.confirm(
      'This will log you out, reset settings, and clear local/session storage. Do you want to proceed?',
      { confirmText: 'Clear Data', cancelText: 'Cancel' }
    );
    if (!confirmed) {
      return;
    }

    this.gateway.logout();
    this.settings.resetSettings();

    if (isPlatformBrowser(this.platformId)) {
      localStorage.clear();
      sessionStorage.clear();
    }

    this.toast.showToast("success", "Data cleared");
    this.overlay.hideOverlay();
  }

  getVersionInformation(type: string) {
    if (type === "number") {
      return this.version.getDisplayVersion();
    } else {
      return this.version.getUpdateSummary();
    }
  }

  navigateChangelog() {
    this.close();
    this.router.navigate(["/changelog"]);
  }

  @HostListener('document:keydown.escape')
  onEscHandler() {
    if (this.confirmState.open) {
      this.overlay.resolveConfirm(false);
      return;
    }

    if (this.overlayState.show) {
      this.close();
    }
  }

  @HostListener("document:keydown.enter", ["$event"])
  onEnterHandler(event: Event) {
    if (this.confirmState.open) {
      return;
    }

    const target = event.target as HTMLElement | null;
    const isInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT';
    if (!isInput) {
      return;
    }

    if (this.overlayState.show && this.overlayState.type === 'gateway' && this.activeTabGateway === 'login') {
      event.preventDefault();
      this.login();
    } else if (this.overlayState.show && this.overlayState.type === 'gateway' && this.activeTabGateway === 'register') {
      event.preventDefault();
      this.register();
    } else if (this.overlayState.show && this.overlayState.type === 'verify') {
      event.preventDefault();
      this.verify();
    } else if (this.overlayState.show && this.overlayState.type === 'reset') {
      event.preventDefault();
      if (this.resetStep === 'email') {
        this.sendResetCode();
      } else {
        this.confirmReset();
      }
    }
  }
}