import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { SavedView } from '../../core/view/view.api';
import { TvUiIcon } from '../../features/tasks/view/tv-glyph';
import { TvPopup } from '../../features/tasks/view/tv-popup';
import { Dialog } from '../ui/dialog/dialog';
import { ListViewSession } from './list-view-session';

/**
 * The view switcher and the Filter button of a list toolbar, plus the views menu (system views, my views, views shared
 * with the portal; rename, share, delete) and the save dialog. Put it where the old Filter button was.
 */
@Component({
  selector: 'py-lv-bar',
  imports: [TvUiIcon, TvPopup, Dialog, NgTemplateOutlet],
  template: `
    @let s = session();
    <button #vb class="tb lv-viewbtn" type="button" id="view-btn" aria-haspopup="true" title="Saved views" (click)="menu.set(!menu())">
      <py-tv-icon n="list" [size]="13" /><span class="lv-vname">{{ s.base()?.name ?? 'View' }}</span>@if (s.dirty()) { <span class="lv-dot" title="Changed since it was saved"></span> }
    </button>
    <button class="tb" type="button" id="filter-btn" aria-haspopup="dialog" (click)="s.panelOpen.set(!s.panelOpen())">
      <py-tv-icon n="filter" />Filter@if (s.activeRules().length) { <span class="lv-count">{{ s.activeRules().length }}</span> }
    </button>
    @if (menu()) {
      <py-tv-popup [anchor]="vb" cls="lv-vmenu" (closed)="menu.set(false)">
        <div class="pop-t">Views</div>
        @for (v of system(); track v.id) { <ng-container *ngTemplateOutlet="row; context: { v: v }" /> }
        @if (mine().length) {
          <div class="pop-t">My views</div>
          @for (v of mine(); track v.id) { <ng-container *ngTemplateOutlet="row; context: { v: v }" /> }
        }
        @if (others().length) {
          <div class="pop-t">Shared with the portal</div>
          @for (v of others(); track v.id) { <ng-container *ngTemplateOutlet="row; context: { v: v }" /> }
        }
        <div class="pop-f"><button type="button" class="tb" id="view-new" (click)="menu.set(false); s.dialog.set({ mode: 'new' })"><py-tv-icon n="plus" [size]="12" />Save current as a new view…</button></div>
      </py-tv-popup>
    }
    <ng-template #row let-v="v">
      <div class="lv-vrow" [class.on]="v.id === s.base()?.id" [attr.data-v]="v.id">
        <button type="button" class="lv-vpick" data-vact="pick" (click)="pick(v)">
          {{ v.name }}
          @if (v.shared) { <span class="chip">Shared{{ v.mine ? '' : ' by ' + s.ownerName(v) }}</span> }
          @if (v.modified) { <span class="chip" title="A field it used was deleted">Modified</span> }
          @if (v.id === s.base()?.id) { <span class="pop-tick">✓</span> }
        </button>
        @if (v.canEdit && !v.system) {
          <span class="lv-vact">
            <button type="button" class="ibtn" data-vact="rename" title="Rename" [attr.aria-label]="'Rename ' + v.name" (click)="menu.set(false); s.dialog.set({ mode: 'rename', view: v })">✎</button>
            <button type="button" class="ibtn" data-vact="share" [title]="v.shared ? 'Stop sharing' : 'Share with the portal'" [attr.aria-label]="(v.shared ? 'Stop sharing ' : 'Share ') + v.name" (click)="s.toggleShare(v)">{{ v.shared ? '⇥' : '⇢' }}</button>
            <button type="button" class="ibtn" data-vact="del" title="Delete" [attr.aria-label]="'Delete ' + v.name" (click)="s.remove(v)"><py-tv-icon n="x" [size]="11" /></button>
          </span>
        }
      </div>
    </ng-template>
    <py-dialog [open]="!!s.dialog()" label="Save view" (closed)="s.dialog.set(null)">
      @if (s.dialog(); as d) {
        <form class="tk-dlg lv-dialog" novalidate (submit)="$event.preventDefault(); submit(nm.value, sh.checked)">
          <h2>{{ d.mode === 'rename' ? 'Rename view' : 'Save as a view' }}</h2>
          @if (d.mode === 'new') { <p class="lead">A view keeps the filters, columns, sorting and grouping as they are now.</p> }
          <label class="lv-field"><span>Name</span><input #nm class="py-input" name="name" maxlength="60" autocomplete="off" placeholder="For example: My open tasks" [value]="d.view?.name ?? ''" /></label>
          <label class="lv-check"><input #sh type="checkbox" name="shared" [checked]="!!d.view?.shared" /><span><b>Share with everyone in this portal</b><small>Others can use this view, but only you (or an Admin) can change it.</small></span></label>
          @if (error()) { <p class="py-field__error" role="alert">{{ error() }}</p> }
          <div class="tk-dlg-actions">
            <button type="button" class="py-btn py-btn--secondary" (click)="s.dialog.set(null)">Cancel</button>
            <button type="submit" class="py-btn py-btn--primary" [disabled]="busy()">{{ d.mode === 'rename' ? 'Rename' : 'Save view' }}</button>
          </div>
        </form>
      }
    </py-dialog>
    @if (s.note(); as n) { <span class="lv-note-inline" role="status">{{ n }}</span> }
  `,
  styles: `:host { display: contents; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListViewBar {
  readonly session = input.required<ListViewSession>();
  protected readonly menu = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly system = computed(() => this.session().views().filter((v) => v.system));
  protected readonly mine = computed(() => this.session().views().filter((v) => v.mine && !v.system));
  protected readonly others = computed(() => this.session().views().filter((v) => !v.mine && !v.system));

  protected pick(v: SavedView): void {
    this.menu.set(false);
    this.session().applyView(v);
  }

  protected async submit(name: string, shared: boolean): Promise<void> {
    const s = this.session();
    const d = s.dialog();
    if (!d) return;
    if (!name.trim()) return this.error.set('Name the view.');
    this.busy.set(true);
    this.error.set(null);
    try {
      if (d.mode === 'rename' && d.view) await s.rename(d.view, name.trim(), shared);
      else await s.saveAs(name.trim(), shared);
      s.dialog.set(null);
    } catch (err) {
      this.error.set((err as Error).message);
    }
    this.busy.set(false);
  }
}
