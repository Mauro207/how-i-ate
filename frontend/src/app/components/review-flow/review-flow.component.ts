import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RestaurantService, Review } from '../../services/restaurant.service';
import { formatRating } from '../../utils/rating.utils';
import { stepSlide } from '../../utils/step-slide';

const DEFAULT_RATING = 5;

@Component({
  selector: 'app-review-flow',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './review-flow.component.html',
  styleUrl: './review-flow.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' }
})
export class ReviewFlowComponent implements OnInit {
  readonly restaurantId = input.required<string>();
  readonly restaurantName = input.required<string>();
  /** Recensione da modificare; null per crearne una nuova */
  readonly review = input<Review | null>(null);

  readonly closed = output<void>();
  readonly saved = output<void>();

  private readonly restaurantService = inject(RestaurantService);
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton');

  readonly RATING_VALUES = Array.from({ length: 10 }, (_, index) => index + 1);
  readonly COMMENT_MIN_LENGTH = 5;
  readonly COMMENT_MAX_LENGTH = 600;
  readonly REVIEW_STEPS = [
    {
      label: 'Servizio',
      image: '/assets/review/service-3d.webp',
      imageAlt: 'Emoji 3D di un cameriere sorridente',
      shape: 'shape-cookie'
    },
    {
      label: 'Prezzo',
      image: '/assets/review/value-3d.webp',
      imageAlt: 'Emoji 3D di una moneta sorridente',
      shape: 'shape-flower'
    },
    {
      label: 'Menu',
      image: '/assets/review/menu-3d.webp',
      imageAlt: 'Emoji 3D di una ciotola colorata',
      shape: 'shape-clover'
    },
    {
      label: 'Commento',
      image: '/assets/review/comment-3d.webp',
      imageAlt: 'Emoji 3D di un commento con matita e cuore',
      shape: 'shape-cookie'
    }
  ];

  readonly step = signal(0);
  readonly slideFrom = stepSlide(this.step);
  readonly ratings = signal([DEFAULT_RATING, DEFAULT_RATING, DEFAULT_RATING]);
  readonly comment = signal('');
  readonly submitting = signal(false);
  readonly error = signal('');
  readonly published = signal(false);

  readonly activeStep = computed(() => this.REVIEW_STEPS[this.step()]);
  readonly currentRating = computed(() => this.ratings()[this.step()] ?? DEFAULT_RATING);
  readonly average = computed(() => this.ratings().reduce((sum, value) => sum + value, 0) / 3);
  readonly commentLength = computed(() => this.comment().trim().length);
  readonly formatRating = formatRating;

  constructor() {
    // La pagina sotto non deve scorrere mentre il flow è aperto
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    inject(DestroyRef).onDestroy(() => (document.body.style.overflow = previousOverflow));

    afterNextRender(() => this.closeButton().nativeElement.focus({ preventScroll: true }));
  }

  ngOnInit(): void {
    const review = this.review();
    if (!review) return;

    const clamp = (value: number) => Math.min(10, Math.max(1, Math.round(value)));
    this.ratings.set(
      [review.serviceRating, review.priceRating, review.menuRating].map(clamp)
    );
    this.comment.set(review.comment);
  }

  close(): void {
    if (!this.submitting()) {
      this.closed.emit();
    }
  }

  back(): void {
    if (this.step() === 0) {
      this.close();
      return;
    }
    this.step.update((step) => step - 1);
    this.error.set('');
  }

  next(): void {
    if (this.step() < this.REVIEW_STEPS.length - 1) {
      this.step.update((step) => step + 1);
      this.error.set('');
    }
  }

  /** Si può tornare solo ai passaggi già visti */
  goTo(step: number): void {
    if (step >= 0 && step < this.step()) {
      this.step.set(step);
      this.error.set('');
    }
  }

  rate(value: number): void {
    const index = this.step();
    this.ratings.update((ratings) => ratings.map((old, i) => (i === index ? value : old)));
  }

  ratingDescription(value: number): string {
    if (value <= 2) return 'Da dimenticare';
    if (value <= 4) return 'Sotto le aspettative';
    if (value <= 6) return 'Nella media';
    if (value <= 8) return 'Molto buono';
    return 'Eccezionale';
  }

  submit(): void {
    const length = this.commentLength();
    if (length < this.COMMENT_MIN_LENGTH || length > this.COMMENT_MAX_LENGTH) {
      this.error.set(
        length === 0
          ? 'Per favore aggiungi un commento.'
          : `Il commento deve avere tra ${this.COMMENT_MIN_LENGTH} e ${this.COMMENT_MAX_LENGTH} caratteri.`
      );
      this.step.set(3);
      return;
    }

    const [serviceRating, priceRating, menuRating] = this.ratings();
    const data = { serviceRating, priceRating, menuRating, comment: this.comment() };
    const review = this.review();
    const request = review
      ? this.restaurantService.updateReview(review._id, data)
      : this.restaurantService.createReview(this.restaurantId(), data);

    this.submitting.set(true);
    this.error.set('');

    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.saved.emit();
        if (review) {
          this.closed.emit();
        } else {
          this.published.set(true);
        }
      },
      error: (err) => {
        this.submitting.set(false);
        this.error.set(
          err.error?.message ||
            (review ? 'Aggiornamento della recensione fallita' : 'Creazione della recensione fallita')
        );
      }
    });
  }
}
