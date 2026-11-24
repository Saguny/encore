import { Component, ElementRef, HostListener, Input, Output, EventEmitter, OnChanges, SimpleChanges, inject } from '@angular/core';

export interface AutocompleteOption {
  title: string;
  description?: string;
  imageUrl?: string;
}

@Component({
  selector: 'app-autocomplete-dropdown-component',
  templateUrl: './autocomplete-dropdown-component.html',
  styleUrl: './autocomplete-dropdown-component.css',
})
export class AutocompleteDropdownComponent implements OnChanges {
  private hostRef = inject(ElementRef<HTMLElement>);

  @Input() inputType: 'text' | 'email' | 'search' = 'text';
  @Input() text = '';
  @Input() items: AutocompleteOption[] = [];

  @Output() textChange = new EventEmitter<string>();
  @Output() optionSelected = new EventEmitter<AutocompleteOption>();

  isOpen = false;
  activeIndex = -1;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['items']) {
      this.activeIndex = -1;
      this.isOpen =
        this.items.length > 0 &&
        this.hostRef.nativeElement.contains(document.activeElement);
    }
  }

  onInput(event: Event): void {
    const next = (event.target as HTMLInputElement).value;
    this.text = next;
    this.textChange.emit(next);
    this.activeIndex = -1;
    this.isOpen = true;
  }

  onFocus(): void {
    if (this.items.length > 0) {
      this.isOpen = true;
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    if (!this.isOpen || this.items.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeIndex = (this.activeIndex + 1) % this.items.length;
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeIndex =
        this.activeIndex <= 0 ? this.items.length - 1 : this.activeIndex - 1;
    } else if (event.key === 'Enter' && this.activeIndex >= 0) {
      event.preventDefault();
      this.selectOption(this.items[this.activeIndex]);
    } else if (event.key === 'Escape') {
      this.isOpen = false;
      this.activeIndex = -1;
    }
  }

  selectOption(option: AutocompleteOption): void {
    this.text = option.title;
    this.textChange.emit(option.title);
    this.optionSelected.emit(option);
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
}