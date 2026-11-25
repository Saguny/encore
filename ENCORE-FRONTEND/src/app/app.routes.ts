import { Routes } from '@angular/router';

import { HomeComponent } from './home-component/home-component';
import { LegalComponent } from './legal-component/legal-component'
import { ProfileComponent } from './profile-component/profile-component';
import { FeedComponent } from './feed-component/feed-component';
import { ListsComponent } from './lists-component/lists-component';
import { DiscoverComponent } from './discover-component/discover-component';
import { LogComponent } from './log-component/log-component';
import { AuthGuardService } from './services/authguard-service';
import { ChangelogComponent } from './changelog-component/changelog-component';
import { DocumentationComponent } from './documentation-component/documentation-component';
import { AboutComponent } from './about-component/about-component';
import { LogEntryComponent } from './log-entry-component/log-entry-component';

export const routes: Routes = [
    {
        path: '',
        title: 'Home ★ ENCORE',
        component: HomeComponent
    },
    {
        path: 'legal',
        title: 'Legal ★ ENCORE',
        component: LegalComponent
    },
    {
        path: 'changelog',
        title: 'Changelog ★ ENCORE',
        component: ChangelogComponent
    },
    {
        path: 'docs',
        title: 'Documentation ★ ENCORE',
        component: DocumentationComponent
    },
    {
        path: 'about',
        title: 'About ★ ENCORE',
        component: AboutComponent
    },
    {
        path: 'profile',
        title: 'Profile ★ ENCORE',
        component: ProfileComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: 'user/:username',
        title: 'User ★ ENCORE',
        component: ProfileComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: 'feed',
        title: 'Feed ★ ENCORE',
        component: FeedComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: 'lists',
        title: 'Lists ★ ENCORE',
        component: ListsComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: 'discover',
        title: 'Discover ★ ENCORE',
        component: DiscoverComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: 'log',
        title: 'Log ★ ENCORE',
        component: LogComponent,
        canActivate: [AuthGuardService],
    },
    {
        path: 'log/:id',
        title: 'Show Log ★ ENCORE',
        component: LogEntryComponent,
    },
    {
        path: '**',
        redirectTo: '',
        component: HomeComponent,
    }
];