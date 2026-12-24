import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { GatewayService } from '../services/gateway-service';
import { FollowUser, UserProfile, UserService } from '../services/user-service';
import { ListService, ListSummary } from '../services/list-service';
import { LogEntryDetail } from '../services/log-service';
import { TitleService } from '../services/title-service';
import { SpinnerComponent } from '../spinner-component/spinner-component';
import { SpinnerMiniComponent } from '../spinner-mini-component/spinner-mini-component';
import { OverlayService } from '../services/overlay-service';
import { countryName } from '../services/country-name';

type ProfileTab = 'general' | 'logs' | 'lists' | 'followers' | 'following';

@Component({
  selector: 'app-profile',
  imports: [CommonModule, RouterLink, SpinnerComponent, SpinnerMiniComponent],
  templateUrl: './profile-component.html',
})
export class ProfileComponent implements OnInit {
  readonly countryName = countryName;

  private route = inject(ActivatedRoute);
  public gateway = inject(GatewayService);
  private userService = inject(UserService);
  private listService = inject(ListService);
  private title = inject(TitleService);
  private overlay = inject(OverlayService);
  private cdr = inject(ChangeDetectorRef);

  activeTab: ProfileTab = 'general';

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
    this.profile = null;
    this.isFollowing = false;

    this.userService
      .getMe()
      .pipe(
        catchError((err) => {
          console.error('getMe failed:', err);
          this.overlay.showOverlay('error', 'Could not load your current user profile.');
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
          this.errorMsg = 'No username found.';
          this.overlay.showOverlay('error', 'No username found.');
          this.cdr.detectChanges();
          return;
        }

        this.isOwnProfile = !!meData && meData.username.toLowerCase() === username.toLowerCase();
        this.targetUsername = this.isOwnProfile && meData ? meData.username : username;
        this.title.setTitle(this.targetUsername);

        if (this.isOwnProfile && meData) {
          this.profile = meData;
          this.loadUserCollections(username);
        } else {
          this.userService
            .getUserByUsername(username)
            .pipe(
              catchError((err) => {
                console.error('getUserByUsername failed:', err);
                this.errorMsg = `Could not load profile for "${username}".`;
                this.overlay.showOverlay('error', this.errorMsg);
                return of(null);
              })
            )
            .subscribe((userData) => {
              if (!userData) {
                this.loading = false;
                this.cdr.detectChanges();
                return;
              }
              this.profile = userData;
              this.loadUserCollections(username);
            });
        }
      });
  }

  private loadUserCollections(username: string): void {
    forkJoin({
      followers: this.userService.getFollowers(username, 50, 0).pipe(
        catchError(() => {
          this.overlay.showOverlay('error', 'Could not load followers.');
          return of([]);
        })
      ),
      following: this.userService.getFollowing(username, 50, 0).pipe(
        catchError(() => {
          this.overlay.showOverlay('error', 'Could not load following.');
          return of([]);
        })
      ),
      lists: this.listService.getUserLists(username).pipe(
        catchError(() => {
          this.overlay.showOverlay('error', 'Could not load lists.');
          return of([]);
        })
      ),
      logs: this.listService.getUserLogs(username).pipe(
        catchError(() => {
          this.overlay.showOverlay('error', 'Could not load logs.');
          return of([]);
        })
      ),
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

          this.isFollowing = !!this.profile?.is_following;

          this.cdr.detectChanges();
        },
        error: () => {
          this.errorMsg = 'Failed to load profile data.';
          this.overlay.showOverlay('error', 'Failed to load profile data.');
          this.cdr.detectChanges();
        },
      });
  }

  logTitle(log: any): string {
    if (log?.type === 'festival' && log?.name) {
      return log.name;
    }
    const headliners = (log?.artists ?? [])
      .filter((a: any) => a?.role === 'headliner')
      .map((a: any) => a.name);
    return headliners.length ? headliners.join(', ') : log?.name || 'Show';
  }

  toggleFollowProfile(): void {
    if (!this.targetUsername || this.followBusy || this.isOwnProfile || !this.gateway.isLoggedIn()) {
      return;
    }
    this.followBusy = true;
    this.cdr.detectChanges();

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
            this.cdr.detectChanges();
          });
      },
      error: () => {
        this.errorMsg = 'Could not update follow status.';
        this.overlay.showOverlay('error', 'Could not update follow status.');
        this.followBusy = false;
        this.cdr.detectChanges();
      },
    });
  }

  toggleFollowUser(user: FollowUser): void {
    if (!this.gateway.isLoggedIn() || this.busyUsers.has(user.username)) return;
    if (this.me && user.username === this.me.username) return;

    this.busyUsers.add(user.username);
    this.cdr.detectChanges();

    const currentlyFollowing = !!user.is_following;
    const req$ = currentlyFollowing
      ? this.userService.unfollow(user.username)
      : this.userService.follow(user.username);

    req$.subscribe({
      next: () => {
        user.is_following = !currentlyFollowing;
        this.busyUsers.delete(user.username);
        this.cdr.detectChanges();
      },
      error: () => {
        this.errorMsg = `Could not update follow status for ${user.username}.`;
        this.overlay.showOverlay('error', `Could not update follow status for ${user.username}.`);
        this.busyUsers.delete(user.username);
        this.cdr.detectChanges();
      },
    });
  }
}