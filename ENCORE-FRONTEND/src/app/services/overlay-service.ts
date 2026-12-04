import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type OverlayType =
    'idle'
    | 'gateway'
    | 'customization'
    | 'confirm'
    | 'profileInfo'
    | 'search'
    | 'notification'
    | 'settings'
    | 'passwordReset'
    | 'emailVerification'
    | 'error'
    | 'debug';

export interface OverlayState {
    show: boolean;
    type: OverlayType;
    message?: string | null;
    link?: string | null;
    profile?: string | null;
}

export interface ConfirmOptions {
    message: string;
    confirmText?: string;
    cancelText?: string;
}

export interface ConfirmState extends ConfirmOptions {
    open: boolean;
}

@Injectable({ providedIn: 'root' })
export class OverlayService {
    private stateSubject = new BehaviorSubject<OverlayState>({ show: false, type: 'idle' });
    public overlay$ = this.stateSubject.asObservable();

    private confirmSubject = new BehaviorSubject<ConfirmState>({
        open: false,
        message: '',
        confirmText: 'Confirm',
        cancelText: 'Cancel',
    });
    public confirm$ = this.confirmSubject.asObservable();

    private pendingConfirmResolve: ((result: boolean) => void) | null = null;

    showOverlay(
        type: OverlayType,
        message?: string,
        link?: string,
        profile?: string
    ) {
        this.stateSubject.next({
            show: true,
            type,
            message,
            link,
            profile
        });
    }

    hideOverlay() {
        this.stateSubject.next({ show: false, type: 'idle' });
    }

    confirm(message: string, options?: Omit<ConfirmOptions, 'message'>): Promise<boolean> {
        if (this.pendingConfirmResolve) {
            this.pendingConfirmResolve(false);
            this.pendingConfirmResolve = null;
        }

        this.confirmSubject.next({
            open: true,
            message,
            confirmText: options?.confirmText ?? 'Confirm',
            cancelText: options?.cancelText ?? 'Cancel',
        });

        return new Promise<boolean>((resolve) => {
            this.pendingConfirmResolve = resolve;
        });
    }

    resolveConfirm(result: boolean) {
        this.confirmSubject.next({
            ...this.confirmSubject.value,
            open: false,
        });

        if (this.pendingConfirmResolve) {
            const resolve = this.pendingConfirmResolve;
            this.pendingConfirmResolve = null;
            resolve(result);
        }
    }

    get current(): OverlayState {
        return this.stateSubject.value;
    }
}