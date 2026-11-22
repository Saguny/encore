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
      const isDarkBg = Math.random() < 0.5;

      const bgList = isDarkBg ? this.backgroundColorsDark : this.backgroundColorsLight;
      const accentList = isDarkBg ? this.accentColorsLight : this.accentColorsDark;

      const newBg = bgList[Math.floor(Math.random() * bgList.length)];
      const newAccent = accentList[Math.floor(Math.random() * accentList.length)];

      this.applyTheme(newBg, newAccent);
    }
  }

  setBackgroundColor(backgroundColor: BackgroundColor) {
    let accentColor = this.getAccentColor();

    if (this.backgroundColorsDark.includes(backgroundColor) && this.accentColorsDark.includes(accentColor)) {
      accentColor = 'magenta';
      this.toast.showToast("info", "Colors adjusted for readability");
    } else if (this.backgroundColorsLight.includes(backgroundColor) && this.accentColorsLight.includes(accentColor)) {
      accentColor = 'wine';
      this.toast.showToast("info", "Colors adjusted for readability");
    }

    this.applyTheme(backgroundColor, accentColor);
  }

  setAccentColor(accentColor: AccentColor) {
    let backgroundColor = this.getBackgroundColor();

    if (this.accentColorsLight.includes(accentColor) && this.backgroundColorsLight.includes(backgroundColor)) {
      backgroundColor = 'orchid-purple';
      this.toast.showToast("info", "Colors adjusted for readability");
    } else if (this.accentColorsDark.includes(accentColor) && this.backgroundColorsDark.includes(backgroundColor)) {
      backgroundColor = 'cyber-purple';
      this.toast.showToast("info", "Colors adjusted for readability");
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