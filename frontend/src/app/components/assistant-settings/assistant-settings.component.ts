import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { environment } from '../../../environments/environment';
import { AssistantService } from '../../services/assistant.service';

const BASE_URL = `${environment.apiUrl}/agent`;

/** Messaggio da dare all'assistente: non contiene la chiave. */
const PROMPT = `Crea un connettore per la mia API REST "How I Ate".
URL base: ${BASE_URL}
Specifica OpenAPI: ${BASE_URL}/openapi.json
Autenticazione: chiave API nell'header X-API-Key. Mandami il link sicuro dove inserirla.
Per verificare il collegamento fai solo una ricerca, per esempio GET /places?q=pizzeria.
Posso chiederti: quali posti devo provare; che pareri ha avuto un luogo; di pubblicare una recensione.
Se un luogo non si trova, non crearlo: dimmi di aprire l'app How I Ate (dalla sua icona se l'ho installata, altrimenti con il link).
Quando ti detto una recensione: cerca il luogo, chiedimi i voti o il commento che mancano (servizio, prezzo e menu da 1 a 10), rileggimi tutto e pubblica solo dopo il mio sì.`;

@Component({
  selector: 'app-assistant-settings',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './assistant-settings.component.html',
  styleUrls: ['../settings/settings.component.css', './assistant-settings.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssistantSettingsComponent implements OnInit {
  private readonly assistant = inject(AssistantService);

  readonly open = signal(false);
  readonly active = signal(false);
  readonly lastUsedAt = signal<string | null>(null);
  /** Visibile solo subito dopo la creazione */
  readonly key = signal('');
  readonly busy = signal(false);
  readonly copied = signal<'key' | 'prompt' | ''>('');
  readonly error = signal('');
  readonly prompt = PROMPT;

  ngOnInit(): void {
    this.assistant.status().subscribe({
      next: ({ active, lastUsedAt }) => {
        this.active.set(active);
        this.lastUsedAt.set(lastUsedAt);
      },
      error: () => this.error.set('Non riesco a leggere lo stato del collegamento.')
    });
  }

  createKey(): void {
    if (this.active() && !confirm('La chiave attuale smetterà di funzionare. Ne creo una nuova?')) return;
    this.run();
    this.assistant.createKey().subscribe({
      next: ({ key }) => {
        this.busy.set(false);
        this.key.set(key);
        this.active.set(true);
        this.lastUsedAt.set(null);
      },
      error: (err) => this.failed(err)
    });
  }

  revoke(): void {
    if (!confirm('Vuoi scollegare l\'assistente dal tuo account?')) return;
    this.run();
    this.assistant.revoke().subscribe({
      next: () => {
        this.busy.set(false);
        this.key.set('');
        this.active.set(false);
        this.lastUsedAt.set(null);
      },
      error: (err) => this.failed(err)
    });
  }

  copy(what: 'key' | 'prompt'): void {
    navigator.clipboard.writeText(what === 'key' ? this.key() : PROMPT).then(
      () => this.copied.set(what),
      () => this.error.set('Copia non riuscita: seleziona il testo e copialo a mano.')
    );
  }

  private run(): void {
    this.busy.set(true);
    this.error.set('');
    this.copied.set('');
  }

  private failed(err: { error?: { message?: string } }): void {
    this.busy.set(false);
    this.error.set(err.error?.message || 'Operazione non riuscita, riprova.');
  }
}
