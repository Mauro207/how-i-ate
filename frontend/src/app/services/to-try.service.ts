import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface ToTryItem {
  _id: string;
  /** Null se il luogo non è (ancora) presente su How I Ate */
  restaurantId: string | null;
  name: string;
  address: string;
  cuisine: string;
  googleMapsUrl: string;
  done: boolean;
  doneAt: string | null;
  reviewed: boolean;
  suggestionPending: boolean;
  createdAt: string;
}

/** Voce della lista di un altro utente */
export type SharedToTry = Pick<ToTryItem, '_id' | 'restaurantId' | 'name' | 'address' | 'cuisine'>;

export type NewToTry = { restaurantId: string } | { name: string; address?: string; googleMapsUrl?: string };

interface ItemResponse {
  item: ToTryItem;
  existed?: boolean;
  removedId?: string;
}

/** Lista "Da provare", condivisa tra la sua pagina e la scheda del luogo. */
@Injectable({ providedIn: 'root' })
export class ToTryService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly url = `${environment.apiUrl}/to-try`;

  private readonly list = signal<ToTryItem[] | null>(null);
  private owner: string | undefined;

  /** Null finché non è stata caricata almeno una volta */
  readonly items = this.list.asReadonly();

  load(): Observable<ToTryItem[]> {
    // Dopo un cambio di account non si mostra la lista di prima
    const userId = this.authService.currentUser()?.id;
    if (userId !== this.owner) {
      this.owner = userId;
      this.list.set(null);
    }

    return this.http.get<{ items: ToTryItem[] }>(this.url).pipe(
      map((response) => response.items),
      tap((items) => this.list.set(items))
    );
  }

  ofUser(userId: string): Observable<SharedToTry[]> {
    return this.http.get<{ items: SharedToTry[] }>(`${this.url}/user/${userId}`).pipe(map((response) => response.items));
  }

  add(data: NewToTry): Observable<ItemResponse> {
    return this.http.post<ItemResponse>(this.url, data).pipe(tap((res) => this.upsert(res.item)));
  }

  update(id: string, data: { done?: boolean; restaurantId?: string; suggestionId?: string }): Observable<ItemResponse> {
    return this.http.patch<ItemResponse>(`${this.url}/${id}`, data).pipe(
      tap((res) => {
        if (res.removedId) this.drop(res.removedId);
        this.upsert(res.item);
      })
    );
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`).pipe(tap(() => this.drop(id)));
  }

  /** Modifica solo locale, per aggiornare subito la schermata */
  patchLocal(id: string, changes: Partial<ToTryItem>): void {
    this.list.update((items) => items?.map((item) => (item._id === id ? { ...item, ...changes } : item)) ?? null);
  }

  private upsert(item: ToTryItem): void {
    this.list.update((items) => {
      if (!items) return items;
      return items.some((current) => current._id === item._id)
        ? items.map((current) => (current._id === item._id ? item : current))
        : [item, ...items];
    });
  }

  private drop(id: string): void {
    this.list.update((items) => items?.filter((item) => item._id !== id) ?? null);
  }
}
