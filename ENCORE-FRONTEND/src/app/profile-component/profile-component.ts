import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { GatewayService } from '../services/gateway-service';
import { FollowUser, UserProfile, UserService } from '../services/user-service';
import { ListService, ListSummary } from '../services/list-service';
import { LogEntryDetail, LogService } from '../services/log-service';
import { TitleService } from '../services/title-service';
import { SpinnerComponent } from '../spinner-component/spinner-component';

@Component({
  selector: 'app-profile',
  imports: [CommonModule, RouterLink, SpinnerComponent],
  templateUrl: './profile-component.html',
})
export class ProfileComponent implements OnInit {
  private route = inject(ActivatedRoute);
  gateway = inject(GatewayService);
  private userService = inject(UserService);
  private listService = inject(ListService);
  private logService = inject(LogService);
  private title = inject(TitleService);
  private cdr = inject(ChangeDetectorRef);

  me: UserProfile | null = null;
  profile: UserProfile | null = null;
  targetUsername = '';
  isOwnProfile = false;
  isFollowing = false;

  followers: FollowUser[] = [];
  following: FollowUser[] = [];
  lists: ListSummary[] = [];
  logs: LogEntryDetail[] = [];

  loading = true;
  followBusy = false;
  busyUsers = new Set<string>();
  errorMsg: string | null = null;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const paramUsername = params.get('username');
      this.initProfile(paramUsername);
    });
  }

  private initProfile(paramUsername: string | null): void {
  this.loading = true;
  this.errorMsg = null;

  this.userService
    .getMe()
    .pipe(
      catchError((err) => {
        console.error('getMe fehlgeschlagen:', err);
        return of(null);
      })
    )
    .subscribe((meData) => {
      this.me = meData;
      if (meData) {
        this.gateway.isLoggedIn.set(true);
      }

      const username = paramUsername || meData?.username || '';
      if (!username) {
        this.loading = false;
        this.errorMsg = 'Kein Benutzername gefunden.';
        this.cdr.detectChanges();
        return;
      }

      this.targetUsername = username;
      this.title.setTitle(this.targetUsername);
      this.isOwnProfile = !!meData && meData.username === username;

      if (this.isOwnProfile && meData) {
        this.profile = meData;
        this.loadUserCollections(username);
      } else {
        this.userService
          .getUserByUsername(username)
          .pipe(
            catchError(() =>
              of({
                id: 0,
                username,
                avatar_url: null,
                banner_url: null,
                background_color: null,
                accent_color: null,
                bio: null,
                country: null,
                links: {
                  spotify: null,
                  appleMusic: null,
                  rateYourMusic: null,
                  lastFm: null,
                  soundCloud: null,
                  bandcamp: null,
                  albumOfTheYear: null,
                },
              } as UserProfile)
            )
          )
          .subscribe((userData) => {
            this.profile = userData;
            this.loadUserCollections(username);
          });
      }
    });
}

private loadUserCollections(username: string): void {
  forkJoin({
    followers: this.userService.getFollowers(username, 50, 0).pipe(catchError(() => of([]))),
    following: this.userService.getFollowing(username, 50, 0).pipe(catchError(() => of([]))),
    lists: this.listService.getUserLists(username).pipe(catchError(() => of([]))),
    logs: this.listService.getUserLogs(username).pipe(catchError(() => of([]))),
  })
    .pipe(
      finalize(() => {
        this.loading = false;
        this.cdr.detectChanges();
      })
    )
    .subscribe({
      next: ({ followers, following, lists, logs }) => {
        this.followers = Array.isArray(followers) ? followers : [];
        this.following = Array.isArray(following) ? following : [];
        const loadedLists = Array.isArray(lists) ? lists : [];
        const deletedListId = (history.state as { deletedListId?: number } | null)?.deletedListId;
        this.lists =
          typeof deletedListId === 'number'
            ? loadedLists.filter((l) => l.id !== deletedListId)
            : loadedLists;
        this.logs = Array.isArray(logs) ? logs : [];

        if (this.me) {
          const matchInFollowers = this.followers.find(
            (u) => u.username === this.me!.username || u.id === this.me!.id
          );
          this.isFollowing =
            matchInFollowers?.is_following ??
            this.followers.some((u) => u.username === this.me!.username || u.id === this.me!.id);
        }

        this.cdr.detectChanges();
      },
      error: () => {
        this.errorMsg = 'Fehler beim Laden der Profildaten.';
        this.cdr.detectChanges();
      },
    });
}

  toggleFollowProfile(): void {
    if (!this.targetUsername || this.followBusy || this.isOwnProfile || !this.gateway.isLoggedIn()) {
      return;
    }
    this.followBusy = true;

    const req$ = this.isFollowing
      ? this.userService.unfollow(this.targetUsername)
      : this.userService.follow(this.targetUsername);

    req$.subscribe({
      next: () => {
        this.isFollowing = !this.isFollowing;
        this.userService
          .getFollowers(this.targetUsername, 50, 0)
          .pipe(catchError(() => of(this.followers)))
          .subscribe((list) => {
            this.followers = Array.isArray(list) ? list : this.followers;
            this.followBusy = false;
          });
      },
      error: () => {
        this.errorMsg = 'Follow-Status konnte nicht geändert werden.';
        this.followBusy = false;
      },
    });
  }

  toggleFollowUser(user: FollowUser): void {
    if (!this.gateway.isLoggedIn() || this.busyUsers.has(user.username)) return;
    if (this.me && user.username === this.me.username) return;

    this.busyUsers.add(user.username);
    const currentlyFollowing = !!user.is_following;
    const req$ = currentlyFollowing
      ? this.userService.unfollow(user.username)
      : this.userService.follow(user.username);

    req$.subscribe({
      next: () => {
        user.is_following = !currentlyFollowing;
        this.busyUsers.delete(user.username);
      },
      error: () => {
        this.errorMsg = `Follow-Status für ${user.username} konnte nicht geändert werden.`;
        this.busyUsers.delete(user.username);
      },
    });
  }

  deleteLog(logId: number): void {
    if (!this.isOwnProfile) return;
    this.logService.deleteLog(logId).subscribe({
      next: () => {
        this.logs = this.logs.filter((l) => l.id !== logId);
        this.cdr.detectChanges();
      },
      error: () => {
        this.errorMsg = 'Log konnte nicht gelöscht werden.';
        this.cdr.detectChanges();
      },
    });
  }
}