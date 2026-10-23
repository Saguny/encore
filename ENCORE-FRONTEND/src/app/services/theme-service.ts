import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type BackgroundColor = "dark-blue" | "dark-green";
export type AccentColor = "magenta" | "lavender" | "cyan" | "gold";


@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  backgroundColorKey = "backgroundColor";
  accentColorKey = "accentColor";

  backgroundColors: BackgroundColor[] = ["dark-blue", "dark-green"];
  accentColors: AccentColor[] = ["magenta", "lavender", "cyan", "gold"];

  randomBackgroundColor = this.backgroundColors[Math.floor(Math.random() * this.backgroundColors.length) + 1];
  randomAccentColor = this.accentColors[Math.floor(Math.random() * this.accentColors.length) + 1];

  currentBackgroundColorSubject = new BehaviorSubject<BackgroundColor>(this.randomBackgroundColor);
  currentAccentColorSubject = new BehaviorSubject<AccentColor>(this.randomAccentColor);

  currentBackgroundColor$ = this.currentBackgroundColorSubject.asObservable();
  currentAccentColor$ = this.currentAccentColorSubject.asObservable();

  constructor() {
    const savedBackgroundColorRaw = localStorage.getItem(this.backgroundColorKey);
    const backgroundColor = this.sanitizeBackgroundColor(savedBackgroundColorRaw);
    this.setBackgroundColor(backgroundColor, false);

    const savedAccentColorRaw = localStorage.getItem(this.accentColorKey);
    const accentColor = this.sanitizeAccentColor(savedAccentColorRaw);
    this.setAccentColor(accentColor, false);
  }

  private sanitizeBackgroundColor(raw: string | null): BackgroundColor {
    if (raw === "dark-blue" || raw === "dark-green") return raw;
    if (raw) localStorage.setItem(this.backgroundColorKey, this.randomBackgroundColor);
    return this.randomBackgroundColor;
  }

  private sanitizeAccentColor(raw: string | null): AccentColor {
    if (raw === "magenta" || raw === "lavender" || raw === "cyan" || raw === "gold") return raw;
    if (raw) localStorage.setItem(this.accentColorKey, this.randomAccentColor);
    return this.randomAccentColor;
  }

  setBackgroundColor(backgroundColor: BackgroundColor, save = true) {
    document.body.classList.remove("dark-blue", "dark-green");
    document.body.classList.add(backgroundColor);

    this.currentBackgroundColorSubject.next(backgroundColor);

    if (save) {
      localStorage.setItem(this.backgroundColorKey, backgroundColor);
    }
  }

  getBackgroundColor(): BackgroundColor {
    return this.currentBackgroundColorSubject.value;
  }

  setAccentColor(accentColor: AccentColor, save = true) {
    document.body.classList.remove("magenta", "lavender", "cyan", "gold");
    document.body.classList.add(accentColor);

    this.currentAccentColorSubject.next(accentColor);

    if (save) {
      localStorage.setItem(this.accentColorKey, accentColor);
    }
  }

  getAccentColor(): AccentColor {
    return this.currentAccentColorSubject.value;
  }
}