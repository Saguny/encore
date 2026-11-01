import { Service } from '@angular/core';

export type User = {
    username: string
};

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
