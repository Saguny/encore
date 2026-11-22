import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { ToastService, ToastItem } from '../services/toast-service';

@Component({
  imports: [CommonModule],
  selector: 'app-toast-component',
  styleUrl: './toast-component.css',
  templateUrl: './toast-component.html',
})
export class ToastComponent implements OnInit, OnDestroy {
  toasts: ToastItem[] = [];
  private sub?: Subscription;

  constructor(
    private toastService: ToastService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.sub = this.toastService.toasts$.subscribe((toasts) => {
      this.toasts = toasts;
      this.cdr.detectChanges();
    });
  }

  dismiss(id: string): void {
    this.toastService.dismissToast(id);
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}