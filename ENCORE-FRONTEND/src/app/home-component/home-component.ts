import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GatewayService } from '../services/gateway-service';
import { FeedItem, HomeLog, HomeService, PopularArtist } from '../services/home-service';
import { randomCover } from '../services/artist-images';
import { SpinnerMiniComponent } from '../spinner-mini-component/spinner-mini-component';

@Component({
  imports: [RouterLink, SpinnerMiniComponent],
  selector: 'app-home-component',
  styleUrl: './home-component.css',
  templateUrl: './home-component.html',
})
export class HomeComponent {
  private home = inject(HomeService);

  myShows = signal<HomeLog[] | null>(null);
  feed = signal<FeedItem[] | null>(null);
  friendShows = signal<HomeLog[] | null>(null);
  popularArtists = signal<PopularArtist[] | null>(null);

  private loadedFor = '';
  private covers = new Map<number, string | null>();

  constructor(
    public gateway: GatewayService
  ) {
    effect(() => {
      const username = this.gateway.username();
      const key = `${username}|${this.gateway.emailUnverified()}`;
      if (this.gateway.isLoggedIn() && username && key !== this.loadedFor) {
        this.loadedFor = key;
        this.load(username);
      }
    });
  }

  private load(username: string): void {
    this.home.getMyUpcomingShows(username).subscribe({
      next: (logs) => this.myShows.set(logs),
      error: () => this.myShows.set([]),
    });
    this.home.getFeed().subscribe({
      next: (items) => this.feed.set(items),
      error: () => this.feed.set([]),
    });
    this.home.getFriendsUpcomingShows().subscribe({
      next: (logs) => this.friendShows.set(logs),
      error: () => this.friendShows.set([]),
    });
    this.home.getPopularArtists().subscribe({
      next: (artists) => this.popularArtists.set(artists),
      error: () => this.popularArtists.set([]),
    });
  }

  logTitle(log: HomeLog): string {
    if (log.type === 'festival' && log.name) {
      return log.name;
    }
    return log.artists.find((a) => a.role === 'headliner')?.name ?? log.name ?? 'Show';
  }

  logImage(log: HomeLog): string | null {
    if (!this.covers.has(log.id)) {
      this.covers.set(log.id, randomCover(log.snapshot_url, log.artists));
    }
    return this.covers.get(log.id) ?? null;
  }

  background(url: string | null | undefined): string | null {
    return url ? `url("${url}")` : null;
  }

  formatDate(date: string): string {
    return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  countdown(date: string): string {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.round((new Date(`${date}T00:00:00`).getTime() - today.getTime()) / 86400000);
    if (days <= 0) {
      return 'Today';
    }
    if (days === 1) {
      return 'Tomorrow';
    }
    if (days < 30) {
      return `In ${days} days`;
    }
    return this.formatDate(date);
  }
}
