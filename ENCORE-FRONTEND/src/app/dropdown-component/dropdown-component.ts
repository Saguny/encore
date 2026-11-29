import { Component, ElementRef, HostListener, Input, Output, EventEmitter, OnChanges, SimpleChanges, inject } from '@angular/core';

export interface DropdownOption {
  title: string;
  description?: string;
  imageUrl?: string;
}

const DEFAULT_EMAIL_PROVIDERS: DropdownOption[] = [
  { title: 'gmail.com', description: 'Google Gmail' },
  { title: 'outlook.com', description: 'Microsoft Outlook' },
  { title: 'hotmail.com', description: 'Microsoft Hotmail' },
  { title: 'live.com', description: 'Microsoft Live Mail' },
  { title: 'msn.com', description: 'Microsoft MSN Mail' },
  { title: 'icloud.com', description: 'Apple iCloud Mail' },
  { title: 'me.com', description: 'Apple MobileMe / iCloud' },
  { title: 'mac.com', description: 'Apple .Mac / iCloud' },
  { title: 'yahoo.com', description: 'Yahoo Mail' },
  { title: 'ymail.com', description: 'Yahoo Mail Alias' },
  { title: 'rocketmail.com', description: 'Yahoo Rocketmail' },
  { title: 'yahoo.co.uk', description: 'Yahoo Mail UK' },
  { title: 'yahoo.de', description: 'Yahoo Mail Germany' },
  { title: 'yahoo.fr', description: 'Yahoo Mail France' },
  { title: 'yahoo.co.jp', description: 'Yahoo! JAPAN Mail' },
  { title: 'yahoo.ca', description: 'Yahoo Mail Canada' },
  { title: 'yahoo.com.au', description: 'Yahoo Mail Australia' },
  { title: 'yahoo.com.br', description: 'Yahoo Mail Brazil' },
  { title: 'yahoo.co.in', description: 'Yahoo Mail India' },
  { title: 'aol.com', description: 'AOL Mail' },
  { title: 'googlemail.com', description: 'Google Mail' },
  { title: 'proton.me', description: 'Proton Mail' },
  { title: 'protonmail.com', description: 'Proton Mail Legacy' },
  { title: 'pm.me', description: 'Proton Mail Short Domain' },
  { title: 'tuta.com', description: 'Tuta Encrypted Mail' },
  { title: 'tutanota.com', description: 'Tuta Legacy Domain' },
  { title: 'zoho.com', description: 'Zoho Mail' },
  { title: 'zohomail.com', description: 'Zoho Mail' },
  { title: 'fastmail.com', description: 'Fastmail' },
  { title: 'mail.com', description: 'Mail.com' },
  { title: 'gmx.de', description: 'GMX Mail Germany' },
  { title: 'gmx.net', description: 'GMX Mail' },
  { title: 'gmx.at', description: 'GMX Mail Austria' },
  { title: 'gmx.ch', description: 'GMX Mail Switzerland' },
  { title: 'gmx.com', description: 'GMX Mail Global' },
  { title: 'web.de', description: 'WEB.DE Mail' },
  { title: 't-online.de', description: 'Telekom T-Online Mail' },
  { title: 'freenet.de', description: 'Freenet Mail' },
  { title: 'posteo.de', description: 'Posteo' },
  { title: 'orange.fr', description: 'Orange Mail France' },
  { title: 'wanadoo.fr', description: 'Wanadoo / Orange France' },
  { title: 'free.fr', description: 'Free Mail France' },
  { title: 'laposte.net', description: 'La Poste Mail' },
  { title: 'libero.it', description: 'Libero Mail Italy' },
  { title: 'virgilio.it', description: 'Virgilio Mail Italy' },
  { title: 'seznam.cz', description: 'Seznam Mail Czechia' },
  { title: 'wp.pl', description: 'Wirtualna Polska Mail' },
  { title: 'onet.pl', description: 'Onet Poczta Poland' },
  { title: 'qq.com', description: 'Tencent QQ Mail' },
  { title: 'foxmail.com', description: 'Tencent Foxmail' },
  { title: '163.com', description: 'NetEase 163 Mail' },
  { title: '126.com', description: 'NetEase 126 Mail' },
  { title: 'sina.com', description: 'Sina Mail' },
  { title: 'naver.com', description: 'Naver Mail' },
  { title: 'daum.net', description: 'Kakao Daum Mail' },
  { title: 'yandex.com', description: 'Yandex Mail' },
  { title: 'yandex.ru', description: 'Yandex Mail Russia' },
  { title: 'mail.ru', description: 'VK Mail.ru' },
  { title: 'rediffmail.com', description: 'Rediffmail India' },
  { title: 'uol.com.br', description: 'UOL Mail Brazil' },
  { title: 'bol.com.br', description: 'BOL Mail Brazil' },
  { title: 'off-by-one.digital', description: 'You found an easter egg!' }
];

