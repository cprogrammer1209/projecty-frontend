import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ListViewBar } from '../../../shared/list-view/list-view-bar';
import { ListViewChips } from '../../../shared/list-view/list-view-chips';
import { TvUiIcon } from './tv-glyph';
import { TvStore } from './tv-store';

/** The view switcher and Filter button, search, a slot for screen buttons (Lists, Trash), List/Board and Group by, Display and New task; below it the filter chips. */
@Component({
  selector: 'py-tv-toolbar',
  imports: [TvUiIcon, ListViewBar, ListViewChips],
  templateUrl: './tv-toolbar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TvToolbar {
  protected readonly store = inject(TvStore);

  /** "Clear filters" also clears the search text. */
  protected readonly clearSearch = (): void => this.store.state.q.set('');

  /** List or Board and Group by sit next to Display and apply at once. */
  protected setView(mode: 'list' | 'board'): void {
    this.store.session.change({ mode }, 'mode');
  }

  protected setGroup(group: string): void {
    this.store.session.change({ groupBy: group }, 'group');
  }

  /** Display opens the right-hand panel directly (the show options and the columns). */
  protected openDisplay(): void {
    this.store.menu.set(null);
    this.store.session.columnsOpen.set(!this.store.session.columnsOpen());
  }
}
