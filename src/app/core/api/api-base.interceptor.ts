import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { ApiConfig } from './api-config';

/**
 * Sends /api calls straight to the API gateway when one is configured. It runs after the other interceptors, which
 * still see the relative path. withCredentials makes the browser send and store the refresh-token cookie on these
 * cross-origin calls.
 */
export const apiBaseInterceptor: HttpInterceptorFn = (req, next) => {
  const base = inject(ApiConfig).baseUrl;
  if (!base || !req.url.startsWith('/api/')) {
    return next(req);
  }
  return next(req.clone({ url: base + req.url, withCredentials: true }));
};
