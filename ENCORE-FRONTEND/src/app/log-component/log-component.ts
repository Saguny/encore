import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LogService, ShowLocation, Ticket, MerchItem } from '../services/log-service';

@Component({
  imports: [FormsModule],
  selector: 'app-log-component',
  styleUrl: './log-component.css',
  templateUrl: './log-component.html',
})
export class LogComponent {
  constructor(
    private logs: LogService
  ) { }

  activePageShow: string = 'essentials';
  activeTab: string = 'show';

  headliningArtists: string[] = [];
  headliningArtistCount: number = 1;
  supportingArtists: string[] = [];
  supportingArtistCount: number = 1;
  startDate!: string; //idk how to map this to an input
  startTime!: string;
  addEndTime: boolean = false;
  endDate!: string;
  endTime!: string;
  location: ShowLocation = {
    country: "",
    city: "",
    venue: null
  };
  review: string | null = null;
  favoriteMoment: string | null = null;
  rating: number | null = null;
  ticket: Ticket = {
    cost: null,
    tier: null
  };
  travellingCost: number | null = null;
  otherCosts: number | null = null;
  merchItems: MerchItem[] = [{ item: "", price: 0 }];
  merchItemCount: number = 1;
  images?: any; //lowk auch keine ahnung wie das gehen soll

  addArtist(type: string) {
    if (type === "headlining") {
      this.headliningArtistCount++;
      this.headliningArtists.push("");
    } else {
      this.supportingArtistCount++;
      this.supportingArtists.push("");
    }
  }

  removeArtist(type: string, index: number) {
    if (type === "headlining") {
      this.headliningArtistCount--;
      this.headliningArtists.splice(index, 1);
    } else {
      this.supportingArtistCount--;
      this.supportingArtists.splice(index, 1);
    }
  }

  addMerchItem() {
    if (this.merchItemCount < 10) {
      this.merchItemCount++;
      this.merchItems.push({ item: "", price: 0 }); // Add a new merch object
    }
  }

  removeMerchItem(index: number) {
    if (this.merchItemCount > 1) {
      this.merchItemCount--;
      this.merchItems.splice(index, 1);
    }
  }

  logShow() {
    //this.logs.log()
  }
}