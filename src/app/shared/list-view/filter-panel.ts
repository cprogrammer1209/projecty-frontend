import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';

import { DATE_TOKENS, FieldDef, OPS, OP_LABEL, QueryOperator, QueryRule, defaultOp, needsValue, usableRule } from '../../core/list-query/list-query';
import { TvUiIcon } from '../../features/tasks/view/tv-glyph';
import { ListViewSession } from './list-view-session';

interface Draft {
  match: 'ALL' | 'ANY';
  rules: QueryRule[];
}

/**
 * The Filters panel on the right: "match all / any of these rules", one row per rule (field, operator, value by type),
 * Apply (runs the filter and closes the panel), Clear all and Save as view. It is not modal: while it is open the page makes room for it (body.lv-open) so the
 * list and its toolbar stay visible and usable. Nothing is filtered here; Apply changes the session, which asks the server.
 */
@Component({
  selector: 'py-filter-panel',
  imports: [TvUiIcon, NgTemplateOutlet],
  template: `
    @if (session().panelOpen()) {
      <aside class="lv-panel" role="dialog" aria-label="Filters" (keydown.escape)="close()" (keydown.enter)="onEnter($event)">
        <header class="lv-ph"><h2>Filters</h2><span class="sp"></span><button type="button" class="ibtn" aria-label="Close filters" data-r="close" (click)="close()"><py-tv-icon n="x" /></button></header>
        <div class="lv-pb">
          <p class="lv-match">Show rows that match
            <select class="py-select" aria-label="Match all or any" data-r="match" (change)="setMatch($any($event.target).value)">
              <option value="ALL" [selected]="draft().match !== 'ANY'">all</option>
              <option value="ANY" [selected]="draft().match === 'ANY'">any</option>
            </select> of these rules</p>
          <div class="lv-rules">
            @for (r of draft().rules; track $index; let i = $index) {
              @let f = fieldOf(r.field);
              <div class="lv-rule" [class.focus]="session().panelFocus() === i" [attr.data-i]="i">
                <select class="py-select" aria-label="Field" data-r="field" (change)="setField(i, $any($event.target).value)">
                  @if (defaultFields().length) {
                    <optgroup label="Default fields">@for (x of defaultFields(); track x.field) { <option [value]="x.field" [selected]="x.field === r.field">{{ x.label }}</option> }</optgroup>
                  }
                  @if (customFields().length) {
                    <optgroup label="Custom fields">@for (x of customFields(); track x.field) { <option [value]="x.field" [selected]="x.field === r.field">{{ x.label }}</option> }</optgroup>
                  }
                </select>
                <select class="py-select" aria-label="Operator" data-r="op" (change)="setOp(i, $any($event.target).value)">
                  @for (op of opsOf(f); track op) { <option [value]="op" [selected]="op === r.op">{{ opLabel[op] }}</option> }
                </select>
                <button type="button" class="ibtn" aria-label="Remove rule" data-r="rm" (click)="removeRule(i)"><py-tv-icon n="x" [size]="12" /></button>
                @if (f && needs(r.op)) {
                  <div class="lv-val">
                    @switch (f.type) {
                      @case ('TEXT') {
                        <input class="py-input" data-r="v" placeholder="Value" aria-label="Value" [value]="str(r.value)" (input)="setValue(i, $any($event.target).value || null)" />
                      }
                      @case ('NUMBER') {
                        @if (r.op === 'between') {
                          <span class="lv-range">
                            <input class="py-input" type="number" step="any" data-r="v" aria-label="From" [value]="range(r.value, 'from')" (input)="setRange(i, 'from', $any($event.target).value)" />
                            <span>and</span>
                            <input class="py-input" type="number" step="any" data-r="v" aria-label="To" [value]="range(r.value, 'to')" (input)="setRange(i, 'to', $any($event.target).value)" />
                          </span>
                        } @else {
                          <input class="py-input" type="number" step="any" data-r="v" aria-label="Value" [value]="str(r.value)" (input)="setValue(i, $any($event.target).value === '' ? null : +$any($event.target).value)" />
                        }
                      }
                      @case ('DATE') {
                        @if (r.op === 'between') {
                          <span class="lv-range">
                            <ng-container *ngTemplateOutlet="date; context: { i: i, key: 'from', v: range(r.value, 'from') }" />
                            <span>and</span>
                            <ng-container *ngTemplateOutlet="date; context: { i: i, key: 'to', v: range(r.value, 'to') }" />
                          </span>
                        } @else {
                          <ng-container *ngTemplateOutlet="date; context: { i: i, key: '', v: str(r.value) }" />
                        }
                      }
                      @default {
                        <button type="button" class="lv-pick" data-r="pick" aria-haspopup="true" (click)="togglePick(i)">
                          @if (list(r.value).length) { {{ session().valueText(r.field, list(r.value)) }} } @else { <span class="mut">Choose…</span> }
                        </button>
                        @if (openPick() === i) {
                          <div class="lv-options" role="listbox" aria-multiselectable="true">
                            @for (o of session().optionsOf(f); track o.id) {
                              <label class="lv-opt"><input type="checkbox" [checked]="list(r.value).includes(o.id)" (change)="toggleOption(i, o.id, $any($event.target).checked)" /><span>{{ o.label }}</span></label>
                            } @empty { <p class="lv-note">Nothing to choose from yet.</p> }
                          </div>
                        }
                      }
                    }
                  </div>
                }
              </div>
            }
          </div>
          <button type="button" class="tb lv-add" data-r="add" (click)="addRule()"><py-tv-icon n="plus" [size]="12" />Add rule</button>
          <p class="lv-note">The list is filtered by the server, on the standard fields and on custom fields. A rule without a value is ignored.</p>
        </div>
        <footer class="lv-pf">
          <button type="button" class="tb" data-r="clearall" (click)="clearAll()">Clear all</button><span class="sp"></span>
          <button type="button" class="tb" data-r="save" (click)="saveAsView()">Save as view…</button>
          <button type="button" class="tb pri" data-r="apply" (click)="apply()">Apply</button>
        </footer>
      </aside>
    }
    <ng-template #date let-i="i" let-key="key" let-v="v">
      <span class="lv-date">
        <select class="py-select" aria-label="Date" data-r="tok" (change)="setDateToken(i, key, $any($event.target).value)">
          <option value="" [selected]="!isToken(v)">Pick a date…</option>
          @for (t of tokens; track t[0]) { <option [value]="t[0]" [selected]="v === t[0]">{{ t[1] }}</option> }
        </select>
        @if (!isToken(v)) { <input class="py-input" type="date" data-r="v" aria-label="Date" [value]="v" (change)="setDateValue(i, key, $any($event.target).value)" /> }
      </span>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterPanel {
  readonly session = input.required<ListViewSession>();

  protected readonly draft = signal<Draft>({ match: 'ALL', rules: [] });
  protected readonly openPick = signal<number | null>(null);
  protected readonly opLabel = OP_LABEL;
  protected readonly tokens = DATE_TOKENS;
  protected readonly defaultFields = computed(() => this.session().fields().filter((f) => f.source === 'default'));
  protected readonly customFields = computed(() => this.session().fields().filter((f) => f.source === 'custom'));
  protected readonly needs = needsValue;

  constructor() {
    // fill the draft from the working copy whenever the panel opens or the working copy changes underneath (a view was picked)
    effect(() => {
      const s = this.session();
      if (!s.panelOpen()) return;
      const c = s.cfg();
      this.draft.set({ match: c.match, rules: c.rules.length ? c.rules.map((r) => ({ ...r })) : [this.blank()] });
      this.openPick.set(null);
    });
    // one right-hand panel at a time; the page makes room for whichever is open (the Columns panel is wider)
    effect(() => {
      const s = this.session();
      if (s.panelOpen() && s.columnsOpen()) untracked(() => s.columnsOpen.set(false));
    });
    effect(() => {
      const s = this.session();
      document.body.classList.toggle('lv-open', s.anyPanelOpen());
      if (s.columnsOpen()) document.body.style.setProperty('--lv-w', 'min(640px, 100vw)');
      else document.body.style.removeProperty('--lv-w');
    });
    inject(DestroyRef).onDestroy(() => {
      document.body.classList.remove('lv-open');
      document.body.style.removeProperty('--lv-w');
    });
  }

  protected fieldOf(id: string): FieldDef | undefined {
    return this.session().fieldOf(id);
  }

  protected opsOf(f: FieldDef | undefined): QueryOperator[] {
    return f ? OPS[f.type] : [];
  }

  protected str(v: unknown): string {
    return v === null || v === undefined || typeof v === 'object' ? '' : String(v);
  }

  protected list(v: unknown): string[] {
    return Array.isArray(v) ? v.map(String) : [];
  }

  protected range(v: unknown, key: 'from' | 'to'): string {
    const r = v as { from?: unknown; to?: unknown } | null;
    return r && typeof r === 'object' ? this.str(r[key]) : '';
  }

  protected isToken(v: string): boolean {
    return DATE_TOKENS.some(([t]) => t === v);
  }

  private blank(): QueryRule {
    const f = this.session().fields().find((x) => !x.pinned) ?? this.session().fields()[0];
    return { field: f?.field ?? '', op: f ? defaultOp(f.type) : 'contains', value: null };
  }

  private patchRule(i: number, fn: (r: QueryRule) => QueryRule): void {
    this.draft.update((d) => ({ ...d, rules: d.rules.map((r, n) => (n === i ? fn(r) : r)) }));
  }

  protected setMatch(v: string): void {
    this.draft.update((d) => ({ ...d, match: v === 'ANY' ? 'ANY' : 'ALL' }));
  }

  protected setField(i: number, field: string): void {
    const f = this.fieldOf(field);
    if (f) this.patchRule(i, () => ({ field, op: defaultOp(f.type), value: null }));
    this.openPick.set(null);
  }

  protected setOp(i: number, op: string): void {
    this.patchRule(i, (r) => {
      const wasRange = !!r.value && typeof r.value === 'object' && !Array.isArray(r.value);
      return { ...r, op: op as QueryOperator, value: (op === 'between') !== wasRange ? null : r.value };
    });
  }

  protected setValue(i: number, value: unknown): void {
    this.patchRule(i, (r) => ({ ...r, value }));
  }

  protected setRange(i: number, key: 'from' | 'to', raw: string): void {
    this.patchRule(i, (r) => ({ ...r, value: { ...(r.value && typeof r.value === 'object' && !Array.isArray(r.value) ? (r.value as object) : {}), [key]: raw === '' ? null : +raw } }));
  }

  protected setDateToken(i: number, key: string, token: string): void {
    this.setDate(i, key, token || null);
  }

  protected setDateValue(i: number, key: string, iso: string): void {
    this.setDate(i, key, iso || null);
  }

  private setDate(i: number, key: string, v: string | null): void {
    this.patchRule(i, (r) => ({ ...r, value: key ? { ...(r.value && typeof r.value === 'object' && !Array.isArray(r.value) ? (r.value as object) : {}), [key]: v } : v }));
  }

  protected togglePick(i: number): void {
    this.openPick.update((p) => (p === i ? null : i));
  }

  protected toggleOption(i: number, id: string, on: boolean): void {
    this.patchRule(i, (r) => {
      const cur = this.list(r.value);
      return { ...r, value: on ? [...cur, id] : cur.filter((x) => x !== id) };
    });
  }

  protected addRule(): void {
    this.draft.update((d) => ({ ...d, rules: [...d.rules, this.blank()] }));
  }

  protected removeRule(i: number): void {
    this.draft.update((d) => {
      const rules = d.rules.filter((_, n) => n !== i);
      return { ...d, rules: rules.length ? rules : [this.blank()] };
    });
    this.openPick.set(null);
  }

  private commit(): void {
    const d = this.draft();
    this.session().change({ match: d.match, rules: d.rules.filter(usableRule).map(({ field, op, value }) => ({ field, op, value: needsValue(op) ? value : null })) }, 'filter');
  }

  /** Apply runs the filter on the server and closes the panel. */
  protected apply(): void {
    this.commit();
    this.session().panelOpen.set(false);
  }

  /** Clearing keeps the panel open, to build a new filter. */
  protected clearAll(): void {
    this.draft.set({ match: 'ALL', rules: [this.blank()] });
    this.commit();
  }

  protected saveAsView(): void {
    this.apply();
    this.session().dialog.set({ mode: 'new' });
  }

  protected close(): void {
    this.session().panelOpen.set(false);
  }

  protected onEnter(e: Event): void {
    if ((e.target as HTMLElement).matches('input')) {
      e.preventDefault();
      this.apply();
    }
  }
}
