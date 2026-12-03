import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { BehaviorSubject } from 'rxjs';
import { ToastService } from './toast-service';

export type BackgroundColor = "midnight-blue" | "orchid-purple" | "forest-green" | "velvet-plum" | "oxblood-red" | "void-black" | "digital-blue" | "cyber-purple" | "mint-green" | "sunrise-yellow" | "carmine-red" | "snow-white";
export type AccentColor = "magenta" | "lavender" | "cyan" | "gold" | "lime" | "white" | "wine" | "plum" | "emerald" | "indigo" | "navy" | "rust" | "black";

@Injectable({
  providedIn: 'root'
})
export class CustomizationService {
  private toast = inject(ToastService);
  private platformId = inject(PLATFORM_ID);
  private document = inject(DOCUMENT);
  private onThemeChange?: (patch: { background_color?: BackgroundColor; accent_color?: AccentColor }) => void;

  backgroundColorsDark: BackgroundColor[] = ["midnight-blue", "orchid-purple", "forest-green", "velvet-plum", "oxblood-red", "void-black"];
  backgroundColorsLight: BackgroundColor[] = ["digital-blue", "cyber-purple", "mint-green", "sunrise-yellow", "carmine-red", "snow-white"];

  accentColorsLight: AccentColor[] = ["magenta", "lavender", "cyan", "gold", "lime", "white"];
  accentColorsDark: AccentColor[] = ["wine", "emerald", "indigo", "navy", "rust", "black"];

  randomBackgroundColor: BackgroundColor = "void-black";
  randomAccentColor: AccentColor = "white";

  currentBackgroundColorSubject = new BehaviorSubject<BackgroundColor>("void-black");
  currentAccentColorSubject = new BehaviorSubject<AccentColor>("white");

  currentBackgroundColor$ = this.currentBackgroundColorSubject.asObservable();
  currentAccentColor$ = this.currentAccentColorSubject.asObservable();

  registerBackendSync(cb: (patch: { background_color?: BackgroundColor; accent_color?: AccentColor }) => void) {
    this.onThemeChange = cb;
  }

  loadTheme() {
    if (isPlatformBrowser(this.platformId)) {
      const savedBackgroundColor = localStorage.getItem("backgroundColor");
      const savedAccentColor = localStorage.getItem("accentColor");

      if (!savedBackgroundColor || !savedAccentColor) {
        this.randomTheme();
      } else {
        this.setBackgroundColor(this.sanitizeBackgroundColor(savedBackgroundColor), true);
        this.setAccentColor(this.sanitizeAccentColor(savedAccentColor), true);
      }
    }
  }

  randomTheme() {
    if (isPlatformBrowser(this.platformId)) {
      const isDarkBackground = Math.random() < 0.5;

      const backgroundList = isDarkBackground ? this.backgroundColorsDark : this.backgroundColorsLight;
      const accentList = isDarkBackground ? this.accentColorsLight : this.accentColorsDark;

      const newBackgroundColor = backgroundList[Math.floor(Math.random() * backgroundList.length)];
      const newAccentColor = accentList[Math.floor(Math.random() * accentList.length)];

      this.applyTheme(newBackgroundColor, newAccentColor, false);
    }
  }

  setBackgroundColor(backgroundColor: BackgroundColor, random = false, saveToBackend = false) {
    let accentColor = this.getAccentColor();

    if (this.backgroundColorsDark.includes(backgroundColor) && this.accentColorsDark.includes(accentColor)) {
      accentColor = 'magenta';
      if (!random) {
        this.toast.showToast("info", "Colors adjusted for readability");
      }
    } else if (this.backgroundColorsLight.includes(backgroundColor) && this.accentColorsLight.includes(accentColor)) {
      accentColor = 'rust';
      if (!random) {
        this.toast.showToast("info", "Colors adjusted for readability");
      }
    }

    this.applyTheme(backgroundColor, accentColor, !random);

    if (saveToBackend && this.onThemeChange) {
      this.onThemeChange({ background_color: backgroundColor, accent_color: accentColor });
    }
  }

