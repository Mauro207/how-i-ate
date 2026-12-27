import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { marked } from 'marked';
import { firstValueFrom } from 'rxjs';
import { NavigationComponent } from '../navigation/navigation.component';

interface UpdateFile {
  title: string;
  file: string;
}

interface UpdatesIndex {
  files: UpdateFile[];
}

interface Release extends UpdateFile {
  version: string;
  name: string;
}

@Component({
  selector: 'app-updates',
  standalone: true,
  imports: [NavigationComponent],
  templateUrl: './updates.component.html',
  styleUrls: ['../../styles/m3-page.css', './updates.component.css', './updates.markdown.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UpdatesComponent implements OnInit {
  private readonly http = inject(HttpClient);

  files = signal<UpdateFile[]>([]);
  selectedFile = signal<UpdateFile | null>(null);
  renderedHtml = signal('');
  loadingIndex = signal(true);
  loadingMarkdown = signal(false);
  errorMessage = signal('');

  private readonly pages = new Map<string, string>();

  // "v1.2 - Nome del rilascio" → versione e nome, mostrati con pesi diversi
  releases = computed<Release[]>(() =>
    this.files().map((file) => {
      const [version, ...rest] = file.title.split(' - ');
      return { ...file, version, name: rest.join(' - ') };
    })
  );
  selectedRelease = computed(() => this.releases().find((r) => r.file === this.selectedFile()?.file));

  ngOnInit(): void {
    void this.loadUpdatesIndex();
  }

  async selectUpdateFile(file: UpdateFile): Promise<void> {
    this.selectedFile.set(file);
    this.errorMessage.set('');
    const cached = this.pages.get(file.file);
    this.renderedHtml.set(cached ?? '');
    this.loadingMarkdown.set(cached === undefined);
    if (cached !== undefined) return;

    try {
      const markdown = await firstValueFrom(this.http.get(`/updates/${file.file}`, { responseType: 'text' }));
      const html = await marked.parse(markdown || '');
      this.pages.set(file.file, html);
      // Nel frattempo potrebbe essere stata scelta un'altra versione
      if (this.selectedFile()?.file === file.file) this.renderedHtml.set(html);
    } catch {
      if (this.selectedFile()?.file === file.file) {
        this.errorMessage.set('Impossibile caricare il file markdown selezionato.');
      }
    } finally {
      if (this.selectedFile()?.file === file.file) this.loadingMarkdown.set(false);
    }
  }

  private async loadUpdatesIndex(): Promise<void> {
    this.loadingIndex.set(true);
    this.errorMessage.set('');

    try {
      const index = await firstValueFrom(this.http.get<UpdatesIndex>('/updates/index.json'));
      const files = index?.files ?? [];
      this.files.set(files);

      if (files.length > 0) {
        this.loadingIndex.set(false);
        await this.selectUpdateFile(files[0]);
      } else {
        this.renderedHtml.set('');
      }
    } catch {
      this.errorMessage.set('Impossibile caricare la lista aggiornamenti.');
      this.files.set([]);
      this.renderedHtml.set('');
    } finally {
      this.loadingIndex.set(false);
    }
  }
}
