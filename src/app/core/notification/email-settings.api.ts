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

/** The saved account. The password is never returned, only whether one is saved. */
export interface EmailSettings {
  configured: boolean;
  provider: EmailProviderKey | null;
  host: string | null;
  port: number | null;
  security: MailSecurity | null;
  username: string | null;
  passwordSet: boolean;
  fromEmail: string | null;
  fromName: string | null;
  enabled: boolean;
  verifiedAt: string | null;
  updatedAt: string | null;
}

export interface EmailSettingsUpdate {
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

/** The Notification service: the active portal's own email account. Served under /api/notifications/settings/email. */
@Injectable({ providedIn: 'root' })
export class EmailSettingsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/notifications/settings/email';

  providers(): Observable<EmailProvider[]> {
    return this.http.get<AppResponse<EmailProvider[]>>(`${this.base}/providers`).pipe(unwrap());
  }

  get(): Observable<EmailSettings> {
    return this.http.get<AppResponse<EmailSettings>>(this.base).pipe(unwrap());
  }

  save(request: EmailSettingsUpdate): Observable<EmailSettings> {
    return this.http.put<AppResponse<EmailSettings>>(this.base, request).pipe(unwrap());
  }

  remove(): Observable<unknown> {
    return this.http.delete<AppResponse<unknown>>(this.base).pipe(unwrap());
  }

  test(to: string): Observable<EmailTestResult> {
    return this.http.post<AppResponse<EmailTestResult>>(`${this.base}/test`, { to }).pipe(unwrap());
  }
}
