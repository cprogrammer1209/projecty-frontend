import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import {
  DATE_TOKENS, FieldDef, FieldOption, ListQuery, PAGE_SIZE, QueryRule, QueryPage, QueryShow, ViewConfig, needsValue, normalizeConfig, ruleText, sameConfig, usableRule,
} from '../../core/list-query/list-query';
import { PortalPeople } from '../../core/member/portal-people.service';
import { ActivePortalService } from '../../core/portal/active-portal.service';
import { SavedView, ViewApi, ViewEntity } from '../../core/view/view.api';

/** What a list screen hands the session. */
export interface ListViewOptions {
  entity: ViewEntity;
  /** Where the working copy is remembered (with the person and the portal): `projects`, `tasks:mine`, `tasks:project:<id>`... */
  listKey: string;
  defaults: { columns: string[]; groupBy: string | null; mode: 'list' | 'board'; show: QueryShow };
  /** The fields this list can filter and show (POST/GET .../fields). */
  fields: () => Observable<FieldDef[]>;
  /** A view was applied from `?view=`. */
  initialViewId?: string | null;
  /** Something that changes the query happened ('views' only means the view list or name changed). */
  onChange: (reason: ChangeReason) => void;
}

export type ChangeReason = 'filter' | 'columns' | 'sort' | 'group' | 'mode' | 'show' | 'view' | 'views';

/** The services a session needs, so a screen can create one without wiring each of them. */
@Injectable({ providedIn: 'root' })
export class ListViewDeps {
  readonly api = inject(ViewApi);
  readonly people = inject(PortalPeople);
  readonly active = inject(ActivePortalService);
  readonly auth = inject(AuthService);
  readonly router = inject(Router);
}

const NOTE_MS = 3200;

/**
 * Everything a list knows about its filters, columns, sort, grouping and saved views: the field catalogue, the views, the
 * working copy (`cfg`, remembered per person and list), whether it differs from the selected view, and the query to send.
 * The server does the filtering; the session only builds the query. Shared by the Projects list and the Tasks lists.
 */
