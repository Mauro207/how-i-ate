import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

/** Collegamento di un assistente AI al proprio account. */
@Injectable({ providedIn: 'root' })
export class AssistantService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/assistant-key`;

  status() {
    return this.http.get<{ active: boolean; lastUsedAt: string | null }>(this.url);
  }

  createKey() {
    return this.http.post<{ key: string }>(this.url, {});
  }

  revoke() {
    return this.http.delete(this.url);
  }
}
