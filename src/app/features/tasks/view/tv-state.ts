import { signal } from '@angular/core';

import { TvGroupId } from './tv-model';

/**
 * What one screen remembers about its task view that is not part of the list's view settings: which groups are folded
 * (kept in localStorage `py-tv-<key>`) and the search text. The filters, columns, sort, grouping and List / Board live in the
 * list-view session (and its saved views). A screen creates one per tab and hands it to the view, so switching tabs keeps each
 * tab's folds and search; `defaults` are what a view starts from.
 */
export class TvState {
  readonly fold = signal<Record<string, boolean>>({});
  readonly q = signal('');

  constructor(
    readonly key: string,
    readonly defaults: { group: TvGroupId; showSub: boolean },
  ) {
    try {
      const saved = JSON.parse(localStorage.getItem(`py-tv-${key}`) ?? 'null') as Partial<{ fold: Record<string, boolean> }> | null;
      if (saved?.fold && typeof saved.fold === 'object') this.fold.set(saved.fold);
    } catch {
      /* not remembered */
    }
  }

  save(): void {
    try {
      localStorage.setItem(`py-tv-${this.key}`, JSON.stringify({ fold: this.fold() }));
    } catch {
      /* not remembered */
    }
  }
}
