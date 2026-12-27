import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { CuisineIconComponent } from '../cuisine-icon/cuisine-icon.component';

const CUISINES = ['Pizzeria', 'Ristorante', 'Pub', 'Paninoteca', 'Bar', 'Braceria', 'Enoteca', 'Sushi', 'Pasticceria', 'Gelateria'];

/** Tipo di luogo e indirizzo; eventuali altri campi vengono proiettati in coda. */
@Component({
  selector: 'app-place-details',
  standalone: true,
  imports: [CuisineIconComponent],
  templateUrl: './place-details.component.html',
  styleUrls: ['../../styles/m3-form.css', './place-details.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlaceDetailsComponent {
  readonly cuisine = model.required<string>();
  readonly address = model.required<string>();
  readonly disabled = input(false);

  // Un tipo salvato ma non in elenco resta visibile e selezionato
  readonly options = computed(() => {
    const current = this.cuisine();
    return current && !CUISINES.includes(current) ? [...CUISINES, current] : CUISINES;
  });

  toggle(cuisine: string): void {
    this.cuisine.set(this.cuisine() === cuisine ? '' : cuisine);
  }
}
