import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Restaurant } from '../../services/restaurant.service';
import { CuisineIconComponent, cuisineIcon } from '../cuisine-icon/cuisine-icon.component';
import { ScrollingTitleComponent } from '../scrolling-title/scrolling-title.component';

// Forma e colore dell'icona dipendono dalla categoria
const STYLES: Record<string, string> = {
  pizza: 'shape-cookie tone-warm',
  burger: 'shape-cookie tone-warm',
  wine: 'shape-flower tone-rose',
  dessert: 'shape-flower tone-rose',
  icecream: 'shape-flower tone-rose',
  pastry: 'shape-flower tone-rose',
  sushi: 'shape-clover tone-violet',
  coffee: 'shape-clover tone-warm'
};

@Component({
  selector: 'app-recent-places',
  standalone: true,
  imports: [RouterLink, CuisineIconComponent, ScrollingTitleComponent],
  templateUrl: './recent-places.component.html',
  styleUrl: './recent-places.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RecentPlacesComponent {
  readonly restaurants = input.required<Restaurant[]>();
  readonly loading = input(false);
  readonly failed = input(false);
  readonly canCreate = input(false);

  readonly places = computed(() =>
    this.restaurants().map((place) => ({
      ...place,
      style: STYLES[cuisineIcon(place.cuisine)] ?? 'shape-cookie tone-violet'
    }))
  );
}
