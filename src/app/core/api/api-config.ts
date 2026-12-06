import { Injectable } from '@angular/core';

/**
 * Where the browser sends API calls. It is read once at startup from /config.json, a file that is written when the app is
 * built or started (scripts/write-config.mjs for ng serve and ng build, the container entrypoint for the Docker image) from
 * the API_GATEWAY_URL variable. Empty means the same site as the page, which needs a proxy or rewrite that forwards /api.
 */
@Injectable({ providedIn: 'root' })
export class ApiConfig {
  private base = '';
  private remote = '';

  get baseUrl(): string {
    return this.base;
  }

  /** The Automation micro-frontend's remoteEntry.json; empty when the module is not deployed. */
  get automationRemoteUrl(): string {
    return this.remote;
  }

  async load(): Promise<void> {
    try {
      const response = await fetch('config.json', { cache: 'no-store' });
      if (!response.ok) {
        return;
      }
      const config = (await response.json()) as { apiBaseUrl?: string; automationRemoteUrl?: string };
      this.base = (config.apiBaseUrl ?? '').trim().replace(/\/+$/, '');
      this.remote = (config.automationRemoteUrl ?? '').trim();
    } catch {
      // No config file (or a host that answers every path with the app's page): calls stay relative to this site.
    }
  }
}
