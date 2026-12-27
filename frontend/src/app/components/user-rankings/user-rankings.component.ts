import { ChangeDetectionStrategy, Component, OnInit, OnDestroy, computed, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { RestaurantService, UserRankingItem } from '../../services/restaurant.service';
import { NavigationComponent } from '../navigation/navigation.component';
import { RankingBoardComponent } from '../ranking-board/ranking-board.component';

@Component({
  selector: 'app-user-rankings',
  standalone: true,
  imports: [NavigationComponent, RankingBoardComponent],
  templateUrl: './user-rankings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UserRankingsComponent implements OnInit, OnDestroy {
  allRankings = signal<UserRankingItem[]>([]);
  loading = signal(true);
  error = signal('');
  userId = signal('');
  username = signal('');
  showFilters = signal(false);
  includedCuisines = signal<Set<string>>(new Set());

  availableCuisines = computed(() =>
    [...new Set(this.allRankings().flatMap((r) => (r.cuisine ? [r.cuisine] : [])))].sort()
  );

  rankings = computed(() => {
    const included = this.includedCuisines();
    return included.size === 0
      ? this.allRankings()
      : this.allRankings().filter((r) => !!r.cuisine && included.has(r.cuisine));
  });
  private readonly DEFAULT_USERNAME = 'Utente';
  private routeSubscription?: Subscription;

  constructor(
    private restaurantService: RestaurantService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe(params => {
      this.restoreFiltersFromQueryParams();

      const userId =
        params.get('userId') ||
        this.route.snapshot.queryParamMap.get('userId');

      // Nota: sulla rotta canonical /user-rankings/:userId NON esiste :username
      // quindi qui può arrivare solo via rotta legacy o querystring.
      const username =
        params.get('username') ||
        this.route.snapshot.queryParamMap.get('username') ||
        this.DEFAULT_USERNAME;

      if (userId) {
        this.userId.set(userId);
        this.username.set(username);
        this.loadUserRankings(userId);
      }
    });
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();
  }

  loadUserRankings(userId: string): void {
    this.loading.set(true);
    this.error.set('');
    this.allRankings.set([]);
    this.restaurantService.getUserRankings(userId).subscribe({
      next: (response) => {
        this.allRankings.set(response.rankings);
        this.loading.set(false);
      },
      error: (err) => {
        const errorMsg = err.status === 404 
          ? 'Utente non trovato' 
          : 'Errore nel caricamento delle recensioni dell\'utente';
        this.error.set(errorMsg);
        this.loading.set(false);
      }
    });
  }

  toggleFilters(): void {
    this.showFilters.set(!this.showFilters());
    this.persistFiltersToQueryParams();
  }

  toggleCuisine(cuisine: string): void {
    const included = new Set(this.includedCuisines());
    if (included.has(cuisine)) {
      included.delete(cuisine);
    } else {
      included.add(cuisine);
    }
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
