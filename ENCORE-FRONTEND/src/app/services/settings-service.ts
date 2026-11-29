import { Service, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ToastService } from './toast-service';
import { BehaviorSubject } from 'rxjs';

export type Customization = "themes" | "custom";

@Service()
export class SettingsService {
    private toast = inject(ToastService);
    private platformId = inject(PLATFORM_ID);

    customization: Customization[] = ["themes", "custom"];

    currentCustomizationSubject = new BehaviorSubject<Customization>("themes");

    currentCustomization$ = this.currentCustomizationSubject.asObservable();

    loadSettings() {
        if (isPlatformBrowser(this.platformId)) {
            const savedCustomization = localStorage.getItem("customization");

            if (savedCustomization) {
                this.setCustomization(this.sanitizeCustomization(savedCustomization));
            }
        }
    }

    setCustomization(customization: Customization) {
        this.currentCustomizationSubject.next(customization);

        if (isPlatformBrowser(this.platformId)) {
            localStorage.setItem("customization", customization);
        }

        this.toast.showToast("success", "Changed Customization Menu");
    }

    getCustomization(): Customization {
        return this.currentCustomizationSubject.value;
    }

    sanitizeCustomization(raw: any | null): Customization {
        if (raw && this.customization.includes(raw)) {
            return raw;
        } else {
            return "themes";
        }
    }
}
