import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NotificationService } from '../../services/notification.service';

const DISMISSED_KEY = 'notifications_prompt_dismissed';

/** Invito ad attivare le notifiche, solo nell'app installata e finché non si è scelto */
@Component({
  selector: 'app-notification-prompt',
  templateUrl: './notification-prompt.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NotificationPromptComponent {
  private readonly notifications = inject(NotificationService);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly visible = signal(
    this.notifications.isSupported &&
    this.notifications.isStandalone &&
    this.notifications.permissionState === 'default' &&
    localStorage.getItem(DISMISSED_KEY) !== 'true'
  );

  async enable(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      await this.notifications.enable();
      this.visible.set(false);
    } catch (error) {
      // Permesso rifiutato: inutile insistere, si può cambiare idea dalle impostazioni
      if (this.notifications.permissionState === 'denied') this.dismiss();
      else this.error.set((error as Error).message || 'Non è stato possibile attivare le notifiche.');
    } finally {
      this.loading.set(false);
    }
  }

  dismiss(): void {
    localStorage.setItem(DISMISSED_KEY, 'true');
    this.visible.set(false);
  }
}
