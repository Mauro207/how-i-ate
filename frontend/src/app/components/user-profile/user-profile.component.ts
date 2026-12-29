import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService, UserProfile } from '../../services/auth.service';
import { RestaurantService } from '../../services/restaurant.service';
import { SharedToTry, ToTryService } from '../../services/to-try.service';
import { CuisineIconComponent } from '../cuisine-icon/cuisine-icon.component';
import { NavigationComponent } from '../navigation/navigation.component';
import { InviteComponent } from '../invite/invite.component';
import { ScrollingTitleComponent } from '../scrolling-title/scrolling-title.component';

@Component({
  selector: 'app-user-profile',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, CuisineIconComponent, NavigationComponent, InviteComponent, ScrollingTitleComponent],
  templateUrl: './user-profile.component.html',
  styleUrls: ['../../styles/m3-page.css', './user-profile.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UserProfileComponent implements OnInit, OnDestroy {
  profile = signal<UserProfile | null>(null);
  error = signal('');
  userId = signal('');
  fallbackUsername = signal('');
  toTry = signal<SharedToTry[]>([]);

  displayName = computed(() => {
    const user = this.profile()?.user;
    if (!user) {
      // Sul proprio profilo il nome è già noto, senza aspettare il server
      const own = this.isOwnProfile() ? this.authService.currentUser() : null;
      return own?.displayName?.trim() || this.fallbackUsername() || 'Utente';
    }
    return user.displayName?.trim() ? user.displayName : user.username;
  });

  username = computed(() => this.profile()?.user.username || this.fallbackUsername());

  private readonly authService = inject(AuthService);
  private readonly restaurantService = inject(RestaurantService);
  private readonly toTryService = inject(ToTryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private routeSubscription?: Subscription;

  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe(params => {
      const userId = params.get('userId');
      const username = params.get('username') || this.route.snapshot.queryParamMap.get('username') || '';

      if (!userId) {
        this.error.set('Utente non trovato');
        return;
      }

      this.userId.set(userId);
      this.fallbackUsername.set(username);
      this.loadProfile(userId);
      this.loadToTry(userId);
    });
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();
  }

  loadProfile(userId: string): void {
    this.profile.set(null);
    this.error.set('');

    this.authService.getUserProfile(userId).subscribe({
      next: profile => {
        this.profile.set(profile);
      },
      error: err => {
        if (err.status === 404) {
          this.loadLegacyProfileFallback(userId);
          return;
        }

        this.error.set('Errore nel caricamento del profilo');
      }
    });
  }

  /** La propria lista ha la sua pagina: qui si vede solo quella degli altri */
  private loadToTry(userId: string): void {
    this.toTry.set([]);
    if (this.isOwnProfile()) return;

    this.toTryService.ofUser(userId).subscribe({
      next: items => {
        // Nel frattempo si può essere passati a un altro profilo
        if (userId === this.userId()) this.toTry.set(items);
      },
      error: () => undefined
    });
  }

  openRankings(): void {
    const username = this.username();
    if (username) {
      this.router.navigate(['/user-rankings', this.userId(), username]);
      return;
    }

    this.router.navigate(['/user-rankings', this.userId()]);
  }

  isOwnProfile(): boolean {
    return this.authService.currentUser()?.id === this.userId();
  }

  openSettings(): void {
    if (this.isOwnProfile()) {
      this.router.navigate(['/settings']);
    }
  }

  private loadLegacyProfileFallback(userId: string): void {
    this.restaurantService.getUserRankings(userId).subscribe({
      next: response => {
        const username = this.fallbackUsername() || 'Utente';
        this.profile.set({
          user: {
            id: userId,
            username,
            role: 'user'
          },
          stats: {
            reviewCount: response.rankings.length,
            suggestedPlaceCount: null
          }
        });
      },
      error: () => {
        this.error.set('Utente non trovato');
      }
    });
  }
}
