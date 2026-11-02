import { Service } from '@angular/core';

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
