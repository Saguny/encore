import { Service } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Service()
export class MenuService {
    menuSubject = new BehaviorSubject<boolean>(false);
    menu$ = this.menuSubject.asObservable();

    showMenu() {
        this.menuSubject.next(true);
    }

    hideMenu() {
        this.menuSubject.next(false);
    }
}