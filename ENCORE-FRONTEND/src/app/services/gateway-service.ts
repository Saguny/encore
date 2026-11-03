import { Service } from '@angular/core';
import { Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { response } from 'express';
import { Router } from '@angular/router';

export type User = {
    username: string,
    role: "user" | "admin" | "curator",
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

/*
export type isLogged = {
    loggedIn: boolean
}

@Service()
export class GatewayService {
    login(username: string, password: string): User | void {
        //http anfrage mit post /api/auth/login
        //antwort von api-anfrage

        const user: User = {
            username: "DIGITALWARPSTAR", //antwort über json objekt, festgelegt auf "DIGITALWARPSTAR" für demozwecke
            role: "user" //egal lol
        }

        return user;
    }

    getProfile(): User {
        //http anfrage mit get /api/auth/me
        //antwort von api-anfrage

        const user: User = {
            username: "DIGITALWARPSTAR", //antwort über json objekt, festgelegt auf "DIGITALWARPSTAR" für demozwecke
            bio: "I love tracking my concerts on ENCORE! I am a music enthusiast and I love discovering new artists and bands.",
            role: "admin",
            links: {
                spotify: "https://open.spotify.com/user/m1upnupivmirtdb0b4s6oxmey",
                rateYourMusic: "https://rateyourmusic.com/~digitalwarpstar",
                lastFm: "https://www.last.fm/user/DIGITALWARPSTAR",
                soundCloud: "https://soundcloud.com/digitalwarpstar",
                bandcamp: "https://digitalwarpstar.bandcamp.com/",
                albumOfTheYear: "https://www.albumoftheyear.org/user/digitalwarpstar/"
            }
        }

        return user;
    }
}
*/

@Injectable({
    providedIn: 'root'
})

export class GatewayService {
    private apiUrl = 'http://localhost:8000'

    isLoggedIn = signal<boolean>(false);

    constructor(private http: HttpClient, private router: Router) {}

    login (login: string, password: string): Observable<any> {
        const body = {
            login: login, 
            password: password
        }
        return this.http.post<any>(`${this.apiUrl}/api/auth/login`, body).pipe(
            tap(response => {
                if (response && response.access_token){
                    localStorage.setItem('authToken', response.access_token)
                }
                this.isLoggedIn.set(true);
            })
        );
    }

    register(username: string, email:string, password:string, invite_code:string){
        const body = {
            username: username,
            email: email,
            password: password,
            invite_code:invite_code
        }
        return this.http.post<any>(`${this.apiUrl}/api/auth/register`, body);
    }

    logout(): void {
        this.isLoggedIn.set(false);
        localStorage.removeItem('authToken');
        this.router.navigate(['/']);
    }

    getProfile(): Observable<any> {
        //http anfrage mit get /api/auth/me
        //antwort von api-anfrag

        return this.http.get<any>(`${this.apiUrl}/api/user/me`);
    }
}
