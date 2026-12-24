import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UserProfileUpdate, UserService } from '../services/user-service';
import { SpinnerMiniComponent } from '../spinner-mini-component/spinner-mini-component';
import { PasswordInputComponent } from '../password-input-component/password-input-component';
import { UploadKind, UploadService } from '../services/upload-service';
import { ToastService } from '../services/toast-service';

@Component({
  selector: 'app-profile-edit',
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, SpinnerMiniComponent, PasswordInputComponent],
  styleUrl: './profile-edit-component.css',
  templateUrl: './profile-edit-component.html',
})
export class ProfileEditComponent implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private userService = inject(UserService);
  private router = inject(Router);
  private uploads = inject(UploadService);
  private toast = inject(ToastService);

  routeUsername = signal('');
  loading = signal(true);
  saving = signal(false);
  errorMsg = signal<string | null>(null);
  successMsg = signal<string | null>(null);

  uploading = signal<UploadKind | null>(null);
  avatarPreview = signal('');
  bannerPreview = signal('');

  currentEmail = signal('');
  emailStep = signal<'request' | 'confirm'>('request');
  emailBusy = signal(false);
  newEmail = '';
  emailPassword = '';
  emailCode = '';

  passwordBusy = signal(false);
  currentPassword = '';
  newPassword = '';
  newPasswordRepeat = '';

  form = this.fb.group({
    username: [''],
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
        this.currentEmail.set(user.email ?? '');
        this.avatarPreview.set(user.avatar_url ?? '');
        this.bannerPreview.set(user.banner_url ?? '');
        this.loading.set(false);
      },
      error: () => {
        this.errorMsg.set('Could not load your profile.');
        this.loading.set(false);
      },
    });
  }

  onImageSelected(event: Event, kind: 'avatar' | 'banner'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > this.uploads.maxBytes) {
      this.toast.showToast('error', 'Image is bigger than 15 MB');
      return;
    }

    this.uploading.set(kind);
    this.uploads.upload(file, kind).subscribe({
      next: (url) => {
        if (kind === 'avatar') {
          this.form.patchValue({ avatar_url: url });
          this.avatarPreview.set(url);
        } else {
          this.form.patchValue({ banner_url: url });
          this.bannerPreview.set(url);
        }
        this.uploading.set(null);
        this.toast.showToast('success', 'Image uploaded, remember to save');
      },
      error: (err) => {
        this.uploading.set(null);
        this.toast.showToast('error', this.uploads.errorMessage(err));
      },
    });
  }

  onImageUrlInput(kind: 'avatar' | 'banner'): void {
    const raw = this.form.getRawValue();
    if (kind === 'avatar') {
      this.avatarPreview.set(raw.avatar_url ?? '');
    } else {
      this.bannerPreview.set(raw.banner_url ?? '');
    }
  }

  requestEmailChange(): void {
    if (this.emailBusy()) return;
    if (!this.newEmail.trim() || !this.emailPassword) {
      this.toast.showToast('error', 'Enter your new email and password');
      return;
    }

    this.emailBusy.set(true);
    this.userService.requestEmailChange(this.newEmail.trim(), this.emailPassword).subscribe({
      next: () => {
        this.emailBusy.set(false);
        this.emailPassword = '';
        this.emailStep.set('confirm');
        this.toast.showToast('success', `Sent a code to ${this.newEmail.trim()}`);
      },
      error: (err) => {
        this.emailBusy.set(false);
        this.toast.showToast('error', this.errorDetail(err, 'Could not change your email'));
      },
    });
  }

  confirmEmailChange(): void {
    if (this.emailBusy()) return;
    const code = this.emailCode.replace(/\s/g, '');
    if (!/^\d{6}$/.test(code)) {
      this.toast.showToast('error', 'The code has 6 digits');
      return;
    }

    this.emailBusy.set(true);
    this.userService.confirmEmailChange(code).subscribe({
      next: () => {
        this.emailBusy.set(false);
        this.currentEmail.set(this.newEmail.trim());
        this.cancelEmailChange();
        this.toast.showToast('success', 'Email changed');
      },
      error: (err) => {
        this.emailBusy.set(false);
        this.toast.showToast('error', this.errorDetail(err, 'Code is wrong or expired'));
      },
    });
  }

  cancelEmailChange(): void {
    this.emailStep.set('request');
    this.newEmail = '';
    this.emailPassword = '';
    this.emailCode = '';
  }

  changePassword(): void {
    if (this.passwordBusy()) return;
    if (!this.currentPassword || !this.newPassword) {
      this.toast.showToast('error', 'Enter your current and new password');
      return;
    }
    if (this.newPassword.length < 8) {
      this.toast.showToast('error', 'The new password needs at least 8 characters');
      return;
    }
    if (this.newPassword !== this.newPasswordRepeat) {
      this.toast.showToast('error', 'The new passwords do not match');
      return;
    }

    this.passwordBusy.set(true);
    this.userService.changePassword(this.currentPassword, this.newPassword).subscribe({
      next: () => {
        this.passwordBusy.set(false);
        this.currentPassword = '';
        this.newPassword = '';
        this.newPasswordRepeat = '';
        this.toast.showToast('success', 'Password changed, other devices were logged out');
      },
      error: (err) => {
        this.passwordBusy.set(false);
        this.toast.showToast('error', this.errorDetail(err, 'Could not change your password'));
      },
    });
  }

  private errorDetail(err: any, fallback: string): string {
    const detail = err?.error?.detail;
    if (err?.status === 403) return 'Current password is wrong';
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
    return fallback;
  }

  onSubmit(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.errorMsg.set(null);
    this.successMsg.set(null);

    const raw = this.form.getRawValue();
    const payload: UserProfileUpdate = {
      username: raw.username || undefined,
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
        this.successMsg.set('Profile saved.');
        const targetUser = updated?.username || raw.username || this.routeUsername();
        if (targetUser) {
          this.router.navigate(['/user', targetUser]);
        }
      },
      error: () => {
        this.errorMsg.set('Could not save your profile.');
        this.saving.set(false);
      },
    });
  }
}