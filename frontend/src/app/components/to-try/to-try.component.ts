import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { RestaurantSearchResult } from '../../services/restaurant.service';
import { NewToTry, ToTryItem, ToTryService } from '../../services/to-try.service';
import { CuisineIconComponent } from '../cuisine-icon/cuisine-icon.component';
import { NavigationComponent } from '../navigation/navigation.component';
import { PlaceNameStepComponent } from '../place-form/place-name-step.component';
import { ReviewFlowComponent } from '../review-flow/review-flow.component';
import { ScrollingTitleComponent } from '../scrolling-title/scrolling-title.component';

/** Quanto la voce resta dov'è dopo la spunta, per far vedere l'animazione */
const SETTLE_MS = 550;

@Component({
  selector: 'app-to-try',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, NavigationComponent, PlaceNameStepComponent, ReviewFlowComponent, CuisineIconComponent, ScrollingTitleComponent],
  templateUrl: './to-try.component.html',
  styleUrls: ['../../styles/m3-page.css', '../../styles/m3-form.css', './to-try.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToTryComponent implements OnInit {
  private readonly toTry = inject(ToTryService);
  private readonly authService = inject(AuthService);
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly nameStep = viewChild(PlaceNameStepComponent);

  readonly adding = signal(false);
  readonly saving = signal(false);
  readonly name = signal('');
  readonly address = signal('');
  readonly googleMapsUrl = signal('');
  readonly error = signal('');
  readonly note = signal('');
  readonly loadFailed = signal(false);
  readonly reviewing = signal<ToTryItem | null>(null);
  /** Voci appena spuntate, ancora nel gruppo di partenza */
  private readonly held = signal<Record<string, boolean>>({});

  readonly loading = computed(() => this.toTry.items() === null && !this.loadFailed());
  readonly isEmpty = computed(() => this.toTry.items()?.length === 0);

  readonly groups = computed(() => {
    const held = this.held();
    const items = this.toTry.items() ?? [];
    const isDone = (item: ToTryItem) => held[item._id] ?? item.done;

    return [
      { title: 'Da provare', items: items.filter((item) => !isDone(item)) },
      {
        title: 'Provati',
        items: items.filter(isDone).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))
      }
    ].filter((group) => group.items.length > 0);
  });

  readonly canCreate = computed(() => {
    const role = this.authService.currentUser()?.role;
    return role === 'admin' || role === 'superadmin';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loadFailed.set(false);
    this.error.set('');
    this.toTry.load().subscribe({
      error: (err) => {
        this.loadFailed.set(true);
        this.error.set(err.error?.message || 'Non riesco a caricare la lista.');
      }
    });
  }

  openForm(): void {
    this.name.set('');
    this.address.set('');
    this.googleMapsUrl.set('');
    this.error.set('');
    this.note.set('');
    this.adding.set(true);
  }

  requestAdd(): void {
    this.nameStep()?.requestAdvance();
  }

  addTyped(): void {
    this.add({
      name: this.name().trim(),
      address: this.address().trim() || undefined,
      googleMapsUrl: this.googleMapsUrl().trim() || undefined
    });
  }

  addExisting(place: RestaurantSearchResult): void {
    this.add({ restaurantId: place._id });
  }

  toggle(item: ToTryItem): void {
    const done = !item.done;
    this.error.set('');

    this.held.update((held) => ({ ...held, [item._id]: held[item._id] ?? item.done }));
    this.toTry.patchLocal(item._id, { done, doneAt: done ? new Date().toISOString() : null });
    this.releaseLater(item._id);

    this.toTry.update(item._id, { done }).subscribe({
      error: (err) => {
        this.toTry.patchLocal(item._id, { done: item.done, doneAt: item.doneAt });
        this.error.set(err.error?.message || 'Modifica non salvata, riprova.');
      }
    });
  }

  remove(item: ToTryItem): void {
    this.error.set('');
    this.toTry.remove(item._id).subscribe({
      error: (err) => this.error.set(err.error?.message || 'Rimozione fallita, riprova.')
    });
  }

  onReviewed(): void {
    const item = this.reviewing();
    if (item) this.toTry.patchLocal(item._id, { reviewed: true });
  }

  private add(data: NewToTry): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');

    this.toTry.add(data).subscribe({
      next: ({ item, existed }) => {
        this.saving.set(false);
        this.adding.set(false);
        this.note.set(existed ? `"${item.name}" era già in lista.` : '');
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.message || 'Aggiunta fallita, riprova.');
      }
    });
  }

  private releaseLater(id: string): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.held.update(({ [id]: _, ...rest }) => rest);
    }, SETTLE_MS);
    this.timers.add(timer);
  }
}
