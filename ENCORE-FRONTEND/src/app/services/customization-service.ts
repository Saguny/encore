import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { BehaviorSubject } from 'rxjs';

export type BackgroundColor = "midnight-blue" | "forest-green" | "oxblood-red" | "pure-black";
export type AccentColor = "magenta" | "lavender" | "cyan" | "gold" | "lime" | "white";
export type Sound = "sound-on" | "sound-off";

@Injectable({
  providedIn: 'root'
})
export class CustomizationService {
  backgroundColors: BackgroundColor[] = ["midnight-blue", "forest-green", "oxblood-red", "pure-black"];
  accentColors: AccentColor[] = ["magenta", "lavender", "cyan", "gold", "lime", "white"];
  sounds: Sound[] = ["sound-on", "sound-off"];

  currentBackgroundColorSubject = new BehaviorSubject<BackgroundColor>("pure-black");
  currentAccentColorSubject = new BehaviorSubject<AccentColor>("white");
  currentSoundSubject = new BehaviorSubject<Sound>("sound-off");

  currentBackgroundColor$ = this.currentBackgroundColorSubject.asObservable();
  currentAccentColor$ = this.currentAccentColorSubject.asObservable();
  currentSound$ = this.currentSoundSubject.asObservable();

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    @Inject(DOCUMENT) private document: Document
  ) {}

  initRandomTheme() {
    if (isPlatformBrowser(this.platformId)) {
      const randomBg = this.backgroundColors[Math.floor(Math.random() * this.backgroundColors.length)];
      const randomAccent = this.accentColors[Math.floor(Math.random() * this.accentColors.length)];
      
      this.setBackgroundColor(randomBg);
      this.setAccentColor(randomAccent);
      this.setSound("sound-off");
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

  setSound(sound: Sound) {
    this.currentSoundSubject.next(sound);

    if (isPlatformBrowser(this.platformId)) {
      const body = this.document.body;
      body.classList.remove(...this.sounds);
      body.classList.add(sound);
    }
  }

  getSound() {
    return this.currentSoundSubject.value;
  }
}