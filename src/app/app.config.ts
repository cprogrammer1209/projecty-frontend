import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { apiBaseInterceptor } from './core/api/api-base.interceptor';
import { ApiConfig } from './core/api/api-config';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor, apiBaseInterceptor])),
    // Learn where the API gateway is, then restore the session from the refresh cookie before the first route guard runs.
    provideAppInitializer(() => {
      const apiConfig = inject(ApiConfig);
      const auth = inject(AuthService);
      return apiConfig.load().then(() => auth.restoreSession());
    }),
  ],
};
