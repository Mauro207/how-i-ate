import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, signal } from '@angular/core';
import { AuthService, User } from '../../services/auth.service';
import { NavigationComponent } from '../navigation/navigation.component';
import { ScrollingTitleComponent } from '../scrolling-title/scrolling-title.component';

interface FeedbackEntry {
  type: 'success' | 'error';
  message: string;
}

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [NavigationComponent, ScrollingTitleComponent],
  templateUrl: './users.component.html',
  styleUrls: ['../../styles/m3-page.css', './users.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UsersComponent implements OnInit {
  users = signal<User[]>([]);
  loading = signal(true);
  error = signal('');
  savingId = signal<string | null>(null);
  deletingId = signal<string | null>(null);
  deleteCandidate = signal<User | null>(null);
  deleteError = signal('');
  successMessage = signal('');
  passwordInputs = signal<Record<string, string>>({});
  feedback = signal<Record<string, FeedbackEntry>>({});
  openId = signal<string | null>(null);

  roleCounts = computed(() =>
    ['superadmin', 'admin', 'user']
      .map((role) => ({ role, count: this.users().filter((u) => u.role === role).length }))
      .filter((entry) => entry.count > 0)
  );

  constructor(private authService: AuthService) {}

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.loading.set(true);
    this.error.set('');
    this.authService.getAllUsers().subscribe({
      next: (resp) => {
        this.users.set(resp.users || []);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.message || 'Errore nel caricamento utenti');
        this.loading.set(false);
      }
    });
  }

  toggleUser(userId: string): void {
    this.openId.update((current) => (current === userId ? null : userId));
  }

  onPasswordInput(userId: string, value: string): void {
    this.passwordInputs.set({ ...this.passwordInputs(), [userId]: value });
    const { [userId]: _removed, ...rest } = this.feedback();
    this.feedback.set(rest);
  }

  updatePassword(userId: string): void {
    const pwd = (this.passwordInputs()[userId] || '').trim();
    if (pwd.length < 6) {
      this.setFeedback(userId, 'error', 'La password deve avere almeno 6 caratteri.');
      return;
    }

    this.savingId.set(userId);
    this.authService.updateUserPassword(userId, pwd).subscribe({
      next: (resp) => {
        this.setFeedback(userId, 'success', resp.message || 'Password aggiornata');
        this.passwordInputs.set({ ...this.passwordInputs(), [userId]: '' });
        this.savingId.set(null);
      },
      error: (err) => {
        this.setFeedback(userId, 'error', err.error?.message || 'Errore nell\'aggiornamento della password');
        this.savingId.set(null);
      }
    });
  }

  canDeleteUser(user: User): boolean {
    return user.role !== 'superadmin' && user.id !== this.authService.currentUser()?.id;
  }

  openDeleteConfirmation(user: User): void {
    if (!this.canDeleteUser(user)) return;
    this.deleteError.set('');
    this.deleteCandidate.set(user);
  }

  closeDeleteConfirmation(): void {
    if (this.deletingId()) return;
    this.deleteCandidate.set(null);
    this.deleteError.set('');
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.deleteCandidate()) {
      this.closeDeleteConfirmation();
    }
  }

  confirmDeleteUser(): void {
    const user = this.deleteCandidate();
    if (!user || !this.canDeleteUser(user)) return;

    this.deletingId.set(user.id);
    this.deleteError.set('');

    this.authService.deleteUser(user.id).subscribe({
      next: (response) => {
        this.users.update(users => users.filter(item => item.id !== user.id));
        this.deletingId.set(null);
        this.deleteCandidate.set(null);
        this.successMessage.set(response.message || 'Utente eliminato con successo');
        setTimeout(() => this.successMessage.set(''), 4000);
      },
      error: (err) => {
        this.deletingId.set(null);
        this.deleteError.set(err.error?.message || 'Errore durante la cancellazione dell\'utente');
      }
    });
  }

  private setFeedback(userId: string, type: 'success' | 'error', message: string): void {
    this.feedback.set({ ...this.feedback(), [userId]: { type, message } });
  }
}
