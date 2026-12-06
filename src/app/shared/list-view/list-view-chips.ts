import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TvUiIcon } from '../../features/tasks/view/tv-glyph';
import { ListViewSession } from './list-view-session';

/**
 * The removable filter chips of a list (one per rule; a click opens the Filters panel on it) and, when the working copy
 * differs from the selected view, the "View changed" bar with Save changes, Save as new view and Reset. Content given to
 * the component (for example the search chip of the Tasks list) shows before the rule chips.
 */
@Component({
  selector: 'py-lv-chips',
  imports: [TvUiIcon],
  template: `
    @let s = session();
    @if (s.loaded() && (hasExtra() || s.activeRules().length || s.dirty())) {
      <div class="fbar" id="tv-chips">
        <ng-content />
        @for (c of s.activeRules(); track c.index) {
          <span class="fc" [attr.data-chip]="c.index">
            <button type="button" class="lv-chip" title="Edit this filter" (click)="s.panelFocus.set(c.index); s.panelOpen.set(true)">{{ s.textOfRule(c.rule) }}</button>
            <button type="button" class="ibtn" [attr.data-clearf]="c.index" aria-label="Remove this filter" (click)="s.removeRule(c.index)"><py-tv-icon n="x" [size]="10" /></button>
          </span>
        }
        @if (hasExtra() || s.activeRules().length) {
          <button class="fc add" type="button" (click)="s.panelOpen.set(true)"><py-tv-icon n="plus" [size]="11" />Filter</button>
          <button class="fc add" type="button" id="f-clear" (click)="clear()">Clear filters</button>
        }
        @if (s.dirty()) {
          <span class="lv-mod"><span class="lv-dot"></span>View changed
            @if (s.canSaveChanges()) { <button type="button" class="fc add" id="view-save" (click)="s.saveChanges()">Save changes</button> }
            <button type="button" class="fc add" id="view-saveas" (click)="s.dialog.set({ mode: 'new' })">Save as new view…</button>
            <button type="button" class="fc add" id="view-reset" (click)="s.reset()">Reset</button>
          </span>
        }
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListViewChips {
  readonly session = input.required<ListViewSession>();
  /** True when the screen has chips of its own (the Tasks search text), so the bar shows even without rules. */
  readonly hasExtra = input(false);
  /** "Clear filters" also clears the screen's own chips. */
  readonly cleared = input<(() => void) | null>(null);

  protected clear(): void {
    this.cleared()?.();
    this.session().change({ rules: [] }, 'filter');
  }
}
