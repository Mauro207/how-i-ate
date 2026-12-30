import { Signal, linkedSignal } from '@angular/core';

/** Lato da cui entra il passaggio: da destra andando avanti, da sinistra tornando indietro. */
export function stepSlide(step: Signal<number>): Signal<string> {
  return linkedSignal<number, string>({
    source: step,
    computation: (current, previous) => (previous && current < previous.source ? '-40%' : '40%')
  });
}
