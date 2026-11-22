import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { BehaviorSubject } from 'rxjs';
import { ToastService } from './toast-service';

export type BackgroundColor = "orchid-purple" | "midnight-blue" | "forest-green" | "olive-yellow" | "oxblood-red" | "void-black" | "cyber-purple" | "digital-blue" | "mint-green" | "sunrise-yellow" | "carmine-red" | "snow-white";
export type AccentColor = "magenta" | "lavender" | "cyan" | "gold" | "lime" | "white" | "wine" | "plum" | "emerald" | "indigo" | "navy" | "rust" | "black";

@Injectable({
  providedIn: 'root'
})
export class CustomizationService {
  backgroundColorsDark: BackgroundColor[] = ["orchid-purple", "midnight-blue", "forest-green", "olive-yellow", "oxblood-red", "void-black"];
  backgroundColorsLight: BackgroundColor[] = ["cyber-purple", "digital-blue", "mint-green", "sunrise-yellow", "carmine-red", "snow-white"];

  accentColorsLight: AccentColor[] = ["magenta", "lavender", "cyan", "gold", "lime", "white"];
  accentColorsDark: AccentColor[] = ["wine", "emerald", "indigo", "navy", "rust", "black"];

  randomBackgroundColor: BackgroundColor = "void-black";
  randomAccentColor: AccentColor = "white";

  currentBackgroundColorSubject = new BehaviorSubject<BackgroundColor>("void-black");
  currentAccentColorSubject = new BehaviorSubject<AccentColor>("white");

  currentBackgroundColor$ = this.currentBackgroundColorSubject.asObservable();
  currentAccentColor$ = this.currentAccentColorSubject.asObservable();

  constructor(
    private toast: ToastService,
    @Inject(PLATFORM_ID) private platformId: Object,
    @Inject(DOCUMENT) private document: Document
  ) { }

  randomTheme() {
    if (isPlatformBrowser(this.platformId)) {
      const isDarkBackground = Math.random() < 0.5;

      const backgroundList = isDarkBackground ? this.backgroundColorsDark : this.backgroundColorsLight;
      const accentList = isDarkBackground ? this.accentColorsLight : this.accentColorsDark;

      const newBackgroundColor = backgroundList[Math.floor(Math.random() * backgroundList.length)];
      const newAccentColor = accentList[Math.floor(Math.random() * accentList.length)];

      this.setBackgroundColor(newBackgroundColor, true);
      this.setAccentColor(newAccentColor, true);
    }
  }

  setBackgroundColor(backgroundColor: BackgroundColor, showToast = false) {
    let accentColor = this.getAccentColor();

    if (this.backgroundColorsDark.includes(backgroundColor) && this.accentColorsDark.includes(accentColor)) {
      accentColor = 'magenta';
      if (showToast === false) {
        this.toast.showToast("info", "Colors adjusted for readability");
      }
    } else if (this.backgroundColorsLight.includes(backgroundColor) && this.accentColorsLight.includes(accentColor)) {
      accentColor = 'wine';
      if (showToast === false) {
        this.toast.showToast("info", "Colors adjusted for readability");
      }
    }

    this.applyTheme(backgroundColor, accentColor);
  }

  setAccentColor(accentColor: AccentColor, showToast = false) {
    let backgroundColor = this.getBackgroundColor();

    if (this.accentColorsLight.includes(accentColor) && this.backgroundColorsLight.includes(backgroundColor)) {
      backgroundColor = 'orchid-purple';
      if (showToast === false) {
        this.toast.showToast("info", "Colors adjusted for readability");
      }
    } else if (this.accentColorsDark.includes(accentColor) && this.backgroundColorsDark.includes(backgroundColor)) {
      backgroundColor = 'cyber-purple';
      if (showToast === false) {
        this.toast.showToast("info", "Colors adjusted for readability");
      }
    }

    this.applyTheme(backgroundColor, accentColor);
  }

  getBackgroundColor(): BackgroundColor {
    return this.currentBackgroundColorSubject.value;
  }

  getAccentColor(): AccentColor {
    return this.currentAccentColorSubject.value;
  }

  private applyTheme(backgroundColor: BackgroundColor, accentColor: AccentColor) {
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

      body.classList.add(backgroundColor, accentColor);
    }
  }
}