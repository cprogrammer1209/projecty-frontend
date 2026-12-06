import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';

import { FieldDef, QueryShow } from '../../core/list-query/list-query';
import { TvUiIcon } from '../../features/tasks/view/tv-glyph';
import { ListViewSession } from './list-view-session';

/** The task lists' part of Display: the Show options (List/Board and Group by are in the toolbar). The Projects list has none (columns only). */
export interface DisplaySettings {
  show: QueryShow;
  showOptions: { key: keyof QueryShow; label: string }[];
}

const TYPE_NAME: Record<string, string> = { TEXT: 'Text', NUMBER: 'Number', DATE: 'Date', SELECT: 'Choice', MULTI: 'Multi-choice', USER: 'Person', BOOL: 'Yes/No' };

/**
 * The Display panel on the right (Columns only on the Projects list). With `settings` (the task lists) it starts with the Show options;
 * below them, in two panes: the columns shown, in order (drag a row to reorder it, or focus its grip and use the arrow
 * keys; × removes it), and every field of the module, default and custom (click + or drag a field into the left list to add it).
 * Nothing changes until Apply, which sends the columns and the settings in one change and closes the panel; Cancel and Esc leave the list as it was.
 */
@Component({
  selector: 'py-columns-panel',
  imports: [TvUiIcon],
  template: `
    @if (session().columnsOpen()) {
      <aside class="lv-panel lv-colpanel" role="dialog" [attr.aria-label]="settings() ? 'Display' : 'Columns'" (keydown.escape)="close()">
        <header class="lv-ph"><h2>{{ settings() ? 'Display' : 'Columns' }}</h2><span class="sp"></span><button type="button" class="ibtn" aria-label="Close" (click)="close()"><py-tv-icon n="x" /></button></header>
        @if (settings(); as st) {
          <div class="lv-dsp">
            @if (st.showOptions.length) {
              <div class="lv-dg"><span class="lv-dl">Show</span>
                <span class="lv-shows">
                  @for (o of st.showOptions; track o.key) {
                    <label><input type="checkbox" [attr.data-dshow]="o.key" [checked]="!!dShow()[o.key]" (change)="setShow(o.key, $any($event.target).checked)" /><span>{{ o.label }}</span></label>
                  }
                </span></div>
            }
          </div>
        }
        <div class="lv-two">
          <section class="lv-pane" aria-label="Columns shown">
            <h3>Shown <span class="lv-n">{{ draft().length }}</span></h3>
            <p class="lv-hint">Drag to reorder, or focus the grip and use the arrow keys.</p>
            <ul class="lv-sel" data-sel [class.over]="over()" (dragover)="onDragOver($event)" (dragleave)="onDragLeave($event)" (drop)="onDrop($event)">
              @for (id of draft(); track id; let i = $index) {
                @let f = fieldOf(id);
                @if (f) {
                  <li class="lv-srow" [class.pinned]="id === pin()" [class.dragging]="drag()?.id === id" [class.before]="dropAt() === i" [class.after]="dropAt() === draft().length && i === draft().length - 1"
                      draggable="true" [attr.data-f]="id" (dragstart)="onDragStart($event, id, 'sel')" (dragend)="onDragEnd()">
                    <button type="button" class="lv-grip" data-grip [attr.aria-label]="'Drag to move ' + f.label + '; the arrow keys also move it'" (keydown)="onGripKey($event, id)">⋮⋮</button>
                    <span class="lv-sl">{{ f.label }}</span>
                    @if (f.source === 'custom') { <em class="lv-cf">Custom</em> }
                    @if (id === pin()) { <em class="lv-cf">Always shown</em> } @else {
                      <button type="button" class="ibtn" [attr.data-rm]="id" [attr.aria-label]="'Remove ' + f.label" (click)="remove(id)"><py-tv-icon n="x" [size]="11" /></button>
                    }
                  </li>
                }
              }
            </ul>
          </section>
          <section class="lv-pane" aria-label="All fields">
            <h3>All fields</h3>
            <input class="py-input lv-q" type="search" placeholder="Search fields" aria-label="Search fields" [value]="q()" (input)="q.set($any($event.target).value)" />
            <ul class="lv-all" data-all>
              @for (g of groups(); track g.title) {
                <li class="lv-gh">{{ g.title }}</li>
                @for (f of g.fields; track f.field) {
                  @let on = draft().includes(f.field);
                  <li class="lv-arow" [class.on]="on" [class.dragging]="drag()?.id === f.field" [attr.draggable]="on ? null : 'true'" [attr.data-f]="f.field" (dragstart)="onDragStart($event, f.field, 'all')" (dragend)="onDragEnd()">
                    <button type="button" class="lv-add" [attr.data-add]="f.field" [disabled]="on" [attr.aria-label]="(on ? 'Already shown: ' : 'Add ') + f.label" (click)="add(f.field)">{{ on ? '✓' : '+' }}</button>
                    <span class="lv-sl">{{ f.label }}</span><small>{{ typeName(f) }}</small>
                  </li>
                }
              } @empty { <li class="lv-none">No field matches.</li> }
            </ul>
          </section>
        </div>
        <footer class="lv-pf">
          <button type="button" class="tb" (click)="reset()">Reset to default</button><span class="sp"></span>
          <button type="button" class="tb" (click)="close()">Cancel</button>
          <button type="button" class="tb pri" data-c="apply" (click)="apply()">Apply</button>
        </footer>
      </aside>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColumnsPanel {
  readonly session = input.required<ListViewSession>();
  readonly settings = input<DisplaySettings | null>(null);

  protected readonly dShow = signal<QueryShow>({});
  protected readonly draft = signal<string[]>([]);
  protected readonly q = signal('');
  protected readonly drag = signal<{ id: string; from: 'sel' | 'all' } | null>(null);
  protected readonly dropAt = signal(-1);
  protected readonly over = signal(false);
  protected readonly pin = computed(() => this.session().fields().find((f) => f.pinned)?.field ?? null);
  protected readonly groups = computed(() => {
    const match = (f: FieldDef): boolean => !this.q() || f.label.toLowerCase().includes(this.q().toLowerCase());
    const all = this.session().fields().filter(match);
    return [
      { title: 'Default fields', fields: all.filter((f) => f.source === 'default') },
      { title: 'Custom fields', fields: all.filter((f) => f.source === 'custom') },
    ].filter((g) => g.fields.length);
  });

  constructor() {
    // every time the panel opens, start from the columns now shown; opening it closes the Filters panel
    effect(() => {
      const s = this.session();
      if (!s.columnsOpen()) return;
      untracked(() => {
        this.draft.set(s.columns().map((f) => f.field));
        const st = this.settings();
        if (st) {
          this.dShow.set({ ...st.show });
        }
        this.q.set('');
        s.panelOpen.set(false);
      });
    });
  }

  protected fieldOf(id: string): FieldDef | undefined {
    return this.session().fieldOf(id);
  }

  protected typeName(f: FieldDef): string {
    return TYPE_NAME[f.type] ?? '';
  }

  protected add(id: string): void {
    this.draft.update((d) => (d.includes(id) ? d : [...d, id]));
  }

  protected remove(id: string): void {
    this.draft.update((d) => d.filter((x) => x !== id));
  }

  protected reset(): void {
    const pin = this.pin();
    const d = this.session().defaultColumns.filter((id) => this.fieldOf(id));
    this.draft.set(pin && !d.includes(pin) ? [pin, ...d] : d);
  }

  protected setShow(key: keyof QueryShow, on: boolean): void {
    this.dShow.update((s) => ({ ...s, [key]: on }));
  }

  protected apply(): void {
    this.session().change({ columns: this.draft(), ...(this.settings() ? { show: this.dShow() } : {}) }, 'columns');
    this.close();
  }

  protected close(): void {
    this.session().columnsOpen.set(false);
  }

  private move(id: string, to: number): void {
    this.draft.update((d) => {
      const from = d.indexOf(id);
      if (from < 0) return d;
      const next = [...d];
      next.splice(from, 1);
      next.splice(Math.max(0, Math.min(next.length, to)), 0, id);
      return next;
    });
  }

  /** A shown column moves; a field from the right list is added where it is dropped. */
  private insertAt(id: string, to: number): void {
    const d = this.draft();
    if (d.includes(id)) this.move(id, to > d.indexOf(id) ? to - 1 : to);
    else this.draft.set([...d.slice(0, to), id, ...d.slice(to)]);
  }

  protected onDragStart(e: DragEvent, id: string, from: 'sel' | 'all'): void {
    this.drag.set({ id, from });
    e.dataTransfer?.setData('text/plain', id);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }

  protected onDragOver(e: DragEvent): void {
    if (!this.drag()) return;
    e.preventDefault();
    this.over.set(true);
    const rows = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.lv-srow')];
    let at = rows.length;
    for (const [i, row] of rows.entries()) {
      const b = row.getBoundingClientRect();
      if (e.clientY < b.top + b.height / 2) { at = i; break; }
    }
    this.dropAt.set(at);
  }

  protected onDragLeave(e: DragEvent): void {
    const list = e.currentTarget as HTMLElement;
    if (!list.contains(e.relatedTarget as Node | null)) {
      this.over.set(false);
      this.dropAt.set(-1);
    }
  }

  protected onDrop(e: DragEvent): void {
    const d = this.drag();
    if (!d) return;
    e.preventDefault();
    this.insertAt(d.id, this.dropAt() < 0 ? this.draft().length : this.dropAt());
    this.onDragEnd();
  }

  protected onDragEnd(): void {
    this.drag.set(null);
    this.dropAt.set(-1);
    this.over.set(false);
  }

  protected onGripKey(e: KeyboardEvent, id: string): void {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const i = this.draft().indexOf(id);
    this.move(id, e.key === 'ArrowUp' ? i - 1 : i + 1);
    const target = e.currentTarget as HTMLElement;
    const panel = target.closest('.lv-colpanel');
    setTimeout(() => panel?.querySelector<HTMLElement>(`.lv-srow[data-f="${CSS.escape(id)}"] [data-grip]`)?.focus());
  }
}
