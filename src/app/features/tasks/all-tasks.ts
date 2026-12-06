import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { ListQuery } from '../../core/list-query/list-query';

import { ActivePortalService } from '../../core/portal/active-portal.service';
import { Project, ProjectApi } from '../../core/project/project.api';
import { TaskApi } from '../../core/task/task.api';
import { TaskView } from './view/task-view';
import { TvLoaded, TvSource } from './view/tv-model';
import { groupCounts } from './view/tv-logic';
import { TvState } from './view/tv-state';
import { TvStatuses } from './view/tv-statuses';

type Tab = 'mine' | 'all';


/**
 * The Tasks module of a portal: My Tasks (tasks I own, open by default, grouped by due date) and All Tasks (every task I
 * may see, grouped by status), both the shared task view with a Project on every row. Visibility is decided by the server
 * per project and list; this page only shows what comes back. Each tab keeps its own view, grouping and filters while
 * you switch. Rows open the usual task page with `?from=tasks|tasks-all` so its back link returns here.
 */
@Component({
  selector: 'py-all-tasks',
  imports: [RouterLink, TaskView],
  templateUrl: './all-tasks.html',
  host: { class: 'tasks-page portal-tasks' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AllTasks implements OnInit {
  /** `?tab=all` from the URL (withComponentInputBinding); anything else is My Tasks. */
  readonly tab = input<string | undefined>(undefined);
  /** `?view=<id>`: open that saved view. */
  readonly viewParam = input<string | undefined>(undefined, { alias: 'view' });

  private readonly taskApi = inject(TaskApi);
  private readonly projectApi = inject(ProjectApi);
  private readonly statuses = inject(TvStatuses);
  protected readonly active = inject(ActivePortalService);

  protected readonly current = computed<Tab>(() => (this.tab() === 'all' ? 'all' : 'mine'));
  protected readonly states: Record<Tab, TvState> = {
    mine: new TvState('mine', { group: 'due', showSub: true }),
    all: new TvState('all', { group: 'status', showSub: true }),
  };
  protected sources!: Record<Tab, TvSource>;

  ngOnInit(): void {
    const make = (tab: Tab): TvSource => ({
      key: tab,
      portal: true,
      mine: tab === 'mine',
      groups: ['status', 'list', 'owner', 'priority', 'due', 'none'],
      lockedProjectId: null,
      from: tab === 'all' ? 'tasks-all' : 'tasks',
      emptyHint: tab === 'mine' ? 'Nothing assigned to you that is open. Tasks you own show up here.' : 'No tasks yet. Tasks from the projects you can see show up here.',
      load: (query) => this.load(tab, query),
    });
    this.sources = { mine: make('mine'), all: make('all') };
  }

  protected tabLink(tab: Tab): { tab: string | null } {
    return { tab: tab === 'all' ? 'all' : null };
  }

  /** One page of the tab's tasks as the server filtered, sorted and grouped them, the projects, and the statuses the page's tasks use. */
  private async load(tab: Tab, query: ListQuery): Promise<TvLoaded> {
    const page = await firstValueFrom(this.taskApi.query({ ...query, scope: tab }));
    const items = page.items;
    const projects = [...(await firstValueFrom(this.projectApi.list()))].sort((a, b) => a.name.localeCompare(b.name));
    const st = await this.statuses.resolve(items, projects);
    const admin = this.active.membership()?.profile === 'ADMIN';
    const canCreate = this.active.can('TASKS_CREATE');
    const known = new Set(projects.map((p: Project) => p.id));
    // a task's project that the project list does not show still needs a row's worth of data
    const extra = [...new Map(items.filter((t) => !known.has(t.projectId)).map((t) => [t.projectId, t])).values()];
    return {
      tasks: items,
      total: page.total,
      next: page.nextCursor,
      groupCount: groupCounts(page.groups),
      projects: [
        ...projects.map((p) => ({ id: p.id, key: p.key, name: p.name, canCreate: canCreate && (p.member || admin), statuses: st.byProject[p.id] ?? [], taskLayoutId: p.taskLayoutId })),
        ...extra.map((t) => ({ id: t.projectId, key: t.projectKey, name: t.projectName, canCreate: false, statuses: [] })),
      ],
      lists: [],
      layouts: st.layouts,
    };
  }
}
