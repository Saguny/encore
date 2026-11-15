import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type OverlayType =
    | 'gateway'
    | 'customization'
    | 'feedback'
    | 'error'
    | 'success'
    | 'confirm'
    | 'info'
    | 'profileInfo'
    | 'profileEdit'
    | 'search'
    | 'notification'
    | 'settings'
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
    private stateSubject = new BehaviorSubject<OverlayState>({ show: false, type: 'info' });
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
        this.stateSubject.next({ show: false, type: 'info' });
    }

    get current(): OverlayState {
        return this.stateSubject.value;
    }
}