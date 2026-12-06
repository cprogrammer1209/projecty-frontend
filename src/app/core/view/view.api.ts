import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { unwrap } from '../api/api-error';
import { AppResponse } from '../api/api.types';
import { ViewConfig } from '../list-query/list-query';

export type ViewEntity = 'PROJECT' | 'TASK';

/** A saved view of a list. Work stores only the owner's id; the name comes from PortalPeople. */
export interface SavedView {
  id: string;
  entityType: ViewEntity;
  name: string;
  shared: boolean;
  config: Partial<ViewConfig>;
  /** Built in (id `sys:*`): cannot be changed, only copied. */
  system: boolean;
  mine: boolean;
  ownerUserId: string | null;
  canEdit: boolean;
  /** A custom field it used was deleted, so a rule or column was dropped. */
  modified?: boolean;
}

export interface ViewInput {
  entityType: ViewEntity;
  name: string;
  shared: boolean;
  config: ViewConfig;
}

/** The Work service: saved views of the Projects and Tasks lists (`/api/work/views`). */
@Injectable({ providedIn: 'root' })
export class ViewApi {
  private readonly http = inject(HttpClient);

  list(entityType: ViewEntity): Observable<SavedView[]> {
    return this.http.get<AppResponse<SavedView[]>>('/api/work/views', { params: new HttpParams().set('entityType', entityType) }).pipe(unwrap());
  }

  create(input: ViewInput): Observable<SavedView> {
    return this.http.post<AppResponse<SavedView>>('/api/work/views', input).pipe(unwrap());
  }

  update(id: string, input: ViewInput): Observable<SavedView> {
    return this.http.put<AppResponse<SavedView>>(`/api/work/views/${id}`, input).pipe(unwrap());
  }

  remove(id: string): Observable<void> {
    return this.http.delete<AppResponse<void>>(`/api/work/views/${id}`).pipe(unwrap());
  }
}
