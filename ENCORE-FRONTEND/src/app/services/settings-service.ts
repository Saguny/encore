import { Service, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ToastService } from './toast-service';
import { BehaviorSubject } from 'rxjs';

export type CustomizationType = "themes" | "custom";
export type DecimalSeparator = "comma" | "point";
export type CurrencyCode = "EUR" | "USD" | "GBP" | "CHF" | "SEK" | "NOK" | "PLN" | "CAD" | "AUD" | "BRL" | "JPY" | "CNY" | "KRW" | "SGD" | "INR";

@Service()
export class SettingsService {
    private toast = inject(ToastService);
    private platformId = inject(PLATFORM_ID);

    customizationType: CustomizationType[] = ["themes", "custom"];
    decimalSeparator: DecimalSeparator[] = ["comma", "point"];
    currencyCode: CurrencyCode[] = ["EUR", "USD", "GBP", "CHF", "SEK", "NOK", "PLN", "CAD", "AUD", "BRL", "JPY", "CNY", "KRW", "SGD", "INR"];

    currentCustomizationTypeSubject = new BehaviorSubject<CustomizationType>("themes");
    currentDecimalSeparatorSubject = new BehaviorSubject<DecimalSeparator>("comma");
    currentCurrencyCodeSubject = new BehaviorSubject<CurrencyCode>("EUR");

    currentCustomizationType$ = this.currentCustomizationTypeSubject.asObservable();
    currentDecimalSeparator$ = this.currentDecimalSeparatorSubject.asObservable();
    currentCurrencyCode$ = this.currentCurrencyCodeSubject.asObservable();

    loadSettings() {
        if (isPlatformBrowser(this.platformId)) {
            const savedCustomizationType = localStorage.getItem("customization-type");
            const savedDecimalSeparator = localStorage.getItem("decimal-separator");
            const savedCurrencyCode = localStorage.getItem("currency-code");

            if (savedCustomizationType) {
                this.setCustomizationType(this.sanitizeCustomizationType(savedCustomizationType), false);
            }
            if (savedDecimalSeparator) {
                this.setDecimalSeparator(this.sanitizeDecimalSeparator(savedDecimalSeparator), false);
            }
            if (savedCurrencyCode) {
                this.setCurrencyCode(this.sanitizeCurrencyCode(savedCurrencyCode), false);
            }
        }
    }

    resetSettings() {
        this.setCustomizationType("themes", false);
        this.setDecimalSeparator("comma", false);
        this.setCurrencyCode("EUR", false);
    }

    setCustomizationType(customizationType: CustomizationType, showToast = true) {
        this.currentCustomizationTypeSubject.next(customizationType);

        if (isPlatformBrowser(this.platformId)) {
            localStorage.setItem("customization-type", customizationType);
        }

        if (showToast) {
            this.toast.showToast("success", `Changed Customization Menu to '${customizationType}'`);
        }
    }

    getCustomizationType(): CustomizationType {
        return this.currentCustomizationTypeSubject.value;
    }

    sanitizeCustomizationType(raw: any | null): CustomizationType {
        if (raw && this.customizationType.includes(raw)) {
            return raw;
        } else {
            return "themes";
        }
    }

    setDecimalSeparator(decimalSeparator: DecimalSeparator, showToast = true) {
        this.currentDecimalSeparatorSubject.next(decimalSeparator);

        if (isPlatformBrowser(this.platformId)) {
            localStorage.setItem("decimal-separator", decimalSeparator);
        }

        if (showToast) {
            this.toast.showToast("success", `Changed Decimal Separator to '${decimalSeparator}'`);
        }
    }

    getDecimalSeparator(): DecimalSeparator {
        return this.currentDecimalSeparatorSubject.value;
    }

    sanitizeDecimalSeparator(raw: any | null): DecimalSeparator {
        if (raw && this.decimalSeparator.includes(raw)) {
            return raw;
        } else {
            return "comma";
        }
    }

    setCurrencyCode(currencyCode: CurrencyCode, showToast = true) {
        this.currentCurrencyCodeSubject.next(currencyCode);

        if (isPlatformBrowser(this.platformId)) {
            localStorage.setItem("currency-code", currencyCode);
        }

        if (showToast) {
            this.toast.showToast("success", `Changed Currency to '${currencyCode}'`);
        }
    }

    getCurrencyCode(): CurrencyCode {
        return this.currentCurrencyCodeSubject.value;
    }

    sanitizeCurrencyCode(raw: any | null): CurrencyCode {
        if (raw && this.currencyCode.includes(raw)) {
            return raw;
        } else {
            return "EUR";
        }
    }
}