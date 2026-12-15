import { Service, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ToastService } from './toast-service';
import { BehaviorSubject } from 'rxjs';

export type CustomizationType = "themes" | "custom";
export type UpdateNotifications = "show" | "hide";
export type DecimalSeparator = "comma" | "point";
export type CurrencyCode = "EUR" | "USD" | "GBP" | "CHF" | "SEK" | "NOK" | "PLN" | "CAD" | "AUD" | "BRL" | "JPY" | "CNY" | "KRW" | "SGD" | "INR";
export type TimeFormat = "24h" | "12h";

export type UserSettingsPatch = {
  currency?: CurrencyCode;
  decimal_separator?: DecimalSeparator;
  time_format?: TimeFormat;
};

@Service()
export class SettingsService {
  private toast = inject(ToastService);
  private platformId = inject(PLATFORM_ID);
  private onSettingsChange?: (patch: UserSettingsPatch) => void;

  customizationType: CustomizationType[] = ["themes", "custom"];
  updateNotifications: UpdateNotifications[] = ['show', 'hide'];
  decimalSeparator: DecimalSeparator[] = ["comma", "point"];
  currencyCode: CurrencyCode[] = ["EUR", "USD", "GBP", "CHF", "SEK", "NOK", "PLN", "CAD", "AUD", "BRL", "JPY", "CNY", "KRW", "SGD", "INR"];
  timeFormat: TimeFormat[] = ["24h", "12h"];

  currentCustomizationTypeSubject = new BehaviorSubject<CustomizationType>("themes");
  currentUpdateNotificationsSubject = new BehaviorSubject<UpdateNotifications>("show");
  currentDecimalSeparatorSubject = new BehaviorSubject<DecimalSeparator>("comma");
  currentCurrencyCodeSubject = new BehaviorSubject<CurrencyCode>("EUR");
  currentTimeFormatSubject = new BehaviorSubject<TimeFormat>("24h");

  currentCustomizationType$ = this.currentCustomizationTypeSubject.asObservable();
  currentUpdateNotifications$ =this.currentUpdateNotificationsSubject.asObservable();
  currentDecimalSeparator$ = this.currentDecimalSeparatorSubject.asObservable();
  currentCurrencyCode$ = this.currentCurrencyCodeSubject.asObservable();
  currentTimeFormat$ = this.currentTimeFormatSubject.asObservable();

  registerBackendSync(cb: (patch: UserSettingsPatch) => void) {
    this.onSettingsChange = cb;
  }

  loadSettings() {
    if (isPlatformBrowser(this.platformId)) {
      const savedCustomizationType = localStorage.getItem("customization-type");
      const savedUpdateNotifications = localStorage.getItem("update-notifications");
      const savedDecimalSeparator = localStorage.getItem("decimal-separator");
      const savedCurrencyCode = localStorage.getItem("currency-code");
      const savedTimeFormat = localStorage.getItem("time-format");

      if (savedCustomizationType) {
        this.setCustomizationType(this.sanitizeCustomizationType(savedCustomizationType), false);
      }
      if (savedUpdateNotifications) {
        this.setUpdateNotifications(this.sanitizeUpdateNotifications(savedUpdateNotifications), false);
      }
      if (savedDecimalSeparator) {
        this.setDecimalSeparator(this.sanitizeDecimalSeparator(savedDecimalSeparator), false, false);
      }
      if (savedCurrencyCode) {
        this.setCurrencyCode(this.sanitizeCurrencyCode(savedCurrencyCode), false, false);
      }
      if (savedTimeFormat) {
        this.setTimeFormat(this.sanitizeTimeFormat(savedTimeFormat), false, false);
      }
    }
  }

  applyBackendSettings(profile: any, persistLocal = false) {
    if (!profile) return;

    if (profile.decimal_separator) {
      const val = this.sanitizeDecimalSeparator(profile.decimal_separator);
      this.currentDecimalSeparatorSubject.next(val);
      if (persistLocal && isPlatformBrowser(this.platformId)) {
        localStorage.setItem("decimal-separator", val);
      }
    }

    if (profile.currency) {
      const val = this.sanitizeCurrencyCode(profile.currency);
      this.currentCurrencyCodeSubject.next(val);
      if (persistLocal && isPlatformBrowser(this.platformId)) {
        localStorage.setItem("currency-code", val);
      }
    }

    if (profile.time_format) {
      const val = this.sanitizeTimeFormat(profile.time_format);
      this.currentTimeFormatSubject.next(val);
      if (persistLocal && isPlatformBrowser(this.platformId)) {
        localStorage.setItem("time-format", val);
      }
    }
  }

