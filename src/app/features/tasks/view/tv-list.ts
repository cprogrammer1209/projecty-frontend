import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { TvGlyph, TvUiIcon } from './tv-glyph';
import { TvQuickAdd } from './tv-quick-add';
import { TvRow } from './tv-row';
import { TvStore } from './tv-store';

/** The grouped list: a header per group (fold caret, icon, count, add), 36px rows, a quick add form, and a New task row. */
@Component({
  selector: 'py-tv-list',
  imports: [TvGlyph, TvUiIcon, TvRow, TvQuickAdd],
  templateUrl: './tv-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TvList {
  protected readonly store = inject(TvStore);

  /** A row is as wide as its columns (the title at least 300px); when the page is narrower the list scrolls sideways instead of squeezing them. */
  protected readonly listMin = computed(() => 10 + 20 + this.store.session.columns().reduce((n, f) => n + 10 + (f.pinned ? 300 : f.width || 120), 0) + 12 + 14);
}
