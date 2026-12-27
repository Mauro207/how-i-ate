import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, switchMap, tap } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { NavigationComponent } from '../navigation/navigation.component';
import { RestaurantService, Restaurant, RestaurantSearchResult } from '../../services/restaurant.service';
import { AuthService, UserSearchResult } from '../../services/auth.service';
import { CuisineIconComponent } from '../cuisine-icon/cuisine-icon.component';
import { ScrollingTitleComponent } from '../scrolling-title/scrolling-title.component';

interface SearchResultItem {
  type: 'restaurant' | 'user';
  id: string;
  title: string;
  subtitle?: string;
  cuisine?: string;
  link: string[];
}

@Component({
  selector: 'app-search',
  standalone: true,
  imports: [RouterLink, NavigationComponent, CuisineIconComponent, ScrollingTitleComponent],
  templateUrl: './search.component.html',
  styleUrls: ['../../styles/m3-page.css', './search.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SearchComponent implements OnInit {
  query = signal('');
  loading = signal(false);
  searchResults = signal<SearchResultItem[]>([]);
  randomRestaurants = signal<Restaurant[]>([]);
  totalRestaurants = signal(0);
  loadingDefaults = signal(true);
  readonly tones = ['violet', 'warm', 'rose'];

  private readonly queryInput$ = new Subject<string>();
  private readonly restaurantService = inject(RestaurantService);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  hasQuery = computed(() => this.query().trim().length > 0);

  ngOnInit(): void {
    this.loadDefaultSections();

    this.queryInput$
      .pipe(
        map(value => value.trim()),
        tap(value => {
          this.query.set(value);
          if (!value) {
            this.searchResults.set([]);
            this.loading.set(false);
          }
        }),
        debounceTime(250),
        distinctUntilChanged(),
        switchMap(value => {
          if (!value) {
            return of([] as SearchResultItem[]);
          }

          this.loading.set(true);

          return forkJoin({
            restaurants: this.restaurantService
              .searchRestaurants(value)
              .pipe(catchError(() => of({ count: 0, restaurants: [] as RestaurantSearchResult[] }))),
            users: this.authService
              .searchUsers(value)
              .pipe(catchError(() => of({ count: 0, users: [] as UserSearchResult[] })))
          }).pipe(
            map(({ restaurants, users }) => {
              const restaurantItems: SearchResultItem[] = restaurants.restaurants.map(r => ({
                type: 'restaurant',
                id: r._id,
                title: r.name,
                subtitle: [r.cuisine, r.address].filter(Boolean).join(' • ') || undefined,
                cuisine: r.cuisine,
                link: ['/restaurants', r._id]
              }));

              const userItems: SearchResultItem[] = users.users.map(u => ({
                type: 'user',
                id: u._id,
                title: u.displayName?.trim() ? u.displayName : u.username,
                subtitle: `@${u.username}`,
                link: ['/profile', u._id, u.username]
              }));

              return [...restaurantItems, ...userItems];
            }),
            tap(() => this.loading.set(false)),
            catchError(() => {
              this.loading.set(false);
              return of([] as SearchResultItem[]);
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(items => this.searchResults.set(items));
  }

  onQueryChange(event: Event): void {
    const value = (event.target as HTMLInputElement)?.value ?? '';
    this.queryInput$.next(value);
  }

  clear(): void {
    this.queryInput$.next('');
  }

  private loadDefaultSections(): void {
    this.restaurantService.getRestaurants().subscribe({
      next: restaurants => {
        this.totalRestaurants.set(restaurants.length);
        const shuffled = [...restaurants]
          .sort(() => Math.random() - 0.5)
          .slice(0, 5);
        this.randomRestaurants.set(shuffled);
        this.loadingDefaults.set(false);
      },
      error: () => {
        this.totalRestaurants.set(0);
        this.randomRestaurants.set([]);
        this.loadingDefaults.set(false);
      }
    });
  }
}
