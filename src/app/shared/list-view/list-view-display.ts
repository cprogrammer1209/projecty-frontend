import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { FieldDef } from '../../core/list-query/list-query';
import { TvUiIcon } from '../../features/tasks/view/tv-glyph';
import { ListViewSession } from './list-view-session';

/** The Columns and Sort sections of a Display menu: tick, reorder (custom fields too), reset, and the sort field and direction. */
@Component({
  selector: 'py-lv-display',
  imports: [TvUiIcon],
  template: `
    @let s = session();
    <div class="pop-t">Columns</div>
    <div class="lv-cols">
      @for (f of rows(); track f.field) {
        @let on = isOn(f.field);
        <div class="lv-col" [class.on]="on" [attr.data-f]="f.field">
          <label>
            <input type="checkbox" [attr.data-lvcol]="f.field" [checked]="on" [disabled]="!!f.pinned" (change)="toggle(f.field, $any($event.target).checked)" />
            <span>{{ f.label }}</span>@if (f.source === 'custom') { <em class="lv-cf">Custom</em> }
          </label>
          @if (on) {
            <span class="lv-mv">
              <button type="button" class="ibtn" [attr.data-lvmove]="'up:' + f.field" [attr.aria-label]="'Move ' + f.label + ' left'" [disabled]="ids()[0] === f.field" (click)="move(f.field, -1)"><py-tv-icon n="up" [size]="12" /></button>
              <button type="button" class="ibtn" [attr.data-lvmove]="'down:' + f.field" [attr.aria-label]="'Move ' + f.label + ' right'" [disabled]="ids()[ids().length - 1] === f.field" (click)="move(f.field, 1)"><py-tv-icon n="down" [size]="12" /></button>
            </span>
          }
        </div>
      }
    </div>
    <button type="button" class="di lv-resetcols" data-lvcols="reset" (click)="resetColumns()">Reset columns</button>
    <div class="pop-t">Sort</div>
    <div class="lv-sort">
      <select class="py-select" aria-label="Sort by" data-lvsort="field" (change)="setField($any($event.target).value)">
        <option value="" [selected]="!s.cfg().sort">Default order</option>
        @for (f of sortable(); track f.field) { <option [value]="f.field" [selected]="s.cfg().sort?.field === f.field">{{ f.label }}</option> }
      </select>
      <span class="seg">
        <button type="button" data-lvsort="asc" [class.on]="s.cfg().sort?.dir !== 'desc'" [disabled]="!s.cfg().sort" (click)="setDir('asc')">Asc</button>
        <button type="button" data-lvsort="desc" [class.on]="s.cfg().sort?.dir === 'desc'" [disabled]="!s.cfg().sort" (click)="setDir('desc')">Desc</button>
      </span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListViewDisplay {
  readonly session = input.required<ListViewSession>();
  /** The default column set, for "Reset columns". */
  readonly defaults = input.required<string[]>();

  protected readonly ids = computed(() => this.session().columns().map((f) => f.field));
  /** Chosen columns first, in order, then the rest of the catalogue. */
  protected readonly rows = computed<FieldDef[]>(() => {
    const on = this.session().columns();
    return [...on, ...this.session().fields().filter((f) => !this.ids().includes(f.field))];
  });
  protected readonly sortable = computed(() => this.session().fields().filter((f) => f.sortable));

  protected isOn(field: string): boolean {
    return this.ids().includes(field);
  }

  protected toggle(field: string, on: boolean): void {
    this.session().setColumns(on ? [...this.ids(), field] : this.ids().filter((x) => x !== field));
  }

  protected move(field: string, by: number): void {
    const ids = [...this.ids()];
    const i = ids.indexOf(field);
    const j = i + by;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    this.session().setColumns(ids);
  }

  protected resetColumns(): void {
    this.session().setColumns([...this.defaults()]);
  }

  protected setField(field: string): void {
    this.session().change({ sort: field ? { field, dir: this.session().cfg().sort?.dir ?? 'asc' } : null }, 'sort');
  }

  protected setDir(dir: 'asc' | 'desc'): void {
    const s = this.session().cfg().sort;
    if (s) this.session().change({ sort: { ...s, dir } }, 'sort');
  }
}
