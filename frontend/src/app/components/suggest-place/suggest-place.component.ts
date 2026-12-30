import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { RestaurantService } from '../../services/restaurant.service';
import { formatRating } from '../../utils/rating.utils';
import { fromToTry } from '../to-try/from-to-try';
import { NavigationComponent } from '../navigation/navigation.component';
import { PlaceDetailsComponent } from '../place-form/place-details.component';
import { PlaceNameStepComponent } from '../place-form/place-name-step.component';
import { StepProgressComponent } from '../place-form/step-progress.component';
import { stepSlide } from '../../utils/step-slide';

@Component({
  selector: 'app-suggest-place',
  standalone: true,
  imports: [RouterLink, NavigationComponent, PlaceDetailsComponent, PlaceNameStepComponent, StepProgressComponent],
  templateUrl: './suggest-place.component.html',
  styleUrls: ['../../styles/m3-form.css', '../../styles/m3-flow.css', './suggest-place.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SuggestPlaceComponent {
  name = signal('');
  address = signal('');
  cuisine = signal('');
  googleMapsUrl = signal('');
  instagramUrl = signal('');
  error = signal('');
  loading = signal(false);
  success = signal(false);

  step = signal(0);
  readonly slideFrom = stepSlide(this.step);
  readonly origin = fromToTry((item) => {
    this.name.set(item.name);
    this.address.set(item.address);
    this.googleMapsUrl.set(item.googleMapsUrl);
  });
  readonly steps = ['Nome', 'Dettagli', 'Voti', 'Commento'];
  readonly RATING_VALUES = Array.from({ length: 10 }, (_, index) => index + 1);
  readonly formatRating = formatRating;

  // Campi recensione obbligatori
  serviceRating = signal(5);
  priceRating = signal(5);
  menuRating = signal(5);
  comment = signal('');
  average = computed(() => (this.serviceRating() + this.priceRating() + this.menuRating()) / 3);

  readonly criteria = [
    { label: 'Servizio', value: this.serviceRating, image: '/assets/review/service-3d.webp' },
    { label: 'Prezzo', value: this.priceRating, image: '/assets/review/value-3d.webp' },
    { label: 'Menu', value: this.menuRating, image: '/assets/review/menu-3d.webp' }
  ];

  constructor(private restaurantService: RestaurantService) {}

  goTo(step: number): void {
    this.step.set(Math.max(0, Math.min(step, this.steps.length - 1)));
    this.error.set('');
    window.scrollTo({ top: 0 });
  }

  private getSubmitErrorMessage(err: HttpErrorResponse): string {
    if (typeof err.error === 'string' && err.error.trim()) {
      return err.error;
    }

    if (err.error?.message) {
      return err.error.message;
    }

    if (err.status === 0) {
      return 'Connessione al server non disponibile. Verifica la rete e riprova.';
    }

    return 'Invio del suggerimento fallito. Per favore riprova.';
  }

  onSubmit(): void {
    if (!this.name().trim()) {
      this.goTo(0);
      this.error.set('Il nome del luogo è obbligatorio.');
      return;
    }
    if (this.comment().trim().length < 5) {
      this.goTo(3);
      this.error.set('Scrivi un commento di almeno 5 caratteri.');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    const data = {
      name: this.name().trim(),
      address: this.address().trim() || undefined,
      cuisine: this.cuisine().trim() || undefined,
      googleMapsUrl: this.googleMapsUrl().trim() || undefined,
      instagramUrl: this.instagramUrl().trim() || undefined,
      review: {
        serviceRating: this.serviceRating(),
        priceRating: this.priceRating(),
        menuRating: this.menuRating(),
        comment: this.comment().trim()
      }
    };

    this.restaurantService.createSuggestion(data).subscribe({
      next: ({ suggestion }) => {
        this.origin.link({ suggestionId: suggestion._id }, () => {
          this.loading.set(false);
          this.success.set(true);
        });
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(this.getSubmitErrorMessage(err));
      }
    });
  }
}
