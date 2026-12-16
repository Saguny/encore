import { Service, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { OverlayService } from './overlay-service';

export type SearchType = "all" | "shows" | "lists" | "artists" | "users" | "docs";

export type SearchState = {
    show: boolean,
    type?: SearchType 
}

export type SearchResult = {
    title: string,
    description: string,
    link: string,
    picture?: string
}

@Service()
export class SearchService {
    private stateSubject = new BehaviorSubject<boolean>(false);
    public search$ = this.stateSubject.asObservable();

    private overlay = inject(OverlayService);

    showSearch() {
        if (!this.overlay.current.show) {
            this.stateSubject.next(true);
        }
    }

    hideSearch() {
        this.stateSubject.next(false);
    }

    get current() {
        return this.stateSubject.value;
    }

    /*
    search(term: string, type: SearchType): SearchResult[] {
        do backend search calls here
    }
    */
}
