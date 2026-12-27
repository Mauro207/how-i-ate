import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatRating } from '../../utils/rating.utils';
import { ScrollingTitleComponent } from '../scrolling-title/scrolling-title.component';

export interface RankingEntry {
  restaurantId: string;
  restaurantName: string;
  cuisine?: string;
  averageRating: number;
  reviewCount?: number;
}

/** Classifica completa (generale o di un utente): intestazione, filtri, podio ed elenco. */
@Component({
  selector: 'app-ranking-board',
  standalone: true,
  imports: [RouterLink, ScrollingTitleComponent],
  templateUrl: './ranking-board.component.html',
  styleUrls: ['../../styles/m3-page.css', './ranking-board.component.css', '../../styles/podium.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RankingBoardComponent {
  readonly heading = input.required<string>();
  readonly items = input.required<readonly RankingEntry[]>();
  readonly loading = input(false);
  readonly error = input('');
  readonly canRetry = input(false);
  readonly emptyText = input.required<string>();
  readonly cuisines = input<readonly string[]>([]);
  readonly included = input<ReadonlySet<string>>(new Set());
  readonly showFilters = input(false);

  readonly toggleFilters = output<void>();
  readonly toggleCuisine = output<string>();
  readonly retry = output<void>();

  readonly podium = computed(() => this.items().slice(0, 3));
  readonly others = computed(() => this.items().slice(3));
  readonly formatRating = formatRating;
}
