/** The small part of an OpenAPI 3 document the API docs page reads. */
export interface OaSchema {
  $ref?: string;
  type?: string;
  format?: string;
  enum?: unknown[];
  items?: OaSchema;
  properties?: Record<string, OaSchema>;
  additionalProperties?: boolean | OaSchema;
  required?: string[];
  description?: string;
  maxLength?: number;
  pattern?: string;
}

export interface OaParameter {
  name: string;
  in: 'path' | 'query' | 'header';
  required?: boolean;
  description?: string;
  schema?: OaSchema;
}

export interface OaOperation {
  summary?: string;
  description?: string;
  tags?: string[];
  parameters?: OaParameter[];
  requestBody?: { content?: Record<string, { schema?: OaSchema }> };
  responses?: Record<string, { description?: string; content?: Record<string, { schema?: OaSchema }> }>;
  'x-permission'?: string;
}

export interface OaDocument {
  paths: Record<string, Record<string, OaOperation>>;
  components?: { schemas?: Record<string, OaSchema> };
}

/** One endpoint as the page shows it. */
export interface Endpoint {
  id: string;
  method: string;
  path: string;
  tag: string;
  summary: string;
  description: string;
  permission: string | null;
  parameters: OaParameter[];
  body: { fields: Field[]; example: string } | null;
  responses: { status: string; description: string; example: string | null }[];
  curl: string;
}

export interface Field {
  name: string;
  type: string;
  required: boolean;
  note: string;
}

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const MAX_DEPTH = 6;

function resolve(doc: OaDocument, schema: OaSchema | undefined): OaSchema {
  let s = schema ?? {};
  for (let i = 0; s.$ref && i < 10; i++) {
    s = doc.components?.schemas?.[s.$ref.replace('#/components/schemas/', '')] ?? {};
  }
  return s;
}

/** A sample value for a schema, so the page can show what to send and what comes back. */
export function example(doc: OaDocument, schema: OaSchema | undefined, depth = 0): unknown {
  const s = resolve(doc, schema);
  if (depth > MAX_DEPTH) return null;
  if (s.enum?.length) return s.enum[0];
  if (s.properties) {
    return Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, example(doc, v, depth + 1)]));
  }
  switch (s.type) {
    case 'array':
      return [example(doc, s.items, depth + 1)];
    case 'integer':
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'object':
      return {};
    case 'string':
      return s.format === 'uuid'
        ? '00000000-0000-0000-0000-000000000000'
        : s.format === 'date'
          ? '2026-01-31'
          : s.format === 'date-time'
            ? '2026-01-31T09:00:00Z'
            : s.format === 'email'
              ? 'name@example.com'
              : 'string';
    default:
      return null;
  }
}

function typeOf(doc: OaDocument, schema: OaSchema | undefined): string {
  const s = resolve(doc, schema);
  if (s.enum?.length) return s.enum.map(String).join(' | ');
  if (s.type === 'array') return `${typeOf(doc, s.items)}[]`;
  return (s.format ? `${s.type ?? 'any'} (${s.format})` : s.type) ?? 'object';
}

function fieldsOf(doc: OaDocument, schema: OaSchema | undefined): Field[] {
  const s = resolve(doc, schema);
  return Object.entries(s.properties ?? {}).map(([name, v]) => {
    const r = resolve(doc, v);
    const note = [r.description, r.maxLength ? `up to ${r.maxLength} characters` : '', r.pattern ? `pattern ${r.pattern}` : '']
      .filter(Boolean)
      .join('. ');
    return { name, type: typeOf(doc, v), required: !!s.required?.includes(name), note };
  });
}

/** The envelope sample of a 2xx response says success and carries no error (the generic sample has both). */
function successSample(value: unknown, status: string): unknown {
  if (!status.startsWith('2') || typeof value !== 'object' || value === null || !('success' in value)) return value;
  const { error: _error, ...rest } = value as Record<string, unknown>;
  return { ...rest, success: true };
}

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

/** Turns the OpenAPI documents of the services into one flat list of endpoints. */
export function endpointsOf(docs: OaDocument[], baseUrl: string): Endpoint[] {
  const out: Endpoint[] = [];
  for (const doc of docs) {
    for (const [path, ops] of Object.entries(doc.paths ?? {})) {
      for (const method of HTTP_METHODS) {
        const op = ops[method];
        if (!op) continue;
        const bodySchema = op.requestBody?.content?.['application/json']?.schema;
        const body = bodySchema ? { fields: fieldsOf(doc, bodySchema), example: json(example(doc, bodySchema)) } : null;
        const parameters = op.parameters ?? [];
        const url = path.replace(/\{(\w+)\}/g, '<$1>');
        const query = parameters.filter((p) => p.in === 'query' && p.required).map((p) => `${p.name}=<${p.name}>`);
        const curl = [
          `curl${method === 'get' ? '' : ' -X ' + method.toUpperCase()} "${baseUrl}${url}${query.length ? '?' + query.join('&') : ''}"`,
          '  -H "Authorization: Bearer pyk_YOUR_KEY"',
          ...(body ? ['  -H "Content-Type: application/json"', `  -d '${JSON.stringify(example(doc, bodySchema))}'`] : []),
        ].join(' \\\n');
        out.push({
          id: `${method}:${path}`,
          method: method.toUpperCase(),
          path,
          tag: op.tags?.[0] ?? 'Other',
          summary: op.summary ?? `${method.toUpperCase()} ${path}`,
          description: op.description ?? '',
          permission: op['x-permission'] ?? null,
          parameters,
          body,
          responses: Object.entries(op.responses ?? {}).map(([status, r]) => {
            const schema = Object.values(r.content ?? {})[0]?.schema;
            return { status, description: r.description ?? '', example: schema ? json(successSample(example(doc, schema), status)) : null };
          }),
          curl,
        });
      }
    }
  }
  return out;
}
