import { Routes } from '@angular/router';
import { AuthGuardService } from './services/authguard-service';
import { LegalComponent } from './legal-component/legal-component'
import { ProfileComponent } from './profile-component/profile-component';
import { ProfileEditComponent } from './profile-edit-component/profile-edit-component';
import { HomeComponent } from './home-component/home-component';
import { CurationsComponent } from './curations-component/curations-component';
import { DiscoverComponent } from './discover-component/discover-component';
import { LogComponent } from './log-component/log-component';
import { ChangelogComponent } from './changelog-component/changelog-component';
import { DocsComponent } from './docs-component/docs-component';
import { AboutComponent } from './about-component/about-component';
import { LogEntryComponent } from './log-entry-component/log-entry-component';
import { ArtistComponent } from './artist-component/artist-component';
import { ListComponent } from './list-component/list-component';
import { ListEntryComponent } from './list-entry-component/list-entry-component';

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
        title: 'Docs ★ ENCORE',
        component: DocsComponent
    },
    {
        path: 'about',
        title: 'About ★ ENCORE',
        component: AboutComponent
    },
    {
        path: 'user/:username',
        title: 'User ★ ENCORE',
        component: ProfileComponent
    },
    {
        path: 'user/:username/edit',
        title: 'Edit User ★ ENCORE',
        component: ProfileEditComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: 'artist/deezer/:deezer_id',
        title: 'Artist ★ ENCORE',
        component: ArtistComponent
    },
    {
        path: 'artist/:artistname',
        title: 'Artist ★ ENCORE',
        component: ArtistComponent
    },
    {
        path: 'log/new',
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
        path: 'log/:id/edit',
        title: 'Edit Log ★ ENCORE',
        component: LogComponent,
        canActivate: [AuthGuardService],
    },
    {
        path: 'curations',
        title: 'Curations ★ ENCORE',
        component: CurationsComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: 'list/new',
        title: 'List ★ ENCORE',
        component: ListComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: 'list/:id',
        title: 'Show List ★ ENCORE',
        component: ListEntryComponent
    },
    {
        path: 'list/:id/edit',
        title: 'Edit List ★ ENCORE',
        component: ListComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: 'discover',
        title: 'Discover ★ ENCORE',
        component: DiscoverComponent,
        canActivate: [AuthGuardService]
    },
    {
        path: '**',
        redirectTo: '',
    }
];