  getBackgroundColor(): BackgroundColor {
    return this.currentBackgroundColorSubject.value;
  }

  sanitizeBackgroundColor(raw: any | null): BackgroundColor {
    if (raw && (this.backgroundColorsDark.includes(raw) || this.backgroundColorsLight.includes(raw))) {
      return raw;
    }
    return "midnight-blue";
  }

  setAccentColor(accentColor: AccentColor, random = false, saveToBackend = false) {
    let backgroundColor = this.getBackgroundColor();

    if (this.accentColorsLight.includes(accentColor) && this.backgroundColorsLight.includes(backgroundColor)) {
      backgroundColor = 'midnight-blue';
      if (!random) {
        this.toast.showToast("info", "Colors adjusted for readability");
      }
    } else if (this.accentColorsDark.includes(accentColor) && this.backgroundColorsDark.includes(backgroundColor)) {
      backgroundColor = 'digital-blue';
      if (!random) {
        this.toast.showToast("info", "Colors adjusted for readability");
      }
    }

    this.applyTheme(backgroundColor, accentColor, !random);

    if (saveToBackend && this.onThemeChange) {
      this.onThemeChange({ background_color: backgroundColor, accent_color: accentColor });
    }
  }

  getAccentColor(): AccentColor {
    return this.currentAccentColorSubject.value;
  }

  sanitizeAccentColor(raw: any | null): AccentColor {
    if (raw && (this.accentColorsDark.includes(raw) || this.accentColorsLight.includes(raw))) {
      return raw;
    }
    return "magenta";
  }

  private applyTheme(backgroundColor: BackgroundColor, accentColor: AccentColor, save = true) {
    this.currentBackgroundColorSubject.next(backgroundColor);
    this.currentAccentColorSubject.next(accentColor);

    if (isPlatformBrowser(this.platformId)) {
      const body = this.document.body;

      body.classList.remove(
        ...this.backgroundColorsDark,
        ...this.backgroundColorsLight,
        ...this.accentColorsLight,
        ...this.accentColorsDark
      );

      if (save) {
        localStorage.setItem("backgroundColor", backgroundColor);
        localStorage.setItem("accentColor", accentColor);
      }

      body.classList.add(backgroundColor, accentColor);
    }
  }

  applyCuratedTheme(name: string, mode: string) {
    if (mode === "dark") {
      switch (name) {
        case "royal":
          this.applyTheme("midnight-blue", "gold");
          break;
        case "dragonfruit":
          this.applyTheme("forest-green", "magenta");
          break;
        case "phoenix":
          this.applyTheme("oxblood-red", "gold");
          break;
        case "arcade":
          this.applyTheme("midnight-blue", "magenta");
          break;
        case "orchid":
          this.applyTheme("velvet-plum", "cyan");
          break;
        case "volt":
          this.applyTheme("midnight-blue", "lime");
          break;
        case "vapor":
          this.applyTheme("orchid-purple", "cyan");
          break;
        case "cobalt":
          this.applyTheme("forest-green", "lavender");
          break;
        case "onyx":
          this.applyTheme("void-black", "white");
          break;
      }
    } else {
      switch (name) {
        case "copper":
          this.applyTheme("mint-green", "rust");
          break;
        case "warpstar":
          this.applyTheme("digital-blue", "black");
          break;
        case "citrus":
          this.applyTheme("sunrise-yellow", "emerald");
          break;
        case "pixie":
          this.applyTheme("cyber-purple", "emerald");
          break;
        case "lanyard":
          this.applyTheme("carmine-red", "navy");
          break;
        case "sunburst":
          this.applyTheme("sunrise-yellow", "rust");
          break;
        case "berry":
          this.applyTheme("carmine-red", "indigo");
          break;
        case "lagoon":
          this.applyTheme("mint-green", "navy");
          break;
        case "quartz":
          this.applyTheme("snow-white", "black");
          break;
      }
    }
  }
}