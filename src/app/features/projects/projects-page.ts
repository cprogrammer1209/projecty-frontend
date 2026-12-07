import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { ApiError } from '../../core/api/api.types';
import { PAGE_SIZE } from '../../core/list-query/list-query';
import { PortalPeople } from '../../core/member/portal-people.service';
import { ActivePortalService } from '../../core/portal/active-portal.service';
import { Project, ProjectApi } from '../../core/project/project.api';
import { PyDatePipe } from '../../shared/pipes/py-date.pipe';
import { PyDayPipe } from '../../shared/pipes/py-day.pipe';
import { ColumnsPanel } from '../../shared/list-view/columns-panel';
import { FilterPanel } from '../../shared/list-view/filter-panel';
import { ListViewBar } from '../../shared/list-view/list-view-bar';
import { ListViewChips } from '../../shared/list-view/list-view-chips';
import { ListViewDeps, ListViewSession } from '../../shared/list-view/list-view-session';
import { Icon } from '../../shared/ui/icon/icon';
import { TvUiIcon } from '../tasks/view/tv-glyph';
import { initials } from '../auth/text';
import { takeNavigationNotice } from './navigation-notice';
import { ProjectStatus } from './project-status';

const DEFAULT_COLUMNS = ['name', 'status', 'owner', 'progress', 'startDate', 'endDate'];
const SEARCH_DELAY_MS = 250;

/**
 * Projects the caller may see in this portal (PRJ-US-03). The page never filters: it sends a query (search, filter rules on the
 * standard and the custom fields, sort, one page) to the server and shows what comes back, with Load more for the next page.
 * The filter rules, the columns and the saved views live in the list-view session (shared with the Tasks lists).
 */
@Component({
  selector: 'py-projects-page',
  imports: [RouterLink, PyDayPipe, PyDatePipe, Icon, ProjectStatus, ListViewBar, ListViewChips, FilterPanel, ColumnsPanel, TvUiIcon],
  templateUrl: './projects-page.html',
  styleUrl: './projects.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectsPage implements OnInit, OnDestroy {
  /** `?view=<id>` from the URL (withComponentInputBinding): open that saved view. */
  readonly view = input<string | undefined>(undefined);

  private readonly projectApi = inject(ProjectApi);
  private readonly router = inject(Router);
  private readonly deps = inject(ListViewDeps);
  protected readonly active = inject(ActivePortalService);
  protected readonly people = inject(PortalPeople);

  protected readonly canCreate = this.active.can('PROJECTS_CREATE');
  protected readonly canTrash = this.active.can('PROJECTS_DELETE');
  protected readonly projects = signal<Project[] | null>(null);
  protected readonly total = signal(0);
  protected readonly next = signal<string | null>(null);
  protected readonly loadingMore = signal(false);
  protected readonly search = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(takeNavigationNotice());
  protected readonly initials = initials;
  protected readonly defaultColumns = DEFAULT_COLUMNS;
  /** The columns keep their width; when they do not fit the page the table scrolls sideways instead of squeezing them. */
  protected tableMin(): number {
    return (this.session?.columns() ?? []).reduce((n, f) => n + (f.pinned ? 300 : f.width || 120), 44);
  }
  protected session!: ListViewSession;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  constructor() {
    // the address moved to another ?view= while the page stays open
    effect(() => {
      const id = this.view();
      untracked(() => this.session?.openFromUrl(id));
    });
  }

  ngOnInit(): void {
    this.people.load();
    this.session = new ListViewSession(
      {
        entity: 'PROJECT',
        listKey: 'projects',
        defaults: { columns: DEFAULT_COLUMNS, groupBy: null, mode: 'list', show: {} },
        fields: () => this.projectApi.fields(),
        initialViewId: this.view() ?? null,
        onChange: (reason) => {
          if (reason !== 'views') void this.run();
        },
      },
      this.deps,
    );
    void this.session.load().then(() => {
      if (this.session.error()) this.error.set(this.session.error());
      return this.run();
    });
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
    this.session?.panelOpen.set(false);
    this.session?.columnsOpen.set(false);
  }

  /** Ask the server for the first page (or the next one) of the current query. */
  private async run(more = false): Promise<void> {
    const id = ++this.seq;
    const q = this.session.buildQuery(this.search().trim(), { page: { size: PAGE_SIZE, ...(more ? { cursor: this.next() ?? undefined } : {}) } });
    try {
      const page = await firstValueFrom(this.projectApi.query(q));
      if (id !== this.seq) return;
      this.projects.set(more ? [...(this.projects() ?? []), ...page.items] : page.items);
      this.total.set(page.total);
      this.next.set(page.nextCursor);
      this.error.set(null);
    } catch (err) {
      if (id !== this.seq) return;
      this.projects.update((p) => p ?? []);
      this.error.set((err as ApiError).message);
    }
    this.loadingMore.set(false);
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), SEARCH_DELAY_MS);
  }

  protected loadMore(): void {
    if (this.loadingMore()) return;
    this.loadingMore.set(true);
    void this.run(true);
  }

  protected filtering(): boolean {
    return !!this.search().trim() || this.session.activeRules().length > 0;
  }

  protected cell(field: string, p: Project): string {
    const f = this.session.fieldOf(field);
    return f ? this.session.cellText(f, p.customValues?.[field]) : '';
  }

  protected open(project: Project): void {
    this.router.navigate(['/p', this.active.portal()?.slug, 'projects', project.id]);
  }

  /** Display opens the right-hand Columns panel directly. */
  protected toggleDisplay(): void {
    this.session.columnsOpen.set(!this.session.columnsOpen());
  }
}
