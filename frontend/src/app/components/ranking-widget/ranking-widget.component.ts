import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { RestaurantService, RankingItem } from '../../services/restaurant.service';
import { readHomeCache, writeHomeCache } from '../../services/home-cache';
import { ScrollingTitleComponent } from '../scrolling-title/scrolling-title.component';

@Component({
  selector: 'app-ranking-widget',
  standalone: true,
  imports: [RouterLink, ScrollingTitleComponent],
  templateUrl: './ranking-widget.component.html',
  styleUrl: './ranking-widget.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RankingWidgetComponent implements OnInit {
  private readonly restaurantService = inject(RestaurantService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly TOP_RANKINGS_COUNT = 5;
  private readonly cached = readHomeCache<RankingItem[]>('rankings');

  allRankings = signal<RankingItem[]>(this.cached ?? []);
  loading = signal(!this.cached);
  error = signal('');
  showFilters = signal(false);
  includedCuisines = signal<ReadonlySet<string>>(new Set());

  availableCuisines = computed(() =>
    [...new Set(this.allRankings().flatMap((r) => (r.cuisine ? [r.cuisine] : [])))].sort()
  );

  topRankings = computed(() => {
    const included = this.includedCuisines();
    const rankings = included.size
      ? this.allRankings().filter((r) => !!r.cuisine && included.has(r.cuisine))
      : this.allRankings();
    return rankings.slice(0, this.TOP_RANKINGS_COUNT);
  });

  leader = computed(() => this.topRankings().at(0));
  runnersUp = computed(() => this.topRankings().slice(1, 3));
  others = computed(() => this.topRankings().slice(3));

  ngOnInit(): void {
    this.loadRankings();
  }

  loadRankings(): void {
    this.restaurantService
      .getGlobalRankings()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ rankings }) => {
          this.allRankings.set(rankings);
          this.loading.set(false);
          writeHomeCache('rankings', rankings);
        },
        error: (err) => {
          // Con dati in cache si continua a mostrare quelli
          if (!this.cached) {
            this.error.set(
              err.status === 404
                ? 'Nessuna classifica disponibile'
                : 'Errore nel caricamento della classifica'
            );
          }
          this.loading.set(false);
        }
      });
  }

  formatRating(rating: number): string {
    const rounded = Math.round(rating * 4) / 4;
    const whole = Math.floor(rounded);
    const remainder = +(rounded - whole).toFixed(2);

    if (remainder === 0.25) return `${whole}+`;
    if (remainder === 0.75) return `${whole + 1}-`;

    return rounded.toFixed(1);
  }

  toggleFilters(): void {
    this.showFilters.update((open) => !open);
  }

  toggleCuisine(cuisine: string): void {
    this.includedCuisines.update((current) => {
      const next = new Set(current);
      if (!next.delete(cuisine)) {
        next.add(cuisine);
      }
      return next;
    });
  }
}
