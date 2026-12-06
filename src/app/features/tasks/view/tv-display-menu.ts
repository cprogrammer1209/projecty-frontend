import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { ListViewDisplay } from '../../../shared/list-view/list-view-display';
import { TvUiIcon } from './tv-glyph';
import { TvGroupId, TvView } from './tv-model';
import { TvPopup } from './tv-popup';
import { TvStore } from './tv-store';

/** The Display popover: List or Board, the grouping, what to show (Subtasks, Archived lists, Closed tasks), and the Columns and Sort. */
@Component({
  selector: 'py-tv-display-menu',
  imports: [TvPopup, TvUiIcon, ListViewDisplay],
  template: `
    <py-tv-popup [anchor]="anchor()" [alignEnd]="true" cls="disp" (closed)="closed.emit()">
      <div class="pop-t">View</div>
      <div class="seg">
        <button type="button" data-dv="list" [class.on]="store.view() === 'list'" (click)="view('list')"><py-tv-icon n="list" />List</button>
        <button type="button" data-dv="board" [class.on]="store.view() === 'board'" (click)="view('board')"><py-tv-icon n="board" />Board</button>
      </div>
      <div class="pop-t">Grouping</div>
      @for (g of store.groupChoices(); track g.id) {
        <button type="button" class="di" [class.on]="store.group() === g.id" [attr.data-dg]="g.id" (click)="group(g.id)">{{ g.label }}@if (store.group() === g.id) { <span class="pop-tick">✓</span> }</button>
      }
      <div class="pop-t">Show</div>
      <label class="di"><input type="checkbox" id="show-sub" [checked]="!!store.show().subtasks" (change)="toggle('subtasks', $any($event.target).checked)" /><span>Subtasks</span></label>
      @if (!store.source.portal && hasArchived()) {
        <label class="di"><input type="checkbox" id="show-archived" [checked]="!!store.show().archivedLists" (change)="toggle('archivedLists', $any($event.target).checked)" /><span>Archived lists</span></label>
      }
      @if (store.source.mine) {
        <label class="di"><input type="checkbox" id="show-closed" [checked]="!!store.show().closed" (change)="toggle('closed', $any($event.target).checked)" /><span>Closed tasks</span></label>
      }
      <py-lv-display [session]="store.session" [defaults]="defaultColumns()" />
    </py-tv-popup>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TvDisplayMenu {
  readonly anchor = input.required<HTMLElement>();
  readonly closed = output<void>();
  protected readonly store = inject(TvStore);
  protected readonly hasArchived = computed(() => !!this.store.data()?.lists.some((l) => l.archived));
  protected readonly defaultColumns = computed(() => ['key', 'status', 'title', ...(this.store.source.portal ? ['project'] : []), 'owners', 'dueDate']);

  protected view(v: TvView): void {
    this.store.session.change({ mode: v }, 'mode');
  }

  protected group(g: TvGroupId): void {
    this.store.session.change({ groupBy: g }, 'group');
  }

  protected toggle(which: 'subtasks' | 'archivedLists' | 'closed', on: boolean): void {
    this.store.session.change({ show: { ...this.store.show(), [which]: on } }, 'show');
  }
}
