import { ChangeDetectionStrategy, Component, OnInit, ViewEncapsulation, computed, inject, signal } from '@angular/core';

import { ApiConfig } from '../../../core/api/api-config';
import { ApiError } from '../../../core/api/api.types';
import { ApiKey, ApiKeyApi } from '../../../core/apikey/api-key.api';
import { Permission } from '../../../core/member/member.api';
import { ActivePortalService } from '../../../core/portal/active-portal.service';
import { ToastService } from '../../../core/ui/toast.service';
import { PyDatePipe } from '../../../shared/pipes/py-date.pipe';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { Icon } from '../../../shared/ui/icon/icon';

interface PermissionGroup {
  title: string;
  items: { name: Permission; label: string }[];
}

/** The permissions a key can be given, grouped by what they open up. Must match the backend's GRANTABLE_PERMISSIONS. */
const GROUPS: PermissionGroup[] = [
  {
    title: 'Projects',
    items: [
      { name: 'PROJECTS_VIEW', label: 'View projects' },
      { name: 'PROJECTS_CREATE', label: 'Create projects' },
      { name: 'PROJECTS_EDIT', label: 'Edit projects and their members' },
      { name: 'PROJECTS_DELETE', label: 'Delete and restore projects' },
    ],
  },
  {
    title: 'Tasks',
    items: [
      { name: 'TASKS_VIEW', label: 'View tasks, lists and comments' },
      { name: 'TASKS_CREATE', label: 'Create tasks and lists' },
      { name: 'TASKS_EDIT', label: 'Edit tasks and lists' },
      { name: 'TASKS_DELETE', label: 'Delete and restore tasks' },
    ],
  },
  {
    title: 'Other',
    items: [
      { name: 'CUSTOM_FIELDS_VIEW', label: 'View custom fields' },
      { name: 'USERS_VIEW', label: 'View members' },
    ],
  },
];

const EXPIRY_OPTIONS: { label: string; days: number | null }[] = [
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
  { label: 'Never', days: null },
];

/**
 * Settings → Developer → API keys. A key acts as the person who created it, limited to the permissions ticked here (and
 * never more than that person has). The secret is shown once, right after creating the key.
 */
@Component({
  selector: 'py-api-keys-page',
  imports: [Dialog, Icon, PyDatePipe],
  templateUrl: './api-keys-page.html',
  styleUrl: './developer.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiKeysPage implements OnInit {
  protected readonly docsUrl = inject(ApiConfig).apiDocsUrl;
  private readonly api = inject(ApiKeyApi);
  private readonly toast = inject(ToastService);
  private readonly portal = inject(ActivePortalService);

  protected readonly expiryOptions = EXPIRY_OPTIONS;
  protected readonly keys = signal<ApiKey[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly creating = signal(false);
  protected readonly name = signal('');
  protected readonly expiry = signal<number | null>(90);
  protected readonly picked = signal<ReadonlySet<Permission>>(new Set());
  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly secret = signal<string | null>(null);
  protected readonly copied = signal(false);
  protected readonly revoking = signal<ApiKey | null>(null);

  /** Only permissions the person has themself can be given to a key. */
  protected readonly groups = computed(() =>
    GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => this.portal.can(i.name)) })).filter((g) => g.items.length),
  );
  protected readonly canSave = computed(() => this.name().trim().length > 0 && this.picked().size > 0 && !this.busy());

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.api.list().subscribe({
      next: (keys) => this.keys.set(keys),
      error: (err: ApiError) => this.error.set(err.message),
    });
  }

  protected openCreate(): void {
    this.name.set('');
    this.expiry.set(90);
    this.picked.set(new Set());
    this.formError.set(null);
    this.creating.set(true);
  }

  protected toggle(permission: Permission, on: boolean): void {
    this.picked.update((set) => {
      const next = new Set(set);
      if (on) next.add(permission);
      else next.delete(permission);
      return next;
    });
  }

  protected create(): void {
    if (!this.canSave()) return;
    this.busy.set(true);
    this.formError.set(null);
    this.api
      .create({ name: this.name().trim(), expiresInDays: this.expiry(), permissions: [...this.picked()] })
      .subscribe({
        next: (created) => {
          this.busy.set(false);
          this.creating.set(false);
          this.copied.set(false);
          this.secret.set(created.secret);
          this.load();
        },
        error: (err: ApiError) => {
          this.busy.set(false);
          this.formError.set(err.message);
        },
      });
  }

  protected async copy(): Promise<void> {
    const secret = this.secret();
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      this.copied.set(true);
    } catch {
      this.toast.show('Could not copy. Select the key and copy it by hand.', 'err');
    }
  }

  protected revoke(): void {
    const key = this.revoking();
    if (!key) return;
    this.api.revoke(key.id).subscribe({
      next: () => {
        this.revoking.set(null);
        this.toast.show(`Revoked ${key.name}. It stopped working.`);
        this.load();
      },
      error: (err: ApiError) => {
        this.revoking.set(null);
        this.toast.show(err.message, 'err');
      },
    });
  }
}
