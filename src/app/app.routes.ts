import { Routes } from '@angular/router';

import { HomeComponent } from './home/home';
import { accountGuard, accountPageGuard, adminGuard, arcadeGuard } from './guards/auth.guards';

export const routes: Routes = [
    {
        path: '',
        redirectTo: 'home',
        pathMatch: 'full'
    },
    {
        path: 'home',
        loadComponent: () => import('./home-portal/home-portal').then(m => m.HomePortalComponent),
        canActivate: [accountGuard]
    },
    {
        path: 'home-classic',
        component: HomeComponent,
        canActivate: [accountGuard]
    },
    {
        path: 'account',
        loadComponent: () => import('./account/account').then(m => m.AccountComponent),
        canActivate: [accountPageGuard]
    },
    {
        path: 'admin',
        loadComponent: () => import('./admin/admin').then(m => m.AdminComponent),
        canActivate: [accountGuard, adminGuard]
    },
    {
        path: 'blogs',
        loadComponent: () => import('./blogs/blogs').then(m => m.BlogsComponent),
        canActivate: [accountGuard]
    },
    {
        path: 'blogs/:category/:slug',
        loadComponent: () => import('./blogs/blogs').then(m => m.BlogsComponent),
        canActivate: [accountGuard]
    },
    {
        path: 'blogs/:category',
        loadComponent: () => import('./blogs/blogs').then(m => m.BlogsComponent),
        canActivate: [accountGuard]
    },
    {
        path: 'tutorials/:category/:slug',
        redirectTo: 'blogs/:category/:slug'
    },
    {
        path: 'tutorials/:category',
        redirectTo: 'blogs/:category'
    },
    {
        path: 'tutorials',
        redirectTo: 'blogs',
        pathMatch: 'full'
    },
    {
        path: 'diablo2/tutorials',
        redirectTo: 'blogs/diablo2'
    },
    {
        path: 'arcade/tutorials',
        redirectTo: 'blogs/arcade'
    },
    {
        path: 'warcraft3/tutorials',
        redirectTo: 'blogs/warcraft3'
    },
    {
        path: 'diablo2/blogs',
        redirectTo: 'blogs/diablo2'
    },
    {
        path: 'arcade/blogs',
        redirectTo: 'blogs/arcade'
    },
    {
        path: 'warcraft3/blogs',
        redirectTo: 'blogs/warcraft3'
    },
    {
        path: 'register/:type',
        loadComponent: () => import('./components/register.component/register.component').then(m => m.RegisterComponent),
        canActivate: [accountGuard]
    },
    {
        path: 'arcade/:system',
        loadComponent: () => import('./components/arcade/gamesystem.component/gamesystem.component').then(m => m.GamesystemComponent),
        canActivate: [arcadeGuard]
    },
    {
        path: 'arcade/:system/play',
        loadComponent: () => import('./components/arcade/player.component/player.component').then(m => m.PlayerComponent),
        canActivate: [arcadeGuard]
    },
    { path: '**', redirectTo: 'account' }
];