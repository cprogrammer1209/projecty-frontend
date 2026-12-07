import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { ApiError } from '../../../core/api/api.types';
import {
  EmailProvider,
  EmailProviderKey,
  EmailSettings,
  EmailSettingsApi,
  EmailTestResult,
  MailSecurity,
} from '../../../core/notification/email-settings.api';
import { ToastService } from '../../../core/ui/toast.service';
import { Field } from '../../../shared/ui/field/field';
import { applyServerErrors } from '../../../shared/ui/form-errors';
import { Icon } from '../../../shared/ui/icon/icon';

/**
 * Settings → Email. The portal's own mail account (Gmail, Outlook, Zoho or any SMTP server). Mail that belongs to the
 * portal is sent through it while it is switched on; otherwise ProjectY's own mail server is used.
 */
@Component({
  selector: 'py-email-settings-page',
  imports: [ReactiveFormsModule, Field, Icon],
  templateUrl: './email-settings-page.html',
  styleUrl: './email-settings-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmailSettingsPage implements OnInit {
  private readonly api = inject(EmailSettingsApi);
  private readonly toast = inject(ToastService);

  protected readonly securities: { value: MailSecurity; label: string }[] = [
    { value: 'STARTTLS', label: 'STARTTLS (usually port 587)' },
    { value: 'SSL', label: 'SSL/TLS (usually port 465)' },
  ];

  protected readonly providers = signal<EmailProvider[]>([]);
  protected readonly settings = signal<EmailSettings | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly removing = signal(false);

  protected readonly testTo = signal('');
  protected readonly testing = signal(false);
  protected readonly testResult = signal<EmailTestResult | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    provider: ['GMAIL' as EmailProviderKey, Validators.required],
    host: [''],
    port: [587 as number | null],
    security: ['STARTTLS' as MailSecurity],
    username: ['', Validators.required],
    password: [''],
    fromEmail: ['', [Validators.required, Validators.email]],
    fromName: [''],
    enabled: [true],
  });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  protected readonly provider = computed(() => this.providers().find((p) => p.key === this.value().provider) ?? null);
  protected readonly custom = computed(() => this.value().provider === 'CUSTOM');
  protected readonly configured = computed(() => this.settings()?.configured ?? false);
  /** The test uses the saved account, so unsaved edits must be saved first. */
  protected readonly canTest = computed(
    () => this.configured() && this.form.pristine && this.testTo().trim().length > 0 && !this.testing(),
  );

  constructor() {
    this.form.valueChanges.subscribe(() => this.saved.set(false));
  }

  ngOnInit(): void {
    this.api.providers().subscribe({
      next: (providers) => {
        this.providers.set(providers);
        this.loadSettings();
      },
      error: (err: ApiError) => this.loadError.set(err.message),
    });
  }

  private loadSettings(): void {
    this.api.get().subscribe({
      next: (settings) => {
        this.settings.set(settings);
        if (settings.configured) {
          this.fill(settings);
        } else {
          this.form.reset({ provider: 'GMAIL', host: '', port: 587, security: 'STARTTLS', username: '', password: '', fromEmail: '', fromName: '', enabled: true });
          this.pickProvider('GMAIL');
          this.form.markAsPristine();
        }
      },
      error: (err: ApiError) => this.loadError.set(err.message),
    });
  }

  private fill(settings: EmailSettings): void {
    this.form.reset({
      provider: settings.provider ?? 'GMAIL',
      host: settings.host ?? '',
      port: settings.port ?? 587,
      security: settings.security ?? 'STARTTLS',
      username: settings.username ?? '',
      password: '',
      fromEmail: settings.fromEmail ?? '',
      fromName: settings.fromName ?? '',
      enabled: settings.enabled,
    });
  }

  /** Choosing a provider fills in its server; Custom leaves the server fields for the person to type. */
  protected pickProvider(key: EmailProviderKey): void {
    const preset = this.providers().find((p) => p.key === key);
    this.form.patchValue({
      provider: key,
      host: key === 'CUSTOM' ? '' : (preset?.host ?? ''),
      port: key === 'CUSTOM' ? 465 : (preset?.port ?? 587),
      security: key === 'CUSTOM' ? 'SSL' : (preset?.security ?? 'STARTTLS'),
    });
    this.form.controls.provider.markAsDirty();
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const v = this.form.getRawValue();
    if (!this.configured() && !v.password.trim()) {
      this.form.controls.password.setErrors({ server: 'Enter the app password for this account.' });
      return;
    }
    this.error.set(null);
    this.busy.set(true);
    this.api
      .save({
        provider: v.provider,
        host: v.host.trim() || null,
        port: v.port,
        security: v.security,
        username: v.username.trim(),
        password: v.password,
        fromEmail: v.fromEmail.trim(),
        fromName: v.fromName.trim() || null,
        enabled: v.enabled,
      })
      .subscribe({
        next: (settings) => {
          this.busy.set(false);
          this.settings.set(settings);
          this.fill(settings);
          this.testResult.set(null);
          this.saved.set(true);
        },
        error: (err: ApiError) => {
          this.busy.set(false);
          if (!(err.code === 'VALIDATION_FAILED' && applyServerErrors(this.form, err.details))) {
            this.error.set(err.message);
          }
        },
      });
  }

  protected sendTest(): void {
    this.testing.set(true);
    this.testResult.set(null);
    this.api.test(this.testTo().trim()).subscribe({
      next: (result) => {
        this.testing.set(false);
        this.testResult.set(result);
        if (result.success) {
          this.settings.update((s) => (s ? { ...s, verifiedAt: new Date().toISOString() } : s));
        }
      },
      error: (err: ApiError) => {
        this.testing.set(false);
        this.testResult.set({ success: false, error: err.message });
      },
    });
  }

  protected remove(): void {
    this.api.remove().subscribe({
      next: () => {
        this.removing.set(false);
        this.toast.show('Email account removed. ProjectY\'s own mail server is used again.');
        this.testResult.set(null);
        this.loadSettings();
      },
      error: (err: ApiError) => {
        this.removing.set(false);
        this.error.set(err.message);
      },
    });
  }
}
