import { Component, ElementRef, inject, signal, viewChild, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PwaInstallService } from '../../services/pwa-install.service';
import { Title } from '@angular/platform-browser';
import { filter, take } from 'rxjs/operators';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit {
  readonly pwaInstall = inject(PwaInstallService);
  email = signal('');
  password = signal('');
  error = signal('');
  loading = signal(false);
  showPassword = signal(false);
  sheetOpen = signal(false);
  private readonly sheetTitle = viewChild.required<ElementRef<HTMLElement>>('sheetTitle');
  private readonly openButton = viewChild.required<ElementRef<HTMLElement>>('openButton');
  private returnUrl = '/restaurants';

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private title: Title
  ) {}

  ngOnInit(): void {
    // Get return URL from route parameters or default to '/restaurants'
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/restaurants';
    this.title.setTitle('Effettua l\'accesso - How I Ate');

    this.authService.authInitialized
      .pipe(
        filter(initialized => initialized),
        take(1)
      )
      .subscribe(() => {
        if (this.authService.isAuthenticated()) {
          this.router.navigateByUrl(this.returnUrl);
        }
      });
  }

  onSubmit(): void {
    if (!this.email() || !this.password()) {
      this.error.set('Per favore compila i campi.');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.authService.login(this.email(), this.password()).subscribe({
      next: () => {
        this.router.navigate([this.returnUrl]);
      },
      error: (err) => {
        this.loading.set(false);
        if (err.status === 0) {
          this.error.set('Impossibile raggiungere il server. Verifica che il backend sia attivo e riprova.');
          return;
        }

        if (err.status === 429) {
          this.error.set(err.error?.message || 'Troppi tentativi di accesso. Attendi 1 minuto e riprova.');
          return;
        }

        this.error.set(err.error?.message || 'Accesso fallito. Per favore riprova.');
      }
    });
  }

  openSheet(): void {
    this.sheetOpen.set(true);
    this.focusAfterRender(this.sheetTitle());
  }

  closeSheet(): void {
    if (!this.sheetOpen() || this.loading()) {
      return;
    }

    this.sheetOpen.set(false);
    this.focusAfterRender(this.openButton());
  }

  // Il focus va spostato dopo che l'attributo inert è stato rimosso
  private focusAfterRender(target: ElementRef<HTMLElement>): void {
    setTimeout(() => target.nativeElement.focus({ preventScroll: true }), 50);
  }

  togglePasswordVisibility(): void {
    this.showPassword.set(!this.showPassword());
  }
}
