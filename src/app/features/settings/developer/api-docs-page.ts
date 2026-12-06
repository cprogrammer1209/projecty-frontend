import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, ViewEncapsulation, computed, inject, signal } from '@angular/core';

import { ApiConfig } from '../../../core/api/api-config';
import { CodeBlock } from './code-block';
import { Endpoint, OaDocument, endpointsOf } from './openapi';

/** Where each service publishes the docs of the endpoints an API key may call (only those carry @PublicApi). */
const DOC_URLS = ['/api/docs/public', '/api/work/docs/public'];

const ERRORS: [string, string, string][] = [
  ['400', 'VALIDATION_FAILED', 'A field is missing or invalid. details names the fields.'],
  ['401', 'UNAUTHORIZED', 'The API key is missing, wrong, expired or revoked.'],
  ['403', 'FORBIDDEN', 'The key does not have the permission this endpoint needs.'],
  ['403', 'API_KEY_ENDPOINT_NOT_ALLOWED', 'The endpoint is not part of the API an API key can call.'],
  ['404', '*_NOT_FOUND', 'The record does not exist in the key\'s portal.'],
  ['429', 'RATE_LIMITED', 'Too many requests. Wait for the number of seconds in Retry-After.'],
];

/**
 * Settings → Developer → API docs. Reads the OpenAPI documents the services publish for API keys (their endpoints, the
 * permission each needs, the fields to send and a sample of what comes back) and shows them. Nothing about the API is
 * written here, so the page is always what actually works.
 */
@Component({
  selector: 'py-api-docs-page',
  imports: [CodeBlock],
  templateUrl: './api-docs-page.html',
  styleUrl: './developer.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiDocsPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfig);

  protected readonly errors = ERRORS;
  protected readonly baseUrl = this.config.baseUrl || location.origin;
  protected readonly endpoints = signal<Endpoint[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly open = signal<string | null>(null);
  protected readonly tag = signal<string | null>(null);

  protected readonly tags = computed(() => {
    const counts = new Map<string, number>();
    for (const e of this.endpoints() ?? []) counts.set(e.tag, (counts.get(e.tag) ?? 0) + 1);
    return [...counts].map(([name, count]) => ({ name, count }));
  });
  protected readonly shown = computed(() => {
    const list = this.endpoints() ?? [];
    const tag = this.tag();
    return tag ? list.filter((e) => e.tag === tag) : list;
  });
  protected readonly sections = computed(() => {
    const groups = new Map<string, Endpoint[]>();
    for (const e of this.shown()) groups.set(e.tag, [...(groups.get(e.tag) ?? []), e]);
    return [...groups].map(([name, items]) => ({ name, items }));
  });
  protected readonly authExample = `curl "${this.baseUrl}/api/work/projects" \\\n  -H "Authorization: Bearer pyk_YOUR_KEY"`;
  protected readonly errorExample = JSON.stringify(
    { success: false, error: { code: 'FORBIDDEN', message: "You don't have permission to do this." } },
    null,
    2,
  );

  ngOnInit(): void {
    Promise.all(DOC_URLS.map((url) => new Promise<OaDocument>((resolve, reject) => this.http.get<OaDocument>(url).subscribe({ next: resolve, error: reject }))))
      .then((docs) => this.endpoints.set(endpointsOf(docs, this.baseUrl)))
      .catch(() => this.failed.set(true));
  }

  protected toggle(id: string): void {
    this.open.update((current) => (current === id ? null : id));
  }
}
