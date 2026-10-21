import { Routes } from '@angular/router';

import { HomeComponent } from './home-component/home-component';
import { GatewayComponent } from './gateway-component/gateway-component';
import { LegalComponent } from './legal-component/legal-component'
import { ProfileComponent } from './profile-component/profile-component';
import { FeedComponent } from './feed-component/feed-component';
import { ListsComponent } from './lists-component/lists-component';
import { DiscoverComponent } from './discover-component/discover-component';
import { LogComponent } from './log-component/log-component';

export const routes: Routes = [
    {
        path: '',
        title: 'Home | ENCORE',
        component: HomeComponent
    },
    {
        path: 'login',
        title: 'Login | ENCORE',
        component: GatewayComponent
    },
    {
        path: 'legal',
        title: 'Legal | ENCORE',
        component: LegalComponent
    },
    {
        path: 'profile',
        title: 'Profile | ENCORE',
        component: ProfileComponent
    },
    {
        path: 'feed',
        title: 'Feed | ENCORE',
        component: FeedComponent
    },
    {
        path: 'lists',
        title: 'Lists | ENCORE',
        component: ListsComponent
    },
    {
        path: 'discover',
        title: 'Discover | ENCORE',
        component: DiscoverComponent
    },
    {
        path: 'log',
        title: 'Log | NODE',
        component: LogComponent
    },
    {
        path: '**',
        redirectTo: '',
        component: HomeComponent
    }
];