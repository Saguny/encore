import { Inject, Service, PLATFORM_ID, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { response } from 'express';
import { Router } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';

export type User = {
    id: number,
    username: string,
    email: string,
    role: "user" | "admin" | "curator",
    avatar_url?: string,
    banner_url?: string,
    background_color?: string,
    accent_color?: string,
    bio?: string,
    links?: {
        spotify?: string,
        appleMusic?: string,
        rateYourMusic?: string,
        lastFm?: string,
        soundCloud?: string
        bandcamp?: string,
        albumOfTheYear?: string
    }
};

export type UserUpdate = {
    background_color?: string;
    accent_color?: string;
    avatar_url?: string;
    banner_url?: string;
    bio?: string;
    links?: {
        spotify?: string,
        appleMusic?: string,
        rateYourMusic?: string,
        lastFm?: string,
        soundCloud?: string
        bandcamp?: string,
        albumOfTheYear?: string
    };
    currency?: string;
}

export type show = {
    venue?: string,
    city: string,
    country: string,
    date_start: string,
    time_start?: string,
    date_end?: string,
    time_end?: string,
    rating?: number,
    notes?: string,
    favorite_moment?: string,
    tags?: [
        string
    ],
    price?: number,
    ticket_tier?: string,
    travel_cost?: number,
    other_cost?: number,
    merch?:[ 
        {
            item: string,
            price: number
        }
    ],
    snapshot_url?: string,
    photos?: [
        {
            url: string,
            caption?: string
        }
    ],
    type: "show" | "festival",
    name: string,
    headliners: [
        number
    ]
    supports?: [
        number
    ]
}

@Injectable({
    providedIn: 'root'
})

export class GatewayService {
    private apiUrl = 'http://localhost:8000'

    isLoggedIn = signal<boolean>(false);
    username = signal<string>('');

    constructor(private http: HttpClient, private router: Router, @Inject(PLATFORM_ID) private platformId: Object) {
        if (isPlatformBrowser(this.platformId)) {
            this.checkSessionOnStartup();
        }
    }

    checkSessionOnStartup() {
        this.getProfile().subscribe({
            next: (profile) => {
                if (profile && profile.username) {
                    this.isLoggedIn.set(true);
                    this.username.set(profile.username);
                }
            },
            error: () => {
                this.isLoggedIn.set(false);
            }
        })
    }

    login (login: string, password: string): Observable<any> {
        const body = {
            login: login, 
            password: password
        }
        return this.http.post<any>(`${this.apiUrl}/api/auth/login`, body, { withCredentials: true }).pipe(
            tap(response => {
                this.isLoggedIn.set(true);
                this.loadProfile();
            })
        );
    }

    loadProfile() {
        this.getProfile().subscribe({
            next:(profile) => {
                if (profile && profile.username) {
                    this.username.set(profile.username);
                }
            },
            error: (err) => {
                console.error("Couldn't load profile", err);
            }
        })
    }

    register(username: string, email:string, password:string, invite_code:string){
        const body = {
            username: username,
            email: email,
            password: password,
            invite_code: invite_code
        }
        return this.http.post<any>(`${this.apiUrl}/api/auth/register`, body, { withCredentials: true });
    }

    logout() {
        return this.http.post<any>(`${this.apiUrl}/api/auth/logout`, {}, {withCredentials:true}).subscribe({
            next: () => {
                this.cleanupLocalState();
            },
            error: (err) => {
                console.error("logout failed", err);
                this.cleanupLocalState();
            }
        })

    }

    private cleanupLocalState() {
        this.isLoggedIn.set(false);
        localStorage.removeItem('authToken');
        this.router.navigate(['/']);
    }


    getProfile(): Observable<any> {
        return this.http.get<any>(`${this.apiUrl}/api/user/me`, {
            withCredentials: true
        });
    }

    editProfile(payload: UserUpdate): Observable<any> {
        return this.http.patch<any>(`${this.apiUrl}/api/user/me`, payload, {withCredentials: true});
    }

    getCurrency(): Observable<any> {
        return this.http.get<any>(`${this.apiUrl}/api/currencies`, {withCredentials: true})
    }

    postInviteCode(invite_code: string): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/api/invite`, invite_code, {withCredentials: true})
    }

    log(show: show): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/api/log`, show, {withCredentials: true})
    }

    getShows(): Observable<any> {
        return this.http.get<any>(`${this.apiUrl}/api/log`, {withCredentials:true});
    }

    getSpecificShow(log_id: number): Observable<any> {
        return this.http.get<any>(`${this.apiUrl}/api/log/${log_id}`, {withCredentials:true});
    }

    editLog(log_id: number, payload: show): Observable<any> {
        return this.http.patch<any>(`${this.apiUrl}/api/log/${log_id}`, payload, {withCredentials: true})
    }

    deleteLog(log_id: number): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/api/log/${log_id}`, {withCredentials: true})
    }

    searchArtist(query: string): Observable<any> {
        const params = new HttpParams().set('q', query);
        return this.http.get<any>(`${this.apiUrl}/api/artist/search`, {params, withCredentials:true});
    }

    getArtist(artist_id: number): Observable<any> {
        return this.http.get<any>(`${this.apiUrl}/api/artist/${artist_id}`, {withCredentials:true});
    }
}
