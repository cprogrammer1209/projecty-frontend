import { LayoutStatus } from '../../../core/customfield/layout.api';
import { TaskPriority } from '../../../core/task/task.api';
import { DUE_BUCKETS, dueBucket } from '../task-ui';
import { PRIO_LABEL, PRIO_ORDER, TvData, TvGroup, TvGroupId, TvTask } from './tv-model';

/** The server's group counts as a map from group id to count. */
export const groupCounts = (groups: { id: string; count: number }[] | null | undefined): Record<string, number> => Object.fromEntries((groups ?? []).map((g) => [g.id, g.count]));

export const statusKey = (name: string): string => name.toLowerCase();

/** The statuses a task can move to: its own layout's. */
export const statusesOf = (d: TvData, t: TvTask): LayoutStatus[] => d.layouts[t.layoutId] ?? d.byProject[t.projectId]?.statuses ?? [];

/** Statuses by name across the projects on screen (one column per name); open ones first when several projects mix. */
export function statusGroups(d: TvData): { id: string; label: string; status: LayoutStatus }[] {
  const seen = new Map<string, { id: string; label: string; status: LayoutStatus }>();
  const add = (s: LayoutStatus): void => {
    if (!seen.has(statusKey(s.name))) seen.set(statusKey(s.name), { id: statusKey(s.name), label: s.name, status: s });
  };
  d.projects.forEach((p) => p.statuses.forEach(add));
  // A task can sit in a status its project no longer lists (another layout): it still gets a column.
  d.tasks.forEach((t) => statusesOf(d, t).filter((s) => s.id === t.statusId).forEach(add));
  const all = [...seen.values()];
  return d.projects.length === 1 ? all : [...all.filter((g) => g.status.statusType !== 'CLOSED'), ...all.filter((g) => g.status.statusType === 'CLOSED')];
}

export interface GroupOptions {
  portal: boolean;
  showArchived: boolean;
  filtered: boolean;
  /** The board keeps every priority as a column, so a card can be dropped on an empty one. */
  board: boolean;
  /** The server's count per group over the whole result. */
  counts: Record<string, number>;
  people: { userId: string; fullName: string }[];
}

/** The groups of the visible tasks by `key`. Status and list groups keep their empty ones (unless filtering or in the portal). */
export function buildGroups(d: TvData, tasks: TvTask[], key: TvGroupId, o: GroupOptions): TvGroup[] {
  const mk = (id: string, label: string, extra: Partial<TvGroup> = {}): TvGroup => ({ id, label, items: [], count: 0, ...extra });
  let gs: TvGroup[];
  if (key === 'status') gs = statusGroups(d).map((g) => mk(g.id, g.label, { status: g.status }));
  else if (key === 'priority') gs = PRIO_ORDER.map((p) => mk(p, PRIO_LABEL[p], { prio: p }));
  else if (key === 'owner') gs = [...o.people.map((p) => mk(p.userId, p.fullName, { ownerId: p.userId })), mk('none', 'Unassigned', { ownerId: 'none' })];
  else if (key === 'list') gs = o.portal ? [] : d.lists.filter((l) => o.showArchived || !l.archived).map((l) => mk(l.id, l.name, { list: l }));
  else if (key === 'due') gs = DUE_BUCKETS.map((b) => mk(b.id, b.label));
  else gs = [mk('all', 'All tasks')];
  const idOf = (t: TvTask): string =>
    key === 'status' ? statusKey(t.statusName)
    : key === 'priority' ? t.priority
    : key === 'owner' ? (t.ownerIds[0] ?? 'none')
    : key === 'list' ? (o.portal ? `${t.projectId}:${t.listId}` : t.listId)
    : key === 'due' ? dueBucket(t, d.today, d.weekEnd)
    : 'all';
  for (const t of tasks) {
    const id = idOf(t);
    let g = gs.find((x) => x.id === id);
    if (!g) {
      g = mk(id, key === 'list' ? `${t.projectName} / ${t.listName}` : key === 'owner' ? 'Former member' : id, key === 'owner' ? { ownerId: id } : {});
      gs.push(g);
    }
    g.items.push(t);
  }
  if (key === 'list' && o.portal) gs.sort((a, b) => a.label.localeCompare(b.label));
  // a group's count is the server's (every task in it), not just the page loaded so far; a group whose tasks are on a later page still shows
  for (const g of gs) g.count = key === 'none' ? d.total : o.counts[g.id] ?? g.items.length;
  const keepEmpty = ((key === 'status' || key === 'list') && !o.filtered && !o.portal) || (o.board && !o.filtered && key === 'priority');
  return keepEmpty ? gs : gs.filter((g) => g.items.length || g.count > 0);
}

