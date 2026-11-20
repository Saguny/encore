import { Service } from '@angular/core';

export type Location = {
    country: string;
    city: string;
    venue: string | null;
}

export type Ticket = {
    cost: number | null;
    tier: string | null;
}

export type MerchItem = {
    item: string | null;
    price: number | null;
}

@Service()
export class LogService {
    //hier alles was mit logs zu tun hat (post, get, update, delete) reinschreiben
}
