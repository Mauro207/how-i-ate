import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { superadminGuard } from './guards/superadmin.guard';
import { adminGuard } from './guards/admin.guard';
import { guestGuard } from './guards/guest.guard';


// Ogni pagina è un file separato, scaricato quando serve (e poi in background)
export const routes: Routes = [
  { path: '', redirectTo: '/restaurants', pathMatch: 'full' },
  { path: 'login', loadComponent: () => import('./components/login/login.component').then((m) => m.LoginComponent), canActivate: [guestGuard] },
  { path: 'register', loadComponent: () => import('./components/register/register.component').then((m) => m.RegisterComponent), canActivate: [guestGuard] },
  { path: 'restaurants', loadComponent: () => import('./components/restaurants/restaurants.component').then((m) => m.RestaurantsComponent), canActivate: [authGuard] },
  { path: 'restaurants/create', loadComponent: () => import('./components/restaurant-create/restaurant-create.component').then((m) => m.RestaurantCreateComponent), canActivate: [authGuard, adminGuard] },
  { path: 'restaurants/:id/edit', loadComponent: () => import('./components/restaurant-create/restaurant-create.component').then((m) => m.RestaurantCreateComponent), canActivate: [authGuard, adminGuard] },
  { path: 'restaurants/suggest', loadComponent: () => import('./components/suggest-place/suggest-place.component').then((m) => m.SuggestPlaceComponent), canActivate: [authGuard] },
  { path: 'restaurants/:id', loadComponent: () => import('./components/restaurant-detail/restaurant-detail.component').then((m) => m.RestaurantDetailComponent), canActivate: [authGuard] },
  { path: 'rankings', loadComponent: () => import('./components/rankings/rankings.component').then((m) => m.RankingsComponent), canActivate: [authGuard] },
  { path: 'to-try', loadComponent: () => import('./components/to-try/to-try.component').then((m) => m.ToTryComponent), canActivate: [authGuard] },
  { path: 'search', loadComponent: () => import('./components/search/search.component').then((m) => m.SearchComponent), canActivate: [authGuard] },
  { path: 'settings', loadComponent: () => import('./components/settings/settings.component').then((m) => m.SettingsComponent), canActivate: [authGuard] },
  { path: 'updates', loadComponent: () => import('./components/updates/updates.component').then((m) => m.UpdatesComponent), canActivate: [authGuard] },

  { path: 'profile/:userId', loadComponent: () => import('./components/user-profile/user-profile.component').then((m) => m.UserProfileComponent), canActivate: [authGuard] },
  { path: 'profile/:userId/:username', loadComponent: () => import('./components/user-profile/user-profile.component').then((m) => m.UserProfileComponent), canActivate: [authGuard] },

  // Nuova rotta canonical (solo userId)
  { path: 'user-rankings/:userId', loadComponent: () => import('./components/user-rankings/user-rankings.component').then((m) => m.UserRankingsComponent), canActivate: [authGuard] },

  // Rotta legacy/compat (userId + username)
  { path: 'user-rankings/:userId/:username', loadComponent: () => import('./components/user-rankings/user-rankings.component').then((m) => m.UserRankingsComponent), canActivate: [authGuard] },

  { path: 'users', loadComponent: () => import('./components/users/users.component').then((m) => m.UsersComponent), canActivate: [authGuard, superadminGuard] },
  { path: 'suggestions', loadComponent: () => import('./components/suggestions/suggestions.component').then((m) => m.SuggestionsComponent), canActivate: [authGuard, adminGuard] },
  { path: '**', redirectTo: '/login' }
];
