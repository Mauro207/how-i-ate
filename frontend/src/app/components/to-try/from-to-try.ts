import { inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { RestaurantSearchResult } from '../../services/restaurant.service';
import { ToTryItem, ToTryService } from '../../services/to-try.service';

/**
 * Creazione o suggerimento aperti da una voce "Da provare" (?toTry=id):
 * precompila i campi e collega la voce al risultato. Va chiamata nel costruttore.
 */
export function fromToTry(prefill: (item: ToTryItem) => void) {
  const id = inject(ActivatedRoute).snapshot.queryParamMap.get('toTry');
  const toTry = inject(ToTryService);
  const router = inject(Router);
  const error = signal('');

  if (id) {
    const apply = (items: ToTryItem[] | null) => {
      const item = items?.find((current) => current._id === id);
      if (item) prefill(item);
    };
    if (toTry.items()) {
      apply(toTry.items());
    } else {
      toTry.load().subscribe({ next: apply, error: () => undefined });
    }
  }

  return {
    id,
    error: error.asReadonly(),
    link(data: { restaurantId?: string; suggestionId?: string }, then: () => void): void {
      if (!id) return then();
      // Il luogo è già salvato: se il collegamento fallisce si prosegue comunque
      toTry.update(id, data).subscribe({ next: then, error: then });
    },
    /** Il luogo c'era già: la voce lo usa e si torna alla lista */
    pick(place: RestaurantSearchResult): void {
      if (!id) return;
      error.set('');
      toTry.update(id, { restaurantId: place._id }).subscribe({
        next: () => router.navigate(['/to-try']),
        error: (err) => error.set(err.error?.message || 'Collegamento fallito, riprova.')
      });
    }
  };
}
