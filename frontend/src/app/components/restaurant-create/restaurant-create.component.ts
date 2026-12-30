import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RestaurantService } from '../../services/restaurant.service';
import { AuthService } from '../../services/auth.service';
import { SuggestionsBadgeService } from '../../services/suggestions-badge.service';
import { fromToTry } from '../to-try/from-to-try';
import { NavigationComponent } from '../navigation/navigation.component';
import { PlaceDetailsComponent } from '../place-form/place-details.component';
import { PlaceNameStepComponent } from '../place-form/place-name-step.component';
import { StepProgressComponent } from '../place-form/step-progress.component';
import { stepSlide } from '../../utils/step-slide';

@Component({
  selector: 'app-restaurant-create',
  standalone: true,
  imports: [RouterLink, NavigationComponent, PlaceDetailsComponent, PlaceNameStepComponent, StepProgressComponent],
  templateUrl: './restaurant-create.component.html',
  styleUrls: ['../../styles/m3-form.css', '../../styles/m3-flow.css', './restaurant-create.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantCreateComponent implements OnInit {
  name = signal('');
  description = signal('');
  address = signal('');
  cuisine = signal('');
  coverImageUrl = signal('');
  googleMapsUrl = signal('');
  instagramUrl = signal('');
  isEditMode = signal(false);
  editingRestaurantId = signal<string | null>(null);
  error = signal('');
  loading = signal(false);
  step = signal(0);
  readonly slideFrom = stepSlide(this.step);
  /** Vero dal primo passaggio superato, anche se poi si torna indietro */
  started = signal(false);
  coverFailed = signal(false);
  readonly steps = ['Nome', 'Dettagli', 'Link'];
  readonly origin = fromToTry((item) => {
    this.name.set(item.name);
    this.address.set(item.address);
    this.googleMapsUrl.set(item.googleMapsUrl);
  });

  constructor(
    private route: ActivatedRoute,
    private restaurantService: RestaurantService,
    private authService: AuthService,
    private suggestionsBadgeService: SuggestionsBadgeService,
    private router: Router
  ) {}

  ngOnInit(): void {
    if (this.canManageSuggestions()) {
      this.suggestionsBadgeService.refreshPendingCount();
    }

    const restaurantId = this.route.snapshot.paramMap.get('id');
    if (!restaurantId) {
      return;
    }

    this.isEditMode.set(true);
    this.editingRestaurantId.set(restaurantId);
    this.loadRestaurantForEdit(restaurantId);
  }

  loadRestaurantForEdit(id: string): void {
    this.loading.set(true);
    this.error.set('');

    this.restaurantService.getRestaurant(id).subscribe({
      next: (response) => {
        const restaurant = response.restaurant;
        this.name.set(restaurant.name || '');
        this.description.set(restaurant.description || '');
        this.address.set(restaurant.address || '');
        this.cuisine.set(restaurant.cuisine || '');
        this.coverImageUrl.set(restaurant.coverImageUrl || '');
        this.googleMapsUrl.set(restaurant.googleMapsUrl || '');
        this.instagramUrl.set(restaurant.instagramUrl || '');
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.error?.message || 'Caricamento del luogo fallito.');
      }
    });
  }

  goTo(step: number): void {
    this.step.set(Math.max(0, Math.min(step, this.steps.length - 1)));
    if (step > 0) this.started.set(true);
    this.error.set('');
    window.scrollTo({ top: 0 });
  }

  setCoverUrl(value: string): void {
    this.coverImageUrl.set(value);
    this.coverFailed.set(false);
  }

  onSubmit(): void {
    if (!this.name().trim()) {
      this.goTo(0);
      this.error.set('Il nome del luogo è obbligatorio.');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    const trimmedName = this.name().trim();
    const trimmedDescription = this.description().trim();
    const trimmedAddress = this.address().trim();
    const trimmedCuisine = this.cuisine().trim();
    const trimmedCoverImageUrl = this.coverImageUrl().trim();
    const trimmedGoogleMapsUrl = this.googleMapsUrl().trim();
    const trimmedInstagramUrl = this.instagramUrl().trim();

    const data = {
      name: trimmedName,
      description: this.isEditMode() ? trimmedDescription : (trimmedDescription || undefined),
      address: this.isEditMode() ? trimmedAddress : (trimmedAddress || undefined),
      cuisine: this.isEditMode() ? trimmedCuisine : (trimmedCuisine || undefined),
      coverImageUrl: this.isEditMode() ? trimmedCoverImageUrl : (trimmedCoverImageUrl || undefined),
      googleMapsUrl: this.isEditMode() ? trimmedGoogleMapsUrl : (trimmedGoogleMapsUrl || undefined),
      instagramUrl: this.isEditMode() ? trimmedInstagramUrl : (trimmedInstagramUrl || undefined)
    };

    if (this.isEditMode()) {
      const restaurantId = this.editingRestaurantId();
      if (!restaurantId) {
        this.loading.set(false);
        this.error.set('ID del luogo non valido.');
        return;
      }

      this.restaurantService.updateRestaurant(restaurantId, data).subscribe({
        next: (response) => {
          this.router.navigate(['/restaurants', response.restaurant._id]);
        },
        error: (err) => {
          this.loading.set(false);
          this.error.set(err.error?.message || 'Aggiornamento del luogo fallito. Per favore riprova.');
        }
      });
      return;
    }

    this.restaurantService.createRestaurant(data).subscribe({
      next: (response) => {
        const id = response.restaurant._id;
        this.origin.link({ restaurantId: id }, () => this.router.navigate(['/restaurants', id]));
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.error?.message || 'Creazione del luogo fallita. Per favore riprova.');
      }
    });
  }

  getTitle(): string {
    return this.isEditMode() ? 'Modifica luogo' : 'Aggiungi luogo';
  }

  getSubmitLabel(): string {
    return this.isEditMode() ? 'Aggiorna luogo' : 'Crea luogo';
  }

  getLoadingLabel(): string {
    return this.isEditMode() ? 'Aggiornamento in corso...' : 'Creazione in corso...';
  }

  getCancelRoute(): string[] {
    const restaurantId = this.editingRestaurantId();
    if (this.origin.id) return ['/to-try'];
    return this.isEditMode() && restaurantId ? ['/restaurants', restaurantId] : ['/restaurants'];
  }

  canManageSuggestions(): boolean {
    const role = this.authService.currentUser()?.role;
    return role === 'admin' || role === 'superadmin';
  }

  pendingSuggestionsCount(): number {
    return this.suggestionsBadgeService.pendingCount();
  }

  goToSuggestions(): void {
    this.router.navigate(['/suggestions']);
  }
}
