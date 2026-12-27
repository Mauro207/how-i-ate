import { Component, OnInit, signal, computed } from '@angular/core';
import { RestaurantService, Restaurant } from '../../services/restaurant.service';
import { AuthService } from '../../services/auth.service';
import { NavigationComponent } from '../navigation/navigation.component';
import { RankingWidgetComponent } from '../ranking-widget/ranking-widget.component'; 
import { Title } from '@angular/platform-browser';
import { InviteComponent } from '../invite/invite.component';
import { RecentPlacesComponent } from '../recent-places/recent-places.component';
import { readHomeCache, writeHomeCache } from '../../services/home-cache';

import { NotificationPromptComponent } from '../notification-prompt/notification-prompt.component';

@Component({
  selector: 'app-restaurants',
  standalone: true,
  imports: [NavigationComponent, RankingWidgetComponent, InviteComponent, RecentPlacesComponent, NotificationPromptComponent],
  templateUrl: './restaurants.component.html',
  styleUrl: './restaurants.component.css'
})
export class RestaurantsComponent implements OnInit {
  private readonly cached = readHomeCache<Restaurant[]>('recent');
  restaurants = signal<Restaurant[]>(this.cached ?? []);
  recentRestaurants = computed(() => {
    // Ordina per data di creazione decrescente e prendi gli ultimi 5
    return [...this.restaurants()]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);
  });
  loading = signal(!this.cached);
  error = signal('');
  private retryAttempted = false;

  constructor(
    public restaurantService: RestaurantService,
    public authService: AuthService,
    private title: Title
  ) {}

  ngOnInit(): void {
    this.loadRestaurants();
    this.title.setTitle('Dashboard - How I Ate');
  }

  loadRestaurants(): void {
    this.loading.set(!this.cached);
    this.error.set('');
    this.restaurantService.getRestaurants().subscribe({
      next: (restaurants) => {
        this.restaurants.set(restaurants);
        this.loading.set(false);
        this.retryAttempted = false;
        // In cache solo i campi mostrati in home (nessun dato degli utenti)
        writeHomeCache(
          'recent',
          this.recentRestaurants().map(({ _id, name, address, cuisine, createdAt }) => ({
            _id, name, address, cuisine, createdAt
          }))
        );
      },
      error: (err) => {
        if (!this.retryAttempted && err.status === 0) {
          this.retryAttempted = true;
          setTimeout(() => this.loadRestaurants(), 2000);
        } else if (this.cached) {
          this.loading.set(false);
          this.retryAttempted = false;
        } else {
          this.error.set(this.httpErrorMessage(err, 'Caricamento dei luoghi fallito'));
          this.loading.set(false);
          this.retryAttempted = false;
        }
      }
    });
  }

  canCreateRestaurant(): boolean {
    const user = this.authService.currentUser();
    return user?.role === 'admin' || user?.role === 'superadmin';
  }

  logout(): void {
    this.authService.logout();
  }

  private httpErrorMessage(err: any, context: string): string {
    if (err.status === 0) {
      return `${context}: impossibile raggiungere il server. Verifica la connessione e riprova.`;
    }
    if (err.status === 401) {
      return `${context}: sessione scaduta. Effettua nuovamente l'accesso.`;
    }
    if (err.status === 403) {
      return `${context}: accesso non autorizzato.`;
    }
    if (err.status === 404) {
      return `${context}: risorsa non trovata.`;
    }
    if (err.status === 429) {
      return `${context}: troppe richieste. Attendi qualche secondo e riprova.`;
    }
    if (err.status >= 500) {
      return `${context}: errore del server (${err.status}). Riprova più tardi.`;
    }
    return err.error?.message || `${context} (codice: ${err.status ?? 'nessuna risposta'}).`;
  }
}
