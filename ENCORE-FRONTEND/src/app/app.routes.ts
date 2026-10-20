import { Routes } from '@angular/router';

import { HomeComponent } from './home-component/home-component';
import { GatewayComponent } from './gateway-component/gateway-component';

export const routes: Routes = [
    {
        path: '',
        component: HomeComponent
    },
    {
        path: 'login',
        component: GatewayComponent
    }
];