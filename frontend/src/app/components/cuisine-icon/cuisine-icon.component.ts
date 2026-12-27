import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

// L'ordine conta: vince la prima parola trovata nella categoria
const ICONS: ReadonlyArray<readonly [string, string]> = [
  ['pizzeria', 'pizza'],
  ['enoteca', 'wine'],
  ['sushi', 'sushi'],
  ['paninoteca', 'burger'],
  ['bar', 'coffee'],
  ['gelateria', 'icecream'],
  ['gelaterie', 'icecream'],
  ['pasticceria', 'pastry'],
  ['pasticcerie', 'pastry'],
  ['dessert', 'dessert']
];

export function cuisineIcon(cuisine?: string): string {
  const value = (cuisine || '').toLowerCase();
  return ICONS.find(([word]) => value.includes(word))?.[1] ?? 'generic';
}

@Component({
  selector: 'app-cuisine-icon',
  standalone: true,
  templateUrl: './cuisine-icon.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', 'aria-hidden': 'true' }
})
export class CuisineIconComponent {
  readonly cuisine = input<string>();
  readonly icon = computed(() => cuisineIcon(this.cuisine()));
}
