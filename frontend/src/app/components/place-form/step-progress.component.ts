import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Barra dei passaggi, come nel flow della recensione. */
@Component({
  selector: 'app-step-progress',
  standalone: true,
  template: `
    <nav class="flex gap-1.5" aria-label="Avanzamento">
      @for (label of labels(); track label; let i = $index) {
        <button
          type="button"
          [class.done]="free() || i <= current()"
          [class.current]="i === current()"
          [disabled]="!free() && i > current()"
          [attr.aria-current]="i === current() ? 'step' : null"
          (click)="selected.emit(i)"
        >
          <span class="bar"></span>
          <span class="block text-[11px] font-bold truncate">{{ label }}</span>
        </button>
      }
    </nav>
  `,
  styles: `
    :host { display: block; }
    button { flex: 1; min-width: 0; min-height: 2.75rem; text-align: center; color: #9ca3af; transition: flex-grow 0.4s var(--md-spring); }
    button.current { flex-grow: 1.8; }
    button.done { color: #4a3880; }
    .bar { display: block; height: 0.5rem; margin-bottom: 0.25rem; border-radius: 999px; background: #e4ddf5; }
    .done .bar { background: #6750a4; }
    @media (prefers-color-scheme: dark) {
      button.done { color: #d0bcff; }
      .bar { background: #3a3742; }
      .done .bar { background: #d0bcff; }
    }
    @media (prefers-reduced-motion: reduce) { button { transition: none; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StepProgressComponent {
  readonly labels = input.required<readonly string[]>();
  readonly current = input.required<number>();
  /** In modifica tutti i passaggi sono raggiungibili */
  readonly free = input(false);
  readonly selected = output<number>();
}
