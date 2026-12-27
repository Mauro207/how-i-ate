import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { IosInstallBannerComponent } from './components/ios-install-banner/ios-install-banner.component';
import { AndroidInstallButtonComponent } from './components/android-install-button/android-install-button.component';
import { LoadingIndicatorComponent } from './components/loading-indicator/loading-indicator.component';
import { AuthService } from './services/auth.service';
import { NotificationService } from './services/notification.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, IosInstallBannerComponent, AndroidInstallButtonComponent, LoadingIndicatorComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('frontend');
  routeLoading = signal(true);

  constructor(private router: Router) {
    const auth = inject(AuthService);
    const notifications = inject(NotificationService);

    // A ogni avvio e accesso il dispositivo viene ricollegato all'account
    effect(() => {
      if (auth.isAuthenticated()) {
        untracked(() => void notifications.syncStatus().catch(() => undefined));
      }
    });

    this.handleNotificationEvents(inject(DestroyRef));

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.routeLoading.set(true);
      }

      if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.routeLoading.set(false);
      }
    });
  }

  private handleNotificationEvents(destroyRef: DestroyRef): void {
    // Tocco su una notifica con l'app già aperta: il service worker chiede di cambiare pagina
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'navigate') void this.router.navigateByUrl(event.data.url);
    };
    // Il pallino sull'icona si azzera quando l'app torna in primo piano
    const clearBadge = () => {
      if (document.visibilityState === 'visible') {
        void (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => undefined);
      }
    };

    navigator.serviceWorker?.addEventListener('message', onMessage);
    navigator.serviceWorker?.startMessages?.();
    document.addEventListener('visibilitychange', clearBadge);
    clearBadge();

    destroyRef.onDestroy(() => {
      navigator.serviceWorker?.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', clearBadge);
    });
  }
}
