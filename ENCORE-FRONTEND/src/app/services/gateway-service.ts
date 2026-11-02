import { Service } from '@angular/core';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpClient } from '@angular/common/http';

export type User = {
    username: string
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
            username: "DIGITALWARPSTAR" //antwort über json objekt, festgelegt auf "DIGITALWARPSTAR" für demozwecke
        }

        return user;
    }

    getProfile(): User {
        //http anfrage mit get /api/auth/me
        //antwort von api-anfrage

        const user: User = {
            username: "DIGITALWARPSTAR" //antwort über json objekt, festgelegt auf "DIGITALWARPSTAR" für demozwecke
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

    constructor(private http: HttpClient) {}

    login (login: string, password: string): Observable<any> {
        const body = {
            login: login, 
            password: password
        }
        return this.http.post<any>(`${this.apiUrl}/api/auth/login`, body);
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
}
