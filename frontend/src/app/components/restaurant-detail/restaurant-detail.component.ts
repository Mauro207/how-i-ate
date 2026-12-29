import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RestaurantService, Restaurant, Review } from '../../services/restaurant.service';
import { AuthService } from '../../services/auth.service';
import { NavigationComponent } from '../navigation/navigation.component';
import { CuisineIconComponent } from '../cuisine-icon/cuisine-icon.component';
import { ReviewFlowComponent } from '../review-flow/review-flow.component';
import { ToTryService } from '../../services/to-try.service';
import { formatRating } from '../../utils/rating.utils';

@Component({
  selector: 'app-restaurant-detail',
  standalone: true,
  imports: [RouterLink, NavigationComponent, CuisineIconComponent, ReviewFlowComponent],
  templateUrl: './restaurant-detail.component.html',
  styleUrls: ['./restaurant-detail.component.css', './cover-loader.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantDetailComponent implements OnInit {
  restaurant = signal<Restaurant | null>(null);
  reviews = signal<Review[]>([]);
  reviewsLoading = signal(true);
  reviewAccordionOpen = signal<Record<string, boolean>>({});
  reviewActionsMenuOpen = signal<Record<string, boolean>>({});
  coverImageLoadFailed = signal(false);
  // Si memorizza l'indirizzo, così cambiando luogo o copertina si riparte da zero
  private readonly loadedCover = signal('');
  private readonly revealedCover = signal('');
  coverReady = computed(() => this.loadedCover() === this.restaurant()?.coverImageUrl);
  coverRevealed = computed(() => this.revealedCover() === this.restaurant()?.coverImageUrl);
  loading = signal(true);
  error = signal('');
  reviewsError = signal('');
  private retryAttempted = false;
  private reviewsRetryAttempted = false;
  feedbackSummary = signal('');
  feedbackSummaryError = signal('');
  feedbackSummaryLoading = signal(false);
  
  /** Flow di recensione aperto (review null = nuova) */
  flow = signal<{ review: Review | null } | null>(null);
  hasCover = computed(() => !!this.restaurant()?.coverImageUrl && !this.coverImageLoadFailed());
  averageRating = computed(() => {
    const all = this.reviews();
    if (!all.length) return null;
    return all.reduce((sum, review) => sum + this.calculateAverageRating(review), 0) / all.length;
  });
  readonly formatRating = formatRating;

  deletingReviewId = signal<string | null>(null);
  deletingRestaurant = signal(false);

  private readonly toTry = inject(ToTryService);
  readonly toTryEntry = computed(() => this.toTry.items()?.find((item) => item.restaurantId === this.restaurant()?._id) ?? null);
  readonly toTryReady = computed(() => this.toTry.items() !== null);
  readonly toTrySaving = signal(false);
  readonly toTryError = signal('');

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private restaurantService: RestaurantService,
    public authService: AuthService
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      // Intestazione e recensioni già note compaiono subito, senza attesa
      this.restaurant.set(this.restaurantService.peekRestaurant(id));
      const reviews = this.restaurantService.peekReviews(id);
      if (reviews) {
        this.reviews.set(reviews);
      }
      this.loadRestaurant(id);
      this.loadReviews(id);
      this.toTry.load().subscribe({ error: () => undefined });
    }
  }

  toggleToTry(): void {
    const place = this.restaurant();
    if (!place || this.toTrySaving()) return;

    const entry = this.toTryEntry();
    const request: Observable<unknown> = entry ? this.toTry.remove(entry._id) : this.toTry.add({ restaurantId: place._id });
    this.toTrySaving.set(true);
    this.toTryError.set('');
    request.subscribe({
      next: () => this.toTrySaving.set(false),
      error: (err) => {
        this.toTrySaving.set(false);
        this.toTryError.set(err.error?.message || 'Lista non aggiornata, riprova.');
      }
    });
  }

  reloadRestaurant(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.loadRestaurant(id);
  }

  reloadReviews(): void {
    const id = this.restaurant()?._id ?? this.route.snapshot.paramMap.get('id');
    if (id) this.loadReviews(id);
  }

  loadRestaurant(id: string): void {
    this.loading.set(!this.restaurant());
    this.error.set('');
    this.restaurantService.getRestaurant(id).subscribe({
      next: (response) => {
        this.restaurant.set(response.restaurant);
        this.coverImageLoadFailed.set(false);
        this.loading.set(false);
        this.retryAttempted = false;
      },
      error: (err) => {
        if (!this.retryAttempted && err.status === 0) {
          this.retryAttempted = true;
          setTimeout(() => this.loadRestaurant(id), 2000);
        } else {
          this.error.set(this.httpErrorMessage(err, 'Caricamento del luogo fallito'));
          this.loading.set(false);
          this.retryAttempted = false;
        }
      }
    });
  }

  onCoverImageLoad(event: Event): void {
    const image = event.target as HTMLImageElement;
    const url = this.restaurant()?.coverImageUrl ?? '';
    // decode() evita che la foto compaia a strisce durante la comparsa
    image.decode().catch(() => undefined).then(() => this.loadedCover.set(url));
  }

  onCoverRevealed(): void {
    this.revealedCover.set(this.loadedCover());
  }

  onCoverImageError(): void {
    this.coverImageLoadFailed.set(true);
  }

  loadReviews(id: string): void {
    this.reviewsLoading.set(!this.restaurantService.peekReviews(id));
    this.reviewsError.set('');
    this.restaurantService.getRestaurantReviews(id).subscribe({
      next: (response) => {
        this.reviews.set(response.reviews);
        this.reviewsLoading.set(false);
        this.reviewsRetryAttempted = false;
      },
      error: (err) => {
        if (!this.reviewsRetryAttempted && err.status === 0) {
          this.reviewsRetryAttempted = true;
          setTimeout(() => this.loadReviews(id), 2000);
        } else {
          this.reviewsError.set(this.httpErrorMessage(err, 'Caricamento delle recensioni fallito'));
          this.reviewsLoading.set(false);
          this.reviewsRetryAttempted = false;
        }
      }
    });
  }

  summarizeFeedback(): void {
    const restaurantId = this.restaurant()?._id;
    if (!restaurantId) {
      return;
    }

    this.feedbackSummaryLoading.set(true);
    this.feedbackSummaryError.set('');

    this.restaurantService.summarizeRestaurantFeedback(restaurantId).subscribe({
      next: (response) => {
        this.feedbackSummary.set(response.summary);
        this.feedbackSummaryLoading.set(false);
      },
      error: (err) => {
        this.feedbackSummaryLoading.set(false);
        this.feedbackSummaryError.set(
          err?.name === 'TimeoutError'
            ? 'Gemini sta impiegando troppo tempo. Riprova tra poco.'
            : err?.error?.message || 'Riassunto feedback non disponibile al momento.'
        );
      }
    });
  }

  openReviewFlow(review: Review | null = null): void {
    if (review) {
      this.reviewActionsMenuOpen.update((open) => ({ ...open, [review._id]: false }));
    }
    this.flow.set({ review });
  }

  closeReviewFlow(): void {
    this.flow.set(null);
  }

  toggleReviewAccordion(reviewId: string): void {
    const current = this.reviewAccordionOpen();
    this.reviewAccordionOpen.set({
      ...current,
      [reviewId]: !current[reviewId]
    });
  }

  isReviewAccordionOpen(reviewId: string): boolean {
    return !!this.reviewAccordionOpen()[reviewId];
  }

  toggleReviewActionsMenu(reviewId: string): void {
    const current = this.reviewActionsMenuOpen();
    this.reviewActionsMenuOpen.set({
      ...current,
      [reviewId]: !current[reviewId]
    });
  }

  isReviewActionsMenuOpen(reviewId: string): boolean {
    return !!this.reviewActionsMenuOpen()[reviewId];
  }

  isAdminOrSuperadmin(): boolean {
    const user = this.authService.currentUser();
    return !!user && (user.role === 'admin' || user.role === 'superadmin');
  }

  isOwnReview(review: Review): boolean {
    const user = this.authService.currentUser();
    return !!user && review.user._id === user.id;
  }

  calculateAverageRating(review: Review): number {
    return (review.serviceRating + review.priceRating + review.menuRating) / 3;
  }

  formatReviewDate(value: string | Date): string {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const dayDiff = Math.round((today.getTime() - targetDay.getTime()) / 86400000);
    const time = date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

    if (dayDiff === 0) {
      return `Oggi, ${time}`;
    }
    if (dayDiff === 1) {
      return `Ieri, ${time}`;
    }
    if (dayDiff === 2) {
      return `L'altro ieri, ${time}`;
    }

    const pad2 = (n: number) => n.toString().padStart(2, '0');
    const dd = pad2(date.getDate());
    const mm = pad2(date.getMonth() + 1);
    const yy = pad2(date.getFullYear() % 100);
    const hh = pad2(date.getHours());
    const min = pad2(date.getMinutes());

    return `${dd}/${mm}/${yy}, ${hh}:${min}`;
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

  viewUserRankings(userId: string, username: string): void {
    this.router.navigate(['/profile', userId, username]);
  }

  canEditReview(review: Review): boolean {
    const user = this.authService.currentUser();
    if (!user) return false;
    return review.user._id === user.id || user.role === 'admin' || user.role === 'superadmin';
  }

  canDeleteReview(review: Review): boolean {
    return this.canEditReview(review);
  }

  deleteReview(reviewId: string): void {
    this.reviewActionsMenuOpen.set({
      ...this.reviewActionsMenuOpen(),
      [reviewId]: false
    });

    if (!confirm('Confermi di voler cancellare questa recensione?')) {
      return;
    }

    this.deletingReviewId.set(reviewId);

    this.restaurantService.deleteReview(reviewId).subscribe({
      next: () => {
        this.deletingReviewId.set(null);
        const restaurantId = this.restaurant()?._id;
        if (restaurantId) {
          this.loadReviews(restaurantId);
        }
      },
      error: (err) => {
        this.deletingReviewId.set(null);
        alert(err.error?.message || 'Cancellazione della recensione fallita');
      }
    });
  }

  breakdown(review: Review): { label: string; value: number }[] {
    return [
      { label: 'Servizio', value: review.serviceRating },
      { label: 'Prezzo', value: review.priceRating },
      { label: 'Menu', value: review.menuRating }
    ];
  }

  hasUserReviewed(): boolean {
    const user = this.authService.currentUser();
    if (!user) return false;
    return this.reviews().some(review => review.user._id === user.id);
  }

  canDeleteRestaurant(): boolean {
    const user = this.authService.currentUser();
    const restaurant = this.restaurant();
    if (!user || !restaurant) return false;
    
    const isCreator = restaurant.createdBy === user.id;
    const isAdminOrSuperadmin = user.role === 'admin' || user.role === 'superadmin';
    
    return isCreator || isAdminOrSuperadmin;
  }

  canEditRestaurant(): boolean {
    const user = this.authService.currentUser();
    if (!user) return false;

    return user.role === 'admin' || user.role === 'superadmin';
  }

  editRestaurant(): void {
    const restaurant = this.restaurant();
    if (!restaurant) return;

    this.router.navigate(['/restaurants', restaurant._id, 'edit']);
  }

  deleteRestaurant(): void {
    const restaurant = this.restaurant();
    if (!restaurant) return;

    if (!confirm(`Sei sicuro di voler eliminare "${restaurant.name}"? Questa azione non può essere annullata.`)) {
      return;
    }

    this.deletingRestaurant.set(true);

    this.restaurantService.deleteRestaurant(restaurant._id).subscribe({
      next: () => {
        this.router.navigate(['/restaurants']);
      },
      error: (err) => {
        this.deletingRestaurant.set(false);
        alert(err.error?.message || 'Cancellazione del ristorante fallita');
      }
    });
  }
}
