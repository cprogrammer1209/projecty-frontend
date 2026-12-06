import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ListViewBar } from '../../../shared/list-view/list-view-bar';
import { ListViewChips } from '../../../shared/list-view/list-view-chips';
import { TvUiIcon } from './tv-glyph';
import { TvStore } from './tv-store';

/** The view switcher and Filter button, search, a slot for screen buttons (Lists, Trash), Display and New task; below it the filter chips. */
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

  protected openDisplay(anchor: HTMLElement): void {
    const open = this.store.toolbarMenu();
    this.store.menu.set(null);
    this.store.toolbarMenu.set(open ? null : { kind: 'display', anchor });
  }
}
