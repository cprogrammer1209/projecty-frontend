import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { unwrap } from '../api/api-error';
import { AppResponse } from '../api/api.types';

/** An API key as listed (the backend's ApiKeyResponseDTO). The secret is never part of it. */
export interface ApiKey {
  id: string;
  name: string;
  /** The first characters of the secret, to recognise the key. */
  prefix: string;
  permissions: string[];
  createdBy: string;
  createdByName: string | null;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
}

export interface ApiKeyCreate {
  name: string;
  /** Days until the key stops working, or null for never. */
  expiresInDays: number | null;
  permissions: string[];
}

/** The response to creating a key: the only time the secret is shown. */
export interface ApiKeyCreated {
  key: ApiKey;
  secret: string;
}

@Injectable({ providedIn: 'root' })
export class ApiKeyApi {
  private readonly http = inject(HttpClient);

  list(): Observable<ApiKey[]> {
    return this.http.get<AppResponse<ApiKey[]>>('/api/portal/api-keys').pipe(unwrap());
  }

  create(request: ApiKeyCreate): Observable<ApiKeyCreated> {
    return this.http.post<AppResponse<ApiKeyCreated>>('/api/portal/api-keys', request).pipe(unwrap());
  }

  revoke(id: string): Observable<ApiKey> {
    return this.http.delete<AppResponse<ApiKey>>(`/api/portal/api-keys/${id}`).pipe(unwrap());
  }
}
