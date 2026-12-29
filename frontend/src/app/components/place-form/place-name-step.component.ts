import { ChangeDetectionStrategy, Component, inject, input, model, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { GooglePlaceSuggestion, RestaurantSearchResult, RestaurantService } from '../../services/restaurant.service';

/** Nome del luogo, con controllo dei duplicati e suggerimenti da Google Maps. */
@Component({
  selector: 'app-place-name-step',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './place-name-step.component.html',
  styleUrls: ['../../styles/m3-form.css', './place-name-step.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlaceNameStepComponent {
  readonly name = model.required<string>();
  readonly address = model.required<string>();
  readonly googleMapsUrl = model.required<string>();
  readonly disabled = input(false);
  /** In modifica il luogo esiste già: niente controlli */
  readonly lookup = input(true);
  /** Il luogo già presente si sceglie, invece di aprirne la scheda */
  readonly pickExisting = input(false);
  readonly picked = output<RestaurantSearchResult>();
  /** Si può passare al passaggio successivo */
  readonly advance = output<void>();

  private readonly restaurantService = inject(RestaurantService);
  private checkedName = '';
  private waitingToAdvance = false;

  readonly similar = signal<RestaurantSearchResult[]>([]);
  readonly places = signal<GooglePlaceSuggestion[]>([]);
  readonly checking = signal(false);
  readonly loadingPlaces = signal(false);
  readonly placesError = signal('');

  /** Chiamato dal pulsante "Avanti": prima di proseguire fa vedere eventuali risultati */
  requestAdvance(): void {
    if (!this.name().trim()) return;
    if (this.lookup() && this.name().trim() !== this.checkedName) {
      this.waitingToAdvance = true;
      this.check();
    } else if (this.checking() || this.loadingPlaces()) {
      this.waitingToAdvance = true;
    } else {
      this.advance.emit();
    }
  }

  check(): void {
    const query = this.name().trim();
    if (!this.lookup() || query === this.checkedName) return;

    this.checkedName = query;
    this.similar.set([]);
    this.places.set([]);
    this.placesError.set('');
    if (query.length < 2) {
      this.finish();
      return;
    }

    this.checking.set(true);
    this.restaurantService.searchRestaurants(query).subscribe({
      next: ({ restaurants }) => {
        if (query !== this.checkedName) return;
        this.checking.set(false);
        this.similar.set(restaurants);
        if (restaurants.length > 0) {
          this.finish();
        } else {
          this.loadPlaces(query);
        }
      },
      error: () => {
        if (query !== this.checkedName) return;
        this.checking.set(false);
        this.finish();
      }
    });
  }

  dismissSimilar(): void {
    this.similar.set([]);
  }

  select(suggestion: GooglePlaceSuggestion): void {
    this.loadingPlaces.set(true);
    this.placesError.set('');
    this.restaurantService.getGooglePlaceDetails(suggestion.placeId).subscribe({
      next: (place) => {
        const name = place.name?.trim() || suggestion.mainText;
        this.checkedName = name;
        this.name.set(name);
        if (place.city?.trim()) this.address.set(place.city.trim());
        if (place.mapsUrl?.trim()) this.googleMapsUrl.set(place.mapsUrl.trim());
        this.places.set([]);
        this.loadingPlaces.set(false);
      },
      error: () => {
        this.placesError.set('Impossibile recuperare i dettagli del luogo da Google Maps.');
        this.loadingPlaces.set(false);
      }
    });
  }

  private loadPlaces(query: string): void {
    this.loadingPlaces.set(true);
    this.restaurantService.getGooglePlaceSuggestions(query).subscribe({
      next: (response) => {
        if (query !== this.checkedName) return;
        this.places.set(response.suggestions || []);
        this.loadingPlaces.set(false);
        this.finish();
      },
      error: () => {
        if (query !== this.checkedName) return;
        this.loadingPlaces.set(false);
        this.finish();
      }
    });
  }

  private finish(): void {
    if (!this.waitingToAdvance) return;
    this.waitingToAdvance = false;
    if (this.similar().length === 0 && this.places().length === 0) {
      this.advance.emit();
    }
  }
}
