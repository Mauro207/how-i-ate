import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  inject,
  input,
  signal,
  viewChild
} from '@angular/core';

/** Titolo su una riga: se non ci sta, scorre avanti e indietro senza cambiare l'altezza. */
@Component({
  selector: 'app-scrolling-title',
  standalone: true,
  template: '<span #label class="label">{{ text() }}</span>',
  styleUrl: './scrolling-title.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.scrolling]': 'overflow() > 0',
    '[style.--distance.px]': '-overflow()',
    // Circa 30px al secondo, più le pause alle due estremità
    '[style.--duration.s]': '3 + overflow() / 15',
    '[attr.title]': 'text()'
  }
})
export class ScrollingTitleComponent {
  readonly text = input.required<string>();
  readonly overflow = signal(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly label = viewChild.required<ElementRef<HTMLElement>>('label');

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterRenderEffect(() => {
      this.text();
      this.measure();
    });

    afterNextRender(() => {
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(this.host);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  private measure(): void {
    const hidden = this.label().nativeElement.offsetWidth - this.host.clientWidth;
    this.overflow.set(Math.max(0, hidden));
  }
}