export class ListViewSession {
  readonly fields = signal<FieldDef[]>([]);
  readonly views = signal<SavedView[]>([]);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);
  readonly cfg = signal<ViewConfig>({ match: 'ALL', rules: [], sort: null, columns: [], groupBy: null, mode: 'list', show: {} });
  readonly base = signal<SavedView | null>(null);
  readonly panelOpen = signal(false);
  /** The Columns panel (right, two panes). Only one right panel is open at a time. */
  readonly columnsOpen = signal(false);
  readonly anyPanelOpen = computed(() => this.panelOpen() || this.columnsOpen());
  /** Which rule the panel should show first (a click on a chip). */
  readonly panelFocus = signal(-1);
  readonly note = signal<string | null>(null);
  /** The save / rename dialog of the toolbar, opened from the views menu, the changed bar or the Filters panel. */
  readonly dialog = signal<{ mode: 'new' | 'rename'; view?: SavedView } | null>(null);
  private noteTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly defaultsConfig: ViewConfig;
  private readonly storageKey: string;

  readonly columns = computed(() => {
    const ids = this.cfg().columns.filter((id) => this.fieldOf(id));
    const pin = this.fields().find((f) => f.pinned);
    if (pin && !ids.includes(pin.field)) ids.unshift(pin.field);
    return ids.map((id) => this.fieldOf(id) as FieldDef);
  });
  readonly activeRules = computed(() => this.cfg().rules.map((rule, index) => ({ rule, index })).filter(({ rule }) => usableRule(rule) && !!this.fieldOf(rule.field)));
  readonly baseConfig = computed(() => this.normalize(this.base()?.config));
  readonly dirty = computed(() => this.loaded() && !sameConfig(this.cfg(), this.baseConfig()));
  readonly canSaveChanges = computed(() => !!this.base() && !this.base()?.system && !!this.base()?.canEdit);

  constructor(
    private readonly o: ListViewOptions,
    private readonly deps: ListViewDeps,
  ) {
    this.defaultsConfig = { match: 'ALL', rules: [], sort: null, columns: o.defaults.columns, groupBy: o.defaults.groupBy, mode: o.defaults.mode, show: o.defaults.show };
    this.storageKey = `py-lv-${deps.auth.me()?.id ?? 'me'}-${deps.active.portalId() ?? 'portal'}-${o.listKey}`;
  }

  private normalize(c: Partial<ViewConfig> | null | undefined): ViewConfig {
    return normalizeConfig(c, this.defaultsConfig);
  }

  fieldOf(id: string): FieldDef | undefined {
    return this.fields().find((f) => f.field === id);
  }

  /** The options of a field; people come from the portal's members (Work does not know their names). */
  optionsOf(f: FieldDef): FieldOption[] {
    if (f.type === 'USER' || f.field === 'owners') {
      return [{ id: '@me', label: 'Me (the person signed in)' }, ...this.deps.people.activeMembers().map((m) => ({ id: m.userId, label: m.fullName }))];
    }
    return f.options;
  }

  async load(): Promise<void> {
    try {
      this.deps.people.load();
      const [fields, views] = await Promise.all([firstValueFrom(this.o.fields()), firstValueFrom(this.deps.api.list(this.o.entity))]);
      this.fields.set(fields);
      this.views.set(views);
      let saved: { viewId?: string; work?: Partial<ViewConfig> } = {};
      try {
        saved = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null') ?? {};
      } catch {
        /* nothing remembered */
      }
      const fromUrl = this.o.initialViewId ? views.find((v) => v.id === this.o.initialViewId) : undefined;
      const pick = fromUrl ?? views.find((v) => v.id === saved.viewId) ?? views[0] ?? null;
      this.base.set(pick);
      this.cfg.set(!fromUrl && saved.work && saved.viewId === pick?.id ? this.normalize(saved.work) : this.normalize(pick?.config));
      this.loaded.set(true);
      this.persist();
    } catch (err) {
      this.error.set((err as Error).message);
      this.loaded.set(true);
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify({ viewId: this.base()?.id ?? null, work: this.cfg() }));
    } catch {
      /* not remembered */
    }
  }

  private notify(text: string): void {
    this.note.set(text);
    if (this.noteTimer) clearTimeout(this.noteTimer);
    this.noteTimer = setTimeout(() => this.note.set(null), NOTE_MS);
  }

  /** The query for the server: the view's rules, sort and custom columns, the search text, and one page. */
  buildQuery(q: string, extra: { groupBy?: string | null; page?: QueryPage } = {}): ListQuery {
    const c = this.cfg();
    return {
      q,
      match: c.match,
      rules: c.rules.filter((r) => !!this.fieldOf(r.field)),
      sort: c.sort,
      groupBy: extra.groupBy ?? c.groupBy,
      show: c.show,
      fields: this.columns().filter((f) => f.source === 'custom').map((f) => f.field),
      page: extra.page ?? { size: PAGE_SIZE },
    };
  }

  /** Change the working copy (filters, columns, sort, grouping...); the screen asks the server again. */
  change(patch: Partial<ViewConfig>, reason: ChangeReason): void {
    this.cfg.update((c) => ({ ...c, ...patch }));
    this.persist();
    this.o.onChange(reason);
  }

  /** The arrow on a column header: ▲ ascending, ▼ descending, ↕ not sorted by this column. */
  sortArrow(field: string): string {
    const s = this.cfg().sort;
    return s?.field === field ? (s.dir === 'desc' ? '▼' : '▲') : '↕';
  }

  sortTitle(f: { field: string; label: string }): string {
    const s = this.cfg().sort;
    const next = s?.field !== f.field ? 'ascending' : s.dir === 'asc' ? 'descending' : 'the default order';
    return `Sort by ${f.label}: click for ${next}`;
  }

  toggleSort(field: string): void {
    const cur = this.cfg().sort;
    this.change({ sort: !cur || cur.field !== field ? { field, dir: 'asc' } : cur.dir === 'asc' ? { field, dir: 'desc' } : null }, 'sort');
  }

  /** The columns a list starts with: "Reset to default" in the Columns panel. */
  get defaultColumns(): string[] {
    return [...this.defaultsConfig.columns];
  }

  setColumns(ids: string[]): void {
    this.change({ columns: ids }, 'columns');
  }

  removeRule(index: number): void {
    this.change({ rules: this.cfg().rules.filter((_, i) => i !== index) }, 'filter');
  }

  /* ---------- texts ---------- */
  labelOf = (id: string): string => this.fieldOf(id)?.label ?? id;

  valueText = (id: string, v: unknown): string => {
    const f = this.fieldOf(id);
    const options = f ? this.optionsOf(f) : [];
    const one = (x: unknown): string => {
      const s = String(x);
      if (s === '@me') return 'Me';
      return options.find((op) => op.id === s)?.label ?? DATE_TOKENS.find(([t]) => t === s)?.[1] ?? s;
    };
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const r = v as { from?: unknown; to?: unknown };
      return `${one(r.from)} – ${one(r.to)}`;
    }
    return Array.isArray(v) ? v.map(one).join(', ') : one(v);
  };

  textOfRule = (rule: QueryRule): string => ruleText(rule, this.labelOf, this.valueText);

  /** An option id (or a list of them) shown as its label; dates, numbers and text as they are. */
  cellText(f: FieldDef, v: unknown): string {
    if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return '';
    if (f.type === 'BOOL') return v ? 'Yes' : 'No';
    if (f.type === 'SELECT' || f.type === 'MULTI' || f.type === 'USER') return (Array.isArray(v) ? v : [v]).map((x) => this.optionsOf(f).find((o) => o.id === String(x))?.label ?? this.deps.people.nameOf(String(x))).join(', ');
    return String(v);
  }

  /* ---------- views ---------- */
  applyView(v: SavedView): void {
    this.base.set(v);
    this.cfg.set(this.normalize(v.config));
    this.persist();
    this.setViewParam(v.system ? null : v.id);
    this.o.onChange('view');
  }

  /** The address changed to `?view=<id>` while the list was open (a link, back/forward): show that view. */
  openFromUrl(id: string | null | undefined): void {
    const v = id ? this.views().find((x) => x.id === id) : undefined;
    if (!this.loaded() || !v || v.id === this.base()?.id) return;
    this.base.set(v);
    this.cfg.set(this.normalize(v.config));
    this.persist();
    this.o.onChange('view');
  }

  reset(): void {
    this.cfg.set(this.baseConfig());
    this.persist();
    this.o.onChange('view');
  }

  private setViewParam(id: string | null): void {
    void this.deps.router.navigate([], { queryParams: { view: id }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private async refreshViews(): Promise<void> {
    const views = await firstValueFrom(this.deps.api.list(this.o.entity));
    this.views.set(views);
    const cur = this.base();
    this.base.set(views.find((v) => v.id === cur?.id) ?? views[0] ?? null);
  }

  private input(name: string, shared: boolean, config: ViewConfig): { entityType: ViewEntity; name: string; shared: boolean; config: ViewConfig } {
    return { entityType: this.o.entity, name, shared, config: { ...config, rules: config.rules.filter(usableRule).map((r) => ({ ...r, value: needsValue(r.op) ? r.value : null })) } };
  }

  /** Save the working copy into the selected view (its owner or an Admin). */
  async saveChanges(): Promise<void> {
    const v = this.base();
    if (!v || v.system) return;
    try {
      const saved = await firstValueFrom(this.deps.api.update(v.id, this.input(v.name, v.shared, this.cfg())));
      await this.refreshViews();
      this.base.set(this.views().find((x) => x.id === saved.id) ?? saved);
      this.persist();
      this.o.onChange('views');
      this.notify(`"${saved.name}" saved.`);
    } catch (err) {
      this.notify((err as Error).message);
    }
  }

  /** Save the working copy as a new view; throws the server's message (a name that is taken) so the dialog can show it. */
  async saveAs(name: string, shared: boolean): Promise<void> {
    const saved = await firstValueFrom(this.deps.api.create(this.input(name, shared, this.cfg())));
    await this.refreshViews();
    this.base.set(this.views().find((x) => x.id === saved.id) ?? saved);
    this.persist();
    this.setViewParam(saved.id);
    this.o.onChange('views');
    this.notify(`View "${saved.name}" saved${saved.shared ? ' and shared with the portal' : ''}.`);
  }

  async rename(v: SavedView, name: string, shared: boolean): Promise<void> {
    await firstValueFrom(this.deps.api.update(v.id, this.input(name, shared, this.normalize(v.config))));
    await this.refreshViews();
    this.o.onChange('views');
  }

  async toggleShare(v: SavedView): Promise<void> {
    try {
      await firstValueFrom(this.deps.api.update(v.id, this.input(v.name, !v.shared, this.normalize(v.config))));
      await this.refreshViews();
      this.notify(v.shared ? `"${v.name}" is private again.` : `"${v.name}" is shared with everyone in this portal.`);
    } catch (err) {
      this.notify((err as Error).message);
    }
  }

  async remove(v: SavedView): Promise<void> {
    try {
      await firstValueFrom(this.deps.api.remove(v.id));
      const wasCurrent = this.base()?.id === v.id;
      await this.refreshViews();
      this.notify(`"${v.name}" deleted.`);
      if (wasCurrent && this.views()[0]) this.applyView(this.views()[0]);
    } catch (err) {
      this.notify((err as Error).message);
    }
  }

  ownerName(v: SavedView): string {
    return v.mine ? 'you' : this.deps.people.nameOf(v.ownerUserId);
  }
}
