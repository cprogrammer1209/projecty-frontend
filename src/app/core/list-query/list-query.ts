/**
 * The list query contract shared with Work (POST /api/work/projects/query and /api/work/tasks/query): a search, filter rules on the
 * module's own fields and on custom fields (All or Any), a sort, a grouping and one page. The server does all the filtering,
 * sorting and paging; nothing here evaluates rows. Dates may be tokens ("@today", "@today+7", "@today-3"), people "@me".
 */
export type QueryFieldType = 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'MULTI' | 'USER' | 'BOOL';
export type QueryOperator =
  | 'contains' | 'not_contains' | 'is' | 'is_not' | 'starts_with' | 'empty' | 'not_empty'
  | 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'between'
  | 'before' | 'after'
  | 'in' | 'not_in' | 'has_any' | 'has_all' | 'has_none'
  | 'is_true' | 'is_false';

export interface QueryRule {
  field: string;
  op: QueryOperator;
  /** A string, a number, a list of option ids, or { from, to } for "between". Null while the rule is still being built. */
  value: unknown;
}

export interface QuerySort {
  field: string;
  dir: 'asc' | 'desc';
}

export interface QueryShow {
  subtasks?: boolean;
  archivedLists?: boolean;
  closed?: boolean;
}

export interface QueryPage {
  size?: number;
  cursor?: string;
}

export interface ListQuery {
  q: string;
  match: 'ALL' | 'ANY';
  rules: QueryRule[];
  sort: QuerySort | null;
  groupBy?: string | null;
  show?: QueryShow;
  /** Custom fields wanted back in each item's customValues. */
  fields?: string[];
  page?: QueryPage;
}

export interface ListPage<T> {
  items: T[];
  total: number;
  nextCursor: string | null;
  groups?: { id: string; count: number }[] | null;
}

export interface FieldOption {
  id: string;
  label: string;
}

/** One field a list can filter, sort and show as a column: the module's own fields and every active custom field. */
export interface FieldDef {
  field: string;
  label: string;
  type: QueryFieldType;
  source: 'default' | 'custom';
  sortable: boolean;
  defaultColumn: boolean;
  pinned?: boolean;
  width: number;
  options: FieldOption[];
}

/** What a saved view keeps. */
export interface ViewConfig {
  match: 'ALL' | 'ANY';
  rules: QueryRule[];
  sort: QuerySort | null;
  columns: string[];
  groupBy: string | null;
  mode: 'list' | 'board';
  show: QueryShow;
}

export const PAGE_SIZE = 50;

export const OPS: Record<QueryFieldType, QueryOperator[]> = {
  TEXT: ['contains', 'not_contains', 'is', 'is_not', 'starts_with', 'empty', 'not_empty'],
  NUMBER: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'between', 'empty', 'not_empty'],
  DATE: ['is', 'before', 'after', 'between', 'empty', 'not_empty'],
  SELECT: ['in', 'not_in', 'empty', 'not_empty'],
  MULTI: ['has_any', 'has_all', 'has_none', 'empty', 'not_empty'],
  USER: ['in', 'not_in', 'empty', 'not_empty'],
  BOOL: ['is_true', 'is_false'],
};

export const OP_LABEL: Record<QueryOperator, string> = {
  contains: 'contains', not_contains: 'does not contain', is: 'is', is_not: 'is not', starts_with: 'starts with', empty: 'is empty', not_empty: 'is not empty',
  eq: '=', ne: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤', between: 'is between',
  before: 'is before', after: 'is after',
  in: 'is any of', not_in: 'is none of', has_any: 'has any of', has_all: 'has all of', has_none: 'has none of',
  is_true: 'is checked', is_false: 'is not checked',
};

export const DATE_TOKENS: [string, string][] = [['@today', 'Today'], ['@today+1', 'Tomorrow'], ['@today+7', 'In 7 days'], ['@today-7', '7 days ago']];

const NO_VALUE = new Set<QueryOperator>(['empty', 'not_empty', 'is_true', 'is_false']);
export const needsValue = (op: QueryOperator): boolean => !NO_VALUE.has(op);
export const defaultOp = (type: QueryFieldType): QueryOperator => OPS[type][0];
export const isEmptyValue = (v: unknown): boolean => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

/** A rule that cannot be applied yet (its value is missing) is skipped, so a half-built rule never empties the list. */
export function usableRule(rule: QueryRule | null | undefined): boolean {
  if (!rule?.field || !rule.op) return false;
  if (!needsValue(rule.op)) return true;
  const v = rule.value as { from?: unknown; to?: unknown } | null;
  if (rule.op === 'between') return !isEmptyValue(v?.from) && !isEmptyValue(v?.to);
  return !isEmptyValue(rule.value);
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** A view's config with the list's defaults filled in. */
export function normalizeConfig(c: Partial<ViewConfig> | null | undefined, defaults: ViewConfig): ViewConfig {
  const x = c ?? {};
  return {
    match: x.match === 'ANY' ? 'ANY' : 'ALL',
    rules: clone(x.rules ?? []),
    sort: x.sort ? clone(x.sort) : null,
    columns: clone(x.columns?.length ? x.columns : defaults.columns),
    groupBy: x.groupBy ?? defaults.groupBy,
    mode: x.mode === 'board' ? 'board' : defaults.mode === 'board' && !x.mode ? 'board' : 'list',
    show: { ...defaults.show, ...(x.show ?? {}) },
  };
}

/** Same filters, columns, sort, grouping, mode and options (incomplete rules do not count). */
export function sameConfig(a: ViewConfig, b: ViewConfig): boolean {
  const n = (c: ViewConfig): unknown => ({
    match: c.match,
    rules: c.rules.filter(usableRule).map(({ field, op, value }) => ({ field, op, value: needsValue(op) ? value : null })),
    sort: c.sort,
    columns: c.columns,
    groupBy: c.groupBy,
    mode: c.mode,
    show: Object.fromEntries(Object.entries(c.show).filter(([, v]) => v !== undefined).sort()),
  });
  return JSON.stringify(n(a)) === JSON.stringify(n(b));
}

/** "Status is any of Open, Done": the text of a filter chip. */
export function ruleText(rule: QueryRule, labelOf: (field: string) => string, valueText: (field: string, value: unknown) => string): string {
  const head = `${labelOf(rule.field)} ${OP_LABEL[rule.op] ?? rule.op}`;
  return needsValue(rule.op) ? `${head} ${valueText(rule.field, rule.value)}` : head;
}
