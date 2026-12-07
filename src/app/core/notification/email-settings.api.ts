import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { unwrap } from '../api/api-error';
import { AppResponse } from '../api/api.types';

export type EmailProviderKey = 'GMAIL' | 'OUTLOOK' | 'ZOHO' | 'CUSTOM';
export type MailSecurity = 'STARTTLS' | 'SSL';

/** A provider preset (the Notification service's EmailProviderResponseDTO). `help` says how to get an app password. */
export interface EmailProvider {
  key: EmailProviderKey;
  label: string;
  host: string;
  port: number;
  security: MailSecurity;
  help: string;
}

/** One saved account. The password is never returned, only whether one is saved. */
export interface EmailAccount {
  id: string;
  name: string;
  /** The account used when a message does not name one. */
  isDefault: boolean;
  provider: EmailProviderKey;
  host: string;
  port: number;
  security: MailSecurity;
  username: string;
  passwordSet: boolean;
  fromEmail: string;
  fromName: string | null;
  enabled: boolean;
  verifiedAt: string | null;
  updatedAt: string;
}

export interface EmailAccountSave {
  name: string | null;
  provider: EmailProviderKey;
  host: string | null;
  port: number | null;
  security: MailSecurity | null;
  username: string;
  /** Blank keeps the saved password. */
  password: string;
  fromEmail: string;
  fromName: string | null;
  enabled: boolean;
}

export interface EmailTestResult {
  success: boolean;
  /** What the mail server answered, when it failed. */
  error: string | null;
}

/** The Notification service: the active portal's own email accounts. Served under /api/notifications/settings/email. */
@Injectable({ providedIn: 'root' })
export class EmailSettingsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/notifications/settings/email';

  providers(): Observable<EmailProvider[]> {
    return this.http.get<AppResponse<EmailProvider[]>>(`${this.base}/providers`).pipe(unwrap());
  }

  list(): Observable<EmailAccount[]> {
    return this.http.get<AppResponse<EmailAccount[]>>(`${this.base}/accounts`).pipe(unwrap());
  }

  create(request: EmailAccountSave): Observable<EmailAccount> {
    return this.http.post<AppResponse<EmailAccount>>(`${this.base}/accounts`, request).pipe(unwrap());
  }

  update(id: string, request: EmailAccountSave): Observable<EmailAccount> {
    return this.http.put<AppResponse<EmailAccount>>(`${this.base}/accounts/${id}`, request).pipe(unwrap());
  }

  makeDefault(id: string): Observable<EmailAccount> {
    return this.http.post<AppResponse<EmailAccount>>(`${this.base}/accounts/${id}/default`, {}).pipe(unwrap());
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete<AppResponse<unknown>>(`${this.base}/accounts/${id}`).pipe(unwrap());
  }

  test(id: string, to: string): Observable<EmailTestResult> {
    return this.http.post<AppResponse<EmailTestResult>>(`${this.base}/accounts/${id}/test`, { to }).pipe(unwrap());
  }
}