@Component({
  selector: 'app-dropdown-component',
  templateUrl: './dropdown-component.html',
  styleUrl: './dropdown-component.css',
})
export class DropdownComponent implements OnChanges {
  private hostRef = inject(ElementRef<HTMLElement>);

  @Input() inputType: 'text' | 'email' | 'search' = 'text';
  @Input() mode: 'default' | 'email-domain' = 'default';
  @Input() text = '';
  @Input() items: DropdownOption[] = [];

  @Output() textChange = new EventEmitter<string>();
  @Output() optionSelected = new EventEmitter<DropdownOption>();

  isOpen = false;
  activeIndex = -1;
  visibleItems: DropdownOption[] = [];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['items'] || changes['text'] || changes['mode']) {
      this.recomputeVisibleItems();
      this.activeIndex = -1;
      this.isOpen =
        this.visibleItems.length > 0 &&
        this.hostRef.nativeElement.contains(document.activeElement);
    }
  }

  onInput(event: Event): void {
    const next = (event.target as HTMLInputElement).value;
    this.text = next;
    this.textChange.emit(next);
    this.recomputeVisibleItems();
    this.activeIndex = -1;
    this.isOpen = this.visibleItems.length > 0;
  }

  onFocus(): void {
    this.recomputeVisibleItems();
    if (this.visibleItems.length > 0) {
      this.isOpen = true;
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    if (!this.isOpen || this.visibleItems.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeIndex = (this.activeIndex + 1) % this.visibleItems.length;
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeIndex =
        this.activeIndex <= 0 ? this.visibleItems.length - 1 : this.activeIndex - 1;
    } else if (event.key === 'Enter' && this.activeIndex >= 0) {
      event.preventDefault();
      this.selectOption(this.visibleItems[this.activeIndex]);
    } else if (event.key === 'Escape') {
      this.isOpen = false;
      this.activeIndex = -1;
    }
  }

  selectOption(option: DropdownOption): void {
    let nextText = option.title;

    if (this.mode === 'email-domain') {
      const atIndex = this.text.indexOf('@');
      const localPart = atIndex >= 0 ? this.text.slice(0, atIndex) : this.text;
      nextText = `${localPart}@${option.title}`;
    }

    this.text = nextText;
    this.textChange.emit(nextText);
    this.optionSelected.emit(option);
    this.visibleItems = [];
    this.isOpen = false;
    this.activeIndex = -1;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.hostRef.nativeElement.contains(event.target as Node)) {
      this.isOpen = false;
      this.activeIndex = -1;
    }
  }

  private recomputeVisibleItems(): void {
    if (this.mode !== 'email-domain') {
      this.visibleItems = this.items;
      return;
    }

    const atIndex = this.text.indexOf('@');
    if (atIndex === -1) {
      this.visibleItems = [];
      return;
    }

    const domainQuery = this.text.slice(atIndex + 1).trim().toLowerCase();
    const source = this.items.length > 0 ? this.items : DEFAULT_EMAIL_PROVIDERS;

    this.visibleItems = source.filter(
      (item) =>
        item.title.toLowerCase().includes(domainQuery) &&
        item.title.toLowerCase() !== domainQuery
    );
  }
}