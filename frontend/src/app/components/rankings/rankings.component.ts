import { ChangeDetectionStrategy, Component, OnInit, computed, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { RestaurantService, RankingItem } from '../../services/restaurant.service';
import { readHomeCache, writeHomeCache } from '../../services/home-cache';
import { NavigationComponent } from '../navigation/navigation.component';
import { RankingBoardComponent } from '../ranking-board/ranking-board.component';

@Component({
  selector: 'app-rankings',
  standalone: true,
  imports: [NavigationComponent, RankingBoardComponent],
  templateUrl: './rankings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RankingsComponent implements OnInit {
  // La classifica già vista in home compare subito, poi viene aggiornata
  private readonly cached = readHomeCache<RankingItem[]>('rankings');
  rankings = signal<RankingItem[]>(this.cached ?? []);
  loading = signal(!this.cached);
  error = signal('');
  private retryAttempted = false;
  showFilters = signal(false);
  includedCuisines = signal<Set<string>>(new Set());

  availableCuisines = computed(() =>
    [...new Set(this.rankings().flatMap((r) => (r.cuisine ? [r.cuisine] : [])))].sort()
  );

  filtered = computed(() => {
    const included = this.includedCuisines();
    return included.size === 0
      ? this.rankings()
      : this.rankings().filter((r) => !!r.cuisine && included.has(r.cuisine));
  });

  constructor(
    private restaurantService: RestaurantService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.restoreFiltersFromQueryParams();
    this.loadRankings();
  }

  loadRankings(): void {
    this.loading.set(!this.cached);
    this.error.set('');
    this.restaurantService.getGlobalRankings().subscribe({
      next: (response) => {
        this.rankings.set(response.rankings);
        writeHomeCache('rankings', response.rankings);
        this.loading.set(false);
        this.retryAttempted = false;
      },
      error: (err) => {
        if (!this.retryAttempted && err.status === 0) {
          this.retryAttempted = true;
          setTimeout(() => this.loadRankings(), 2000);
        } else {
          // Con dati in cache si continua a mostrare quelli
          if (!this.cached) this.error.set(this.httpErrorMessage(err, 'Caricamento della classifica fallito'));
          this.loading.set(false);
          this.retryAttempted = false;
        }
      }
    });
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
      return `${context}: nessuna classifica disponibile.`;
    }
    if (err.status === 429) {
      return `${context}: troppe richieste. Attendi qualche secondo e riprova.`;
    }
    if (err.status >= 500) {
      return `${context}: errore del server (${err.status}). Riprova più tardi.`;
    }
    return err.error?.message || `${context} (codice: ${err.status ?? 'nessuna risposta'}).`;
  }

  toggleFilters(): void {
    this.showFilters.set(!this.showFilters());
    this.persistFiltersToQueryParams();
  }

  toggleCuisine(cuisine: string): void {
    const included = new Set(this.includedCuisines());
    included.has(cuisine) ? included.delete(cuisine) : included.add(cuisine);
    this.includedCuisines.set(included);
    this.persistFiltersToQueryParams();
  }

  private restoreFiltersFromQueryParams(): void {
    const queryMap = this.route.snapshot.queryParamMap;
    const showFilters = queryMap.get('filters') === '1';
    const cuisinesParam = queryMap.get('cuisines') || '';
    const cuisines = cuisinesParam
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    this.showFilters.set(showFilters);
    this.includedCuisines.set(new Set(cuisines));
  }

  private persistFiltersToQueryParams(): void {
    const cuisines = Array.from(this.includedCuisines()).sort();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        filters: this.showFilters() ? '1' : null,
        cuisines: cuisines.length > 0 ? cuisines.join(',') : null
      },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }
}
