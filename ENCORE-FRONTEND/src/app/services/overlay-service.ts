import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type OverlayType =
    'idle'
    | 'gateway'
    | 'customization'
    | 'confirm'
    | 'profileInfo'
    | 'profileEdit'
    | 'search'
    | 'notification'
    | 'settings'
    | 'passwordReset'
    | 'emailVerification'
    | 'debug';

export interface OverlayState {
    show: boolean;
    type: OverlayType;
    message?: string | null;
    link?: string | null;
    profile?: string | null;
}

@Injectable({ providedIn: 'root' })
export class OverlayService {
    private stateSubject = new BehaviorSubject<OverlayState>({ show: false, type: 'idle' });
    public overlay$ = this.stateSubject.asObservable();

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

    get current(): OverlayState {
        return this.stateSubject.value;
    }
}