import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';

export type OverlayType =
    | 'gateway'
    | 'theme'
    | 'feedback'
    | 'error'
    | 'success'
    | 'confirm'
    | 'info'
    | 'debug';

export interface OverlayState {
    show: boolean;
    type: OverlayType;
    message?: string | null;
    link?: string | null;
}

@Injectable({ providedIn: 'root' })
export class OverlayService {
    private stateSubject = new BehaviorSubject<OverlayState>({ show: false, type: 'info' });
    public overlay$ = this.stateSubject.asObservable();

    showOverlay(
        type: OverlayType,
        message?: string,
        link?: string
    ) {
        this.stateSubject.next({
            show: true,
            type,
            message,
            link
        });
    }

    hideOverlay() {
        const cur = this.stateSubject.value;
        this.stateSubject.next({ ...cur, show: false });
    }

    get current(): OverlayState {
        return this.stateSubject.value;
    }
}