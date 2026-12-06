import { Injectable, Type, inject } from '@angular/core';
import { Routes } from '@angular/router';
import { loadRemoteModule } from '@angular-architects/native-federation';
import { firstValueFrom } from 'rxjs';

import { ApiConfig } from '../api/api-config';
import { AuthService } from '../auth/auth.service';
import { Permission } from '../member/member.api';
import { ActivePortalService } from '../portal/active-portal.service';

/**
 * What the Automation micro-frontend may ask the host for. It is published on `window.__projectyHost`, because a remote
 * is built and deployed separately and cannot import host code. API calls themselves go through the host's HttpClient (so the
 * interceptors add the token, the portal and the gateway address); this bridge is only for what HttpClient cannot do, such as
 * the streaming (SSE) requests, which use fetch.
 */
export interface ProjectyHostBridge {
  apiBase(): string;
  accessToken(): string | null;
  /** Rotates the session and returns the new access token, or null when the session is over. */
  refresh(): Promise<string | null>;
  portalId(): string | null;
  portalSlug(): string | null;
  can(permission: string): boolean;
  timeZone(): string;
  user(): { id: string; name: string } | null;
}

declare global {
  interface Window {
    __projectyHost?: ProjectyHostBridge;
  }
}

/** Loads the Automation remote on demand. Without a configured address, or if it cannot be reached, the module quietly stays away. */
@Injectable({ providedIn: 'root' })
export class AutomationRemote {
  private readonly config = inject(ApiConfig);
  private readonly auth = inject(AuthService);
  private readonly active = inject(ActivePortalService);

  private routes: Promise<Routes | null> | null = null;
  private recordRuns: Promise<Type<unknown> | null> | null = null;

  /** Whether the deployment offers the Automation module at all (the remote address is configured). */
  get configured(): boolean {
    return this.config.automationRemoteUrl !== '';
  }

  /** Configured and the user may see it. Used for the sidebar item and the tabs. */
  available(): boolean {
    return this.configured && this.active.can('AUTOMATION_VIEW');
  }

  /** The Automation pages (workflows, executions, editor), or null when the remote is unavailable. */
  loadRoutes(): Promise<Routes | null> {
    this.routes ??= this.load<{ AUTOMATION_ROUTES: Routes }>('./routes').then((m) => m?.AUTOMATION_ROUTES ?? null);
    return this.routes;
  }

  /** The list of runs of one task or project, as a standalone component, or null when the remote is unavailable. */
  loadRecordRuns(): Promise<Type<unknown> | null> {
    this.recordRuns ??= this.load<{ RecordRunsComponent: Type<unknown> }>('./RecordRuns').then((m) => m?.RecordRunsComponent ?? null);
    return this.recordRuns;
  }

  private async load<T>(exposedModule: string): Promise<T | null> {
    if (!this.configured) {
      return null;
    }
    this.publishBridge();
    try {
      return await loadRemoteModule<T>({ remoteEntry: this.config.automationRemoteUrl, exposedModule });
    } catch (err) {
      console.warn('The Automation module could not be loaded.', err);
      // Let the next visit try again (the remote may have been starting up).
      this.routes = null;
      this.recordRuns = null;
      return null;
    }
  }

  private publishBridge(): void {
    window.__projectyHost = {
      apiBase: () => this.config.baseUrl,
      accessToken: () => this.auth.accessToken(),
      refresh: () => firstValueFrom(this.auth.refresh()).catch(() => null),
      portalId: () => this.active.portalId(),
      portalSlug: () => this.active.portal()?.slug ?? null,
      can: (permission) => this.active.can(permission as Permission),
      timeZone: () => this.active.timeZone(),
      user: () => {
        const me = this.auth.me();
        return me ? { id: me.id, name: me.fullName } : null;
      },
    };
  }
}
