import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UserProfileUpdate, UserService } from '../services/user-service';
import { SpinnerMiniComponent } from '../spinner-mini-component/spinner-mini-component';

@Component({
  selector: 'app-profile-edit',
  imports: [CommonModule, ReactiveFormsModule, RouterLink, SpinnerMiniComponent],
  templateUrl: './profile-edit-component.html',
})
export class ProfileEditComponent implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private userService = inject(UserService);
  private router = inject(Router);

  routeUsername = signal('');
  loading = signal(true);
  saving = signal(false);
  errorMsg = signal<string | null>(null);
  successMsg = signal<string | null>(null);

  form = this.fb.group({
    username: [''],
    email: [''],
    avatar_url: [''],
    banner_url: [''],
    background_color: [''],
    accent_color: [''],
    bio: [''],
    country: [''],
    currency: [''],
    decimal_separator: ['comma'],
    time_format: ['24h'],
    links: this.fb.group({
      spotify: [''],
      appleMusic: [''],
      rateYourMusic: [''],
      lastFm: [''],
      soundCloud: [''],
      bandcamp: [''],
      albumOfTheYear: [''],
    }),
  });

  ngOnInit(): void {
    this.routeUsername.set(this.route.snapshot.paramMap.get('username') ?? '');

    this.userService.getMe().subscribe({
      next: (user) => {
        this.form.patchValue({
          username: user.username ?? '',
          email: user.email ?? '',
          avatar_url: user.avatar_url ?? '',
          banner_url: user.banner_url ?? '',
          background_color: user.background_color ?? '',
          accent_color: user.accent_color ?? '',
          bio: user.bio ?? '',
          country: user.country ?? '',
          currency: user.currency ?? '',
          decimal_separator: user.decimal_separator ?? 'comma',
          time_format: user.time_format ?? '24h',
          links: {
            spotify: user.links?.spotify ?? '',
            appleMusic: user.links?.appleMusic ?? '',
            rateYourMusic: user.links?.rateYourMusic ?? '',
            lastFm: user.links?.lastFm ?? '',
            soundCloud: user.links?.soundCloud ?? '',
            bandcamp: user.links?.bandcamp ?? '',
            albumOfTheYear: user.links?.albumOfTheYear ?? '',
          },
        });
        this.loading.set(false);
      },
      error: () => {
        this.errorMsg.set('Profildaten konnten nicht geladen werden.');
        this.loading.set(false);
      },
    });
  }

  onSubmit(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.errorMsg.set(null);
    this.successMsg.set(null);

    const raw = this.form.getRawValue();
    const payload: UserProfileUpdate = {
      username: raw.username || undefined,
      email: raw.email || undefined,
      avatar_url: raw.avatar_url || null,
      banner_url: raw.banner_url || null,
      background_color: raw.background_color || null,
      accent_color: raw.accent_color || null,
      bio: raw.bio || null,
      country: raw.country || null,
      currency: raw.currency || null,
      decimal_separator: raw.decimal_separator || null,
      time_format: raw.time_format || null,
      links: {
        spotify: raw.links?.spotify || null,
        appleMusic: raw.links?.appleMusic || null,
        rateYourMusic: raw.links?.rateYourMusic || null,
        lastFm: raw.links?.lastFm || null,
        soundCloud: raw.links?.soundCloud || null,
        bandcamp: raw.links?.bandcamp || null,
        albumOfTheYear: raw.links?.albumOfTheYear || null,
      },
    };

    this.userService.updateMe(payload).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.successMsg.set('Profil gespeichert.');
        const targetUser = updated?.username || raw.username || this.routeUsername();
        if (targetUser) {
          this.router.navigate(['/user', targetUser]);
        }
      },
      error: () => {
        this.errorMsg.set('Speichern fehlgeschlagen.');
        this.saving.set(false);
      },
    });
  }
}