  clearLocalSettings() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem("customization-type");
      localStorage.removeItem("update-notifications");
      localStorage.removeItem("decimal-separator");
      localStorage.removeItem("currency-code");
      localStorage.removeItem("time-format");
    }
    this.resetSettings(false);
  }

  resetSettings(syncToBackend = false) {
    this.setCustomizationType("themes", false);
    this.setUpdateNotifications("show", false);
    this.setDecimalSeparator("comma", false, syncToBackend);
    this.setCurrencyCode("EUR", false, syncToBackend);
    this.setTimeFormat("24h", false, syncToBackend);
  }

  private emitPatch(patch: UserSettingsPatch, saveToBackend: boolean) {
    if (saveToBackend && this.onSettingsChange) {
      this.onSettingsChange(patch);
    }
  }

  setCustomizationType(customizationType: CustomizationType, showToast = true) {
    this.currentCustomizationTypeSubject.next(customizationType);

    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem("customization-type", customizationType);
    }

    if (showToast) {
      this.toast.showToast("success", `Set Customization Menu to '${customizationType}'`);
    }
  }

  getCustomizationType(): CustomizationType {
    return this.currentCustomizationTypeSubject.value;
  }

  sanitizeCustomizationType(raw: any | null): CustomizationType {
    if (raw && this.customizationType.includes(raw)) {
      return raw;
    }
    return "themes";
  }

  setUpdateNotifications(updateNotifications: UpdateNotifications, showToast = true) {
    this.currentUpdateNotificationsSubject.next(updateNotifications);

    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem("update-notifications", updateNotifications);
    }

    if (showToast) {
      this.toast.showToast("success", `Set Update Notifications to '${updateNotifications}'`);
    }
  }

  getUpdateNotifications(): UpdateNotifications {
    return this.currentUpdateNotificationsSubject.value;
  }

  sanitizeUpdateNotifications(raw: any | null): UpdateNotifications {
    if (raw && this.updateNotifications.includes(raw)) {
      return raw;
    }
    return "show";
  }

  setDecimalSeparator(decimalSeparator: DecimalSeparator, showToast = true, saveToBackend = false) {
    this.currentDecimalSeparatorSubject.next(decimalSeparator);

    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem("decimal-separator", decimalSeparator);
    }

    if (showToast) {
      this.toast.showToast("success", `Set Decimal Separator to '${decimalSeparator}'`);
    }

    this.emitPatch({ decimal_separator: decimalSeparator }, saveToBackend);
  }

  getDecimalSeparator(): DecimalSeparator {
    return this.currentDecimalSeparatorSubject.value;
  }

  sanitizeDecimalSeparator(raw: any | null): DecimalSeparator {
    if (raw && this.decimalSeparator.includes(raw)) {
      return raw;
    }
    return "comma";
  }

  setTimeFormat(timeFormat: TimeFormat, showToast = true, saveToBackend = false) {
    this.currentTimeFormatSubject.next(timeFormat);

    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem("time-format", timeFormat);
    }

    if (showToast) {
      this.toast.showToast("success", `Set Time Format to '${timeFormat}'`);
    }

    this.emitPatch({ time_format: timeFormat }, saveToBackend);
  }

  getTimeFormat(): TimeFormat {
    return this.currentTimeFormatSubject.value;
  }

  sanitizeTimeFormat(raw: any | null): TimeFormat {
    if (raw && this.timeFormat.includes(raw)) {
      return raw;
    }
    return "24h";
  }

  setCurrencyCode(currencyCode: CurrencyCode, showToast = true, saveToBackend = false) {
    this.currentCurrencyCodeSubject.next(currencyCode);

    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem("currency-code", currencyCode);
    }

    if (showToast) {
      this.toast.showToast("success", `Set Currency to '${currencyCode}'`);
    }

    this.emitPatch({ currency: currencyCode }, saveToBackend);
  }

  getCurrencyCode(): CurrencyCode {
    return this.currentCurrencyCodeSubject.value;
  }

  sanitizeCurrencyCode(raw: any | null): CurrencyCode {
    if (raw && this.currencyCode.includes(raw)) {
      return raw;
    }
    return "EUR";
  }
}