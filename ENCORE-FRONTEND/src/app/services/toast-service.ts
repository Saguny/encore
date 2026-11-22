import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type ToastType = 'info' | 'error' | 'success';

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  createdAt: number;
}

const MAX_TOASTS = 3;
const TOAST_DURATION_MS = 5000;

@Injectable({ providedIn: 'root' })
export class ToastService implements OnDestroy {
  private toastsSubject = new BehaviorSubject<ToastItem[]>([]);
  public toasts$ = this.toastsSubject.asObservable();

  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private counter = 0;

  showToast(type: ToastType, message: string): string {
    const id = `toast-${++this.counter}-${Date.now()}`;
    const newToast: ToastItem = {
      id,
      type,
      message,
      createdAt: Date.now(),
    };

    const current = [...this.toastsSubject.value, newToast];

    while (current.length > MAX_TOASTS) {
      const evicted = current.shift();
      if (evicted) {
        this.clearTimer(evicted.id);
      }
    }

    this.toastsSubject.next(current);
    this.scheduleDismiss(id);

    return id;
  }

  dismissToast(id: string): void {
    this.clearTimer(id);
    const filtered = this.toastsSubject.value.filter((t) => t.id !== id);
    if (filtered.length !== this.toastsSubject.value.length) {
      this.toastsSubject.next(filtered);
    }
  }

  clearAllToasts(): void {
    for (const id of this.timers.keys()) {
      this.clearTimer(id);
    }
    this.toastsSubject.next([]);
  }

  get current(): ToastItem[] {
    return this.toastsSubject.value;
  }

  scheduleDismiss(id: string): void {
    this.clearTimer(id);
    const timer = setTimeout(() => {
      this.dismissToast(id);
    }, TOAST_DURATION_MS);
    this.timers.set(id, timer);
  }

  clearTimer(id: string): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }

  ngOnDestroy(): void {
    this.clearAllToasts();
  }
}