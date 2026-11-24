import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LogService, ShowLocation, Ticket, MerchItem } from '../services/log-service';
import {
  AutocompleteDropdownComponent,
  AutocompleteOption,
} from '../autocomplete-dropdown-component/autocomplete-dropdown-component';

@Component({
  selector: 'app-log-component',
  standalone: true,
  imports: [FormsModule, AutocompleteDropdownComponent],
  styleUrl: './log-component.css',
  templateUrl: './log-component.html',
})
export class LogComponent {
  constructor(private logs: LogService) {}

  activePageShow = 'essentials';
  activeTab = 'show';

  headliningArtistCount = 1;
  headliningArtists: string[] = [''];
  headliningSuggestions: AutocompleteOption[][] = [[]];

  supportingArtistCount = 1;
  supportingArtists: string[] = [''];
  supportingSuggestions: AutocompleteOption[][] = [[]];

  startDate!: string;
  startTime!: string;
  addEndTime = false;
  endDate!: string;
  endTime!: string;

  location: ShowLocation = {
    country: '',
    city: '',
    venue: null,
  };

  review: string | null = null;
  favoriteMoment: string | null = null;
  rating: number | null = null;

  ticket: Ticket = {
    cost: null,
    tier: null,
  };

  travellingCost: number | null = null;
  otherCosts: number | null = null;
  merchItems: MerchItem[] = [{ item: '', price: 0 }];
  merchItemCount = 1;
  images?: any;

  private readonly exampleArtists: AutocompleteOption[] = [
    { title: 'The 1975', description: 'Indie Pop / Alt-Rock' },
    { title: 'The Cure', description: 'Post-Punk / Gothic Rock' },
    { title: 'The Strokes', description: 'Indie Rock' },
    { title: 'Fred again..', description: 'Electronic / UK Garage' },
    { title: 'Fontaines D.C.', description: 'Post-Punk' },
    { title: 'Floating Points', description: 'Electronic / Jazz' },
    { title: 'Paramore', description: 'Pop Punk / Alternative' },
    { title: 'Arctic Monkeys', description: 'Indie Rock' },
    { title: 'LCD Soundsystem', description: 'Dance-Punk' },
    { title: 'Phoebe Bridgers', description: 'Indie Folk / Rock' },
  ];

  private getSuggestions(query: string): AutocompleteOption[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return this.exampleArtists.filter((a) => a.title.toLowerCase().includes(q));
  }

  onArtistChange(type: 'headlining' | 'supporting', index: number, query: string): void {
    const matches = this.getSuggestions(query);
    if (type === 'headlining') {
      this.headliningArtists[index] = query;
      this.headliningSuggestions[index] = matches;
    } else {
      this.supportingArtists[index] = query;
      this.supportingSuggestions[index] = matches;
    }
  }

  onArtistSelect(type: 'headlining' | 'supporting', index: number, option: AutocompleteOption): void {
    if (type === 'headlining') {
      this.headliningArtists[index] = option.title;
      this.headliningSuggestions[index] = [];
    } else {
      this.supportingArtists[index] = option.title;
      this.supportingSuggestions[index] = [];
    }
  }

  addArtist(type: 'headlining' | 'supporting'): void {
    if (type === 'headlining' && this.headliningArtistCount < 5) {
      this.headliningArtistCount++;
      this.headliningArtists.push('');
      this.headliningSuggestions.push([]);
    } else if (type === 'supporting' && this.supportingArtistCount < 10) {
      this.supportingArtistCount++;
      this.supportingArtists.push('');
      this.supportingSuggestions.push([]);
    }
  }

  removeArtist(type: 'headlining' | 'supporting', index: number): void {
    if (type === 'headlining' && this.headliningArtistCount > 1) {
      this.headliningArtistCount--;
      this.headliningArtists.splice(index, 1);
      this.headliningSuggestions.splice(index, 1);
    } else if (type === 'supporting' && this.supportingArtistCount > 1) {
      this.supportingArtistCount--;
      this.supportingArtists.splice(index, 1);
      this.supportingSuggestions.splice(index, 1);
    }
  }

  addMerchItem(): void {
    if (this.merchItemCount < 10) {
      this.merchItemCount++;
      this.merchItems.push({ item: '', price: 0 });
    }
  }

  removeMerchItem(index: number): void {
    if (this.merchItemCount > 1) {
      this.merchItemCount--;
      this.merchItems.splice(index, 1);
    }
  }

  logShow(): void {
    // this.logs.log()
  }
}