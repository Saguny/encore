import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { BehaviorSubject } from 'rxjs';

export type BackgroundColor = "orchid-purple" | "midnight-blue" | "forest-green" | "olive-yellow" | "oxblood-red" | "void-black" | "cyber-purple" | "digital-blue" | "mint-green" | "sunrise-yellow" | "carmine-red" | "snow-white";
export type AccentColor = "magenta" | "lavender" | "cyan" | "gold" | "lime" | "white" | "wine" | "plum" | "emerald" | "indigo" | "navy" | "rust" | "black";

@Injectable({
  providedIn: 'root'
})
export class CustomizationService {
  backgroundColors: BackgroundColor[] = ["orchid-purple", "midnight-blue", "forest-green", "olive-yellow", "oxblood-red", "void-black", "cyber-purple", "digital-blue", "mint-green", "sunrise-yellow", "carmine-red", "snow-white"];
  accentColors: AccentColor[] = ["magenta", "lavender", "cyan", "gold", "lime", "white", "wine", "plum", "emerald", "indigo", "navy", "rust", "black"];

  currentBackgroundColorSubject = new BehaviorSubject<BackgroundColor>("void-black");
  currentAccentColorSubject = new BehaviorSubject<AccentColor>("white");

  currentBackgroundColor$ = this.currentBackgroundColorSubject.asObservable();
  currentAccentColor$ = this.currentAccentColorSubject.asObservable();

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    @Inject(DOCUMENT) private document: Document
  ) { }

  initRandomTheme() {
    if (isPlatformBrowser(this.platformId)) {
      const randomBg = this.backgroundColors[Math.floor(Math.random() * this.backgroundColors.length)];
      const randomAccent = this.accentColors[Math.floor(Math.random() * this.accentColors.length)];

      this.setBackgroundColor(randomBg);
      this.setAccentColor(randomAccent);
    }
  }

  setBackgroundColor(backgroundColor: BackgroundColor) {
    this.currentBackgroundColorSubject.next(backgroundColor);

    if (isPlatformBrowser(this.platformId)) {
      const body = this.document.body;
      body.classList.remove(...this.backgroundColors);
      body.classList.add(backgroundColor);
    }
  }

  getBackgroundColor() {
    return this.currentBackgroundColorSubject.value;
  }

  setAccentColor(accentColor: AccentColor) {
    this.currentAccentColorSubject.next(accentColor);

    if (isPlatformBrowser(this.platformId)) {
      const body = this.document.body;
      body.classList.remove(...this.accentColors);
      body.classList.add(accentColor);
    }
  }

  getAccentColor() {
    return this.currentAccentColorSubject.value;
  }
}