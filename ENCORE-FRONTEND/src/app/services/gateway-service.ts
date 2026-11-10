import { Service } from '@angular/core';
import { Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { response } from 'express';
import { Router } from '@angular/router';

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

    constructor(private http: HttpClient, private router: Router) {}

    login (login: string, password: string): Observable<any> {
        const body = {
            login: login, 
            password: password
        }
        return this.http.post<any>(`${this.apiUrl}/api/auth/login`, body, { withCredentials: true }).pipe(
            tap(response => {
                if (response && response.access_token){
                    localStorage.setItem('authToken', response.access_token)
                }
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

    logout(): void {
        this.isLoggedIn.set(false);
        localStorage.removeItem('authToken');
        this.router.navigate(['/']);
    }

    getProfile(): Observable<any> {
        const token = localStorage.getItem('authToken');

        const headers = new HttpHeaders({
            'Authorization': `Bearer ${token}`
        });

        return this.http.get<any>(`${this.apiUrl}/api/user/me`, {
            headers: headers,
            withCredentials: true
        });
    }
}
