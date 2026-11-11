import { Inject, Service, PLATFORM_ID, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { HttpClient, HttpHeaders } from '@angular/common/http';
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
            invite_code:invite_code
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
}
