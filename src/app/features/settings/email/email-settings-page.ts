import { ChangeDetectionStrategy, Component, OnInit, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { ApiError } from '../../../core/api/api.types';
import {
  EmailAccount,
  EmailProvider,
  EmailProviderKey,
  EmailSettingsApi,
  EmailTestResult,
  MailSecurity,
} from '../../../core/notification/email-settings.api';
import { ToastService } from '../../../core/ui/toast.service';
import { PyDatePipe } from '../../../shared/pipes/py-date.pipe';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { applyServerErrors } from '../../../shared/ui/form-errors';
import { Icon } from '../../../shared/ui/icon/icon';

const MAX_ACCOUNTS = 10;

/**
 * Settings → Email. The portal's own mail accounts (Gmail, Outlook, Zoho or any SMTP server); it can save several, and
 * one is the default. Mail that belongs to the portal is sent through the account it names, or the default one while
 * that is switched on; otherwise ProjectY's own mail server is used.
 */
@Component({
  selector: 'py-email-settings-page',
  imports: [ReactiveFormsModule, Dialog, Icon, PyDatePipe],
  templateUrl: './email-settings-page.html',
  styleUrl: './email-settings-page.scss',
  encapsulation: ViewEncapsulation.None,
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
  protected readonly accounts = signal<EmailAccount[] | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly canAdd = computed(() => (this.accounts()?.length ?? 0) < MAX_ACCOUNTS);

  /** The account being edited, `'new'` for a new one, or null when the form is closed. */
  protected readonly editing = signal<EmailAccount | 'new' | null>(null);
  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly removing = signal<EmailAccount | null>(null);

  protected readonly testing = signal<EmailAccount | null>(null);
  protected readonly testTo = signal('');
  protected readonly testBusy = signal(false);
  protected readonly testResult = signal<EmailTestResult | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [''],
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
  protected readonly isNew = computed(() => this.editing() === 'new');
  protected readonly passwordSaved = computed(() => {
    const e = this.editing();
    return e !== null && e !== 'new' && e.passwordSet;
  });

  ngOnInit(): void {
    this.api.providers().subscribe({
      next: (providers) => {
        this.providers.set(providers);
        this.load();
      },
      error: (err: ApiError) => this.loadError.set(err.message),
    });
  }

  private load(): void {
    this.api.list().subscribe({
      next: (accounts) => this.accounts.set(accounts),
      error: (err: ApiError) => this.loadError.set(err.message),
    });
  }

  /** The message to show under a field: a server error, or `message` when the field was touched and is invalid. */
  protected fieldError(name: 'username' | 'password' | 'fromEmail' | 'host' | 'port', message = ''): string | null {
    const control = this.form.controls[name];
    const server = control.errors?.['server'];
    if (typeof server === 'string') {
      return server;
    }
    return message && control.touched && control.invalid ? message : null;
  }

  /** One or two letters for the provider badge in the list. */
  protected badge(key: EmailProviderKey): string {
    return { GMAIL: 'G', OUTLOOK: 'O', ZOHO: 'Z', CUSTOM: '@' }[key];
  }

  protected providerLabel(key: EmailProviderKey): string {
    return this.providers().find((p) => p.key === key)?.label ?? key;
  }

  protected openAdd(): void {
    this.form.reset({ name: '', provider: 'GMAIL', host: '', port: 587, security: 'STARTTLS', username: '', password: '', fromEmail: '', fromName: '', enabled: true });
    this.pickProvider('GMAIL');
    this.formError.set(null);
    this.editing.set('new');
  }

  protected openEdit(account: EmailAccount): void {
    this.form.reset({
      name: account.name,
      provider: account.provider,
      host: account.host,
      port: account.port,
      security: account.security,
      username: account.username,
      password: '',
      fromEmail: account.fromEmail,
      fromName: account.fromName ?? '',
      enabled: account.enabled,
    });
    this.formError.set(null);
    this.editing.set(account);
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
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const v = this.form.getRawValue();
    if (this.isNew() && !v.password.trim()) {
      this.form.controls.password.setErrors({ server: 'Enter the app password for this account.' });
      return;
    }
    const request = {
      name: v.name.trim() || null,
      provider: v.provider,
      host: v.host.trim() || null,
      port: v.port,
      security: v.security,
      username: v.username.trim(),
      password: v.password,
      fromEmail: v.fromEmail.trim(),
      fromName: v.fromName.trim() || null,
      enabled: v.enabled,
    };
    const target = this.editing();
    this.formError.set(null);
    this.busy.set(true);
    const call = target === 'new' || target === null ? this.api.create(request) : this.api.update(target.id, request);
    call.subscribe({
      next: () => {
        this.busy.set(false);
        this.editing.set(null);
        this.toast.show(target === 'new' ? 'Email account added.' : 'Email account saved.');
        this.load();
      },
      error: (err: ApiError) => {
        this.busy.set(false);
        if (!(err.code === 'VALIDATION_FAILED' && applyServerErrors(this.form, err.details))) {
          this.formError.set(err.message);
        }
      },
    });
  }

  protected makeDefault(account: EmailAccount): void {
    this.error.set(null);
    this.api.makeDefault(account.id).subscribe({
      next: () => {
        this.toast.show(`${account.name} is now the default account.`);
        this.load();
      },
      error: (err: ApiError) => this.error.set(err.message),
    });
  }

  protected openTest(account: EmailAccount): void {
    this.testResult.set(null);
    this.testing.set(account);
  }

  protected sendTest(): void {
    const account = this.testing();
    if (!account || !this.testTo().trim()) {
      return;
    }
    this.testBusy.set(true);
    this.testResult.set(null);
    this.api.test(account.id, this.testTo().trim()).subscribe({
      next: (result) => {
        this.testBusy.set(false);
        this.testResult.set(result);
        if (result.success) {
          this.load();
        }
      },
      error: (err: ApiError) => {
        this.testBusy.set(false);
        this.testResult.set({ success: false, error: err.message });
      },
    });
  }

  protected remove(): void {
    const account = this.removing();
    if (!account) {
      return;
    }
    this.api.remove(account.id).subscribe({
      next: () => {
        this.removing.set(null);
        this.toast.show(`${account.name} removed.`);
        this.load();
      },
      error: (err: ApiError) => {
        this.removing.set(null);
        this.error.set(err.message);
      },
    });
  }
}
