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
  private docs = '';

  get baseUrl(): string {
    return this.base;
  }

  /** The Automation micro-frontend's remoteEntry.json; empty when the module is not deployed. */
  get automationRemoteUrl(): string {
    return this.remote;
  }

  /** The API docs site (api-docs/); empty hides the link in Settings > Developer. */
  get apiDocsUrl(): string {
    return this.docs;
  }

  async load(): Promise<void> {
    try {
      const response = await fetch('config.json', { cache: 'no-store' });
      if (!response.ok) {
        return;
      }
      const config = (await response.json()) as { apiBaseUrl?: string; automationRemoteUrl?: string; apiDocsUrl?: string };
      this.base = (config.apiBaseUrl ?? '').trim().replace(/\/+$/, '');
      this.remote = (config.automationRemoteUrl ?? '').trim();
      this.docs = (config.apiDocsUrl ?? '').trim();
    } catch {
      // No config file (or a host that answers every path with the app's page): calls stay relative to this site.
    }
  }
}
