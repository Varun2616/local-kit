/**
 * Shared developer-tools engine.
 *
 * Pure, synchronous transforms behind the /developer and /data utilities:
 * JSON shaping and schema inference, a token-aware SQL formatter, markup and
 * CSS pretty-printers, URL and IP addressing maths, cron and semantic-version
 * arithmetic, project generators and deterministic mock data.
 *
 * Nothing here touches the network. The YAML helpers are the only async
 * exports: they lazy-load `js-yaml` so the parser stays out of the initial
 * chunk.
 */

import { toCsv } from './csv';
import { slugify, toPascalCase } from './text';

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

const IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const compareText = (left: string, right: string): number => (left < right ? -1 : left > right ? 1 : 0);

/* ------------------------------------------------------------------ */
/* JSON                                                                */
/* ------------------------------------------------------------------ */

type JsonPrimitive = 'string' | 'number' | 'boolean' | 'null';

const PRIMITIVE_ORDER: readonly JsonPrimitive[] = ['string', 'number', 'boolean', 'null'];

function jsonTypeName(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/** Turn a parser's byte offset into a 1-based line and column. */
function positionAt(input: string, offset: number): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(offset, input.length));
  const before = input.slice(0, clamped);
  const line = before.split('\n').length;
  const column = clamped - before.lastIndexOf('\n');
  return { line, column };
}

function jsonErrorPosition(message: string, input: string): { line?: number; column?: number } {
  const explicit = /line (\d+) column (\d+)/i.exec(message);
  if (explicit) return { line: Number(explicit[1]), column: Number(explicit[2]) };
  const offset = /at position (\d+)/i.exec(message);
  if (offset) return positionAt(input, Number(offset[1]));
  return {};
}

export function sortJsonKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => sortJsonKeys(item));
  if (isRecord(value)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort(compareText)) sorted[key] = sortJsonKeys(value[key]);
    return sorted;
  }
  return value;
}

export function formatJson(
  input: string,
  indent: 2 | 4 | 0,
  sortKeys: boolean
): { output: string; error?: string } {
  if (input.trim() === '') return { output: '' };
  try {
    // JSON.parse is the source of truth for validity; stringify normalises layout.
    const parsed: unknown = JSON.parse(input);
    const value = sortKeys ? sortJsonKeys(parsed) : parsed;
    return { output: indent === 0 ? JSON.stringify(value) : JSON.stringify(value, null, indent) };
  } catch (error) {
    return { output: input, error: error instanceof Error ? error.message : 'Invalid JSON.' };
  }
}

export function validateJson(input: string): {
  valid: boolean;
  error?: string;
  line?: number;
  column?: number;
  type?: string;
} {
  if (input.trim() === '') return { valid: false, error: 'There is no JSON to validate.' };
  try {
    const parsed: unknown = JSON.parse(input);
    return { valid: true, type: jsonTypeName(parsed) };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSON.';
    return { valid: false, error: message, ...jsonErrorPosition(message, input) };
  }
}

export function flattenJson(value: unknown, delimiter: string): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  const walk = (node: unknown, path: string[]): void => {
    if (Array.isArray(node)) {
      if (node.length === 0) {
        flat[path.join(delimiter)] = [];
        return;
      }
      node.forEach((item, index) => walk(item, [...path, String(index)]));
      return;
    }
    if (isRecord(node)) {
      const keys = Object.keys(node);
      if (keys.length === 0) {
        flat[path.join(delimiter)] = {};
        return;
      }
      for (const key of keys) walk(node[key], [...path, key]);
      return;
    }
    flat[path.join(delimiter)] = node;
  };
  walk(value, []);
  return flat;
}

export function unflattenJson(flat: Record<string, unknown>, delimiter: string): unknown {
  const keys = Object.keys(flat);
  if (keys.length === 0) return {};

  const entries = keys.map((key) => ({ key, segments: key === '' ? [] : key.split(delimiter) }));
  const scalarEntry = entries.find((entry) => entry.segments.length === 0);
  if (scalarEntry && entries.length === 1) return flat[scalarEntry.key];

  const rootIsArray = entries.every((entry) => entry.segments.length > 0 && /^\d+$/.test(entry.segments[0]));
  const root: Record<string, unknown> | unknown[] = rootIsArray ? [] : {};
  // Shorter paths first so a deeper path can replace a scalar with a container.
  const ordered = [...entries].sort((left, right) => left.segments.length - right.segments.length);

  for (const entry of ordered) {
    if (entry.segments.length === 0) continue;
    let container: Record<string, unknown> | unknown[] = root;
    for (let index = 0; index < entry.segments.length; index++) {
      const segment = entry.segments[index];
      const last = index === entry.segments.length - 1;
      const nextSegment = last ? null : entry.segments[index + 1];
      const nextIsIndex = nextSegment !== null && /^\d+$/.test(nextSegment);

      if (Array.isArray(container)) {
        const position = Number(segment);
        if (!Number.isInteger(position) || position < 0) {
          throw new Error(`Cannot use "${segment}" as an array index.`);
        }
        if (last) {
          if (container[position] === undefined) container[position] = flat[entry.key];
        } else {
          const existing = container[position];
          if (nextIsIndex ? !Array.isArray(existing) : !isRecord(existing)) {
            container[position] = nextIsIndex ? [] : {};
          }
          container = container[position] as Record<string, unknown> | unknown[];
        }
        continue;
      }

      if (last) {
        if (container[segment] === undefined) container[segment] = flat[entry.key];
      } else {
        const existing = container[segment];
        if (nextIsIndex ? !Array.isArray(existing) : !isRecord(existing)) {
          container[segment] = nextIsIndex ? [] : {};
        }
        container = container[segment] as Record<string, unknown> | unknown[];
      }
    }
  }
  return root;
}

type JsonPathStep =
  | { kind: 'key'; key: string }
  | { kind: 'index'; index: number }
  | { kind: 'wildcard' }
  | { kind: 'descend' };

function parseJsonPath(path: string): JsonPathStep[] {
  const source = path.trim();
  if (!source.startsWith('$')) {
    throw new Error('JSONPath must start with "$", for example $.items[*].id.');
  }
  const steps: JsonPathStep[] = [];
  let index = 1;

  const readName = (): string => {
    const start = index;
    while (index < source.length && source[index] !== '.' && source[index] !== '[' && source[index] !== ']') {
      if (/\s/.test(source[index])) {
        throw new Error(`Whitespace inside a dotted name near "${source.slice(start, index + 1)}".`);
      }
      index++;
    }
    const name = source.slice(start, index);
    if (name === '') throw new Error(`Expected a property name at position ${start + 1}.`);
    return name;
  };

  const readBracket = (): JsonPathStep => {
    const open = index;
    const close = source.indexOf(']', index + 1);
    if (close < 0) throw new Error(`Unclosed bracket at position ${open + 1}.`);
    const body = source.slice(index + 1, close).trim();
    index = close + 1;
    if (body === '*') return { kind: 'wildcard' };
    if (/^-\d+$/.test(body)) throw new Error('Negative JSONPath indexes are not supported.');
    if (/^\d+$/.test(body)) return { kind: 'index', index: Number(body) };
    if (body.startsWith("'") && body.endsWith("'") && body.length >= 2) {
      return { kind: 'key', key: body.slice(1, -1).replace(/\\(['\\])/g, '$1') };
    }
    if (body.startsWith('"') && body.endsWith('"') && body.length >= 2) {
      try {
        return { kind: 'key', key: JSON.parse(body) as string };
      } catch {
        throw new Error(`Could not read the quoted key "${body}".`);
      }
    }
    if (/^[^\s[\]]+$/.test(body)) return { kind: 'key', key: body };
    throw new Error(`Unsupported bracket selector "[${body}]".`);
  };

  while (index < source.length) {
    const char = source[index];
    if (char === '.') {
      if (source[index + 1] === '.') {
        index += 2;
        steps.push({ kind: 'descend' });
        if (source[index] === '[') {
          steps.push(readBracket());
        } else if (source[index] === '*') {
          index++;
          steps.push({ kind: 'wildcard' });
        } else {
          steps.push({ kind: 'key', key: readName() });
        }
        continue;
      }
      index++;
      if (source[index] === '*') {
        index++;
        steps.push({ kind: 'wildcard' });
        continue;
      }
      steps.push({ kind: 'key', key: readName() });
      continue;
    }
    if (char === '[') {
      steps.push(readBracket());
      continue;
    }
    throw new Error(`Unexpected "${char}" at position ${index + 1} in the JSONPath.`);
  }
  return steps;
}

function collectDescendants(node: unknown, out: unknown[], seen: WeakSet<object>): void {
  if (Array.isArray(node)) {
    if (seen.has(node)) return;
    seen.add(node);
    out.push(node);
    for (const item of node) collectDescendants(item, out, seen);
    return;
  }
  if (isRecord(node)) {
    if (seen.has(node)) return;
    seen.add(node);
    out.push(node);
    for (const value of Object.values(node)) collectDescendants(value, out, seen);
    return;
  }
  out.push(node);
}

export function jsonPathQuery(value: unknown, path: string): unknown[] {
  const steps = parseJsonPath(path);
  let nodes: unknown[] = [value];
  for (const step of steps) {
    const next: unknown[] = [];
    for (const node of nodes) {
      if (step.kind === 'key') {
        if (isRecord(node) && Object.prototype.hasOwnProperty.call(node, step.key)) next.push(node[step.key]);
      } else if (step.kind === 'index') {
        if (Array.isArray(node) && step.index < node.length) next.push(node[step.index]);
      } else if (step.kind === 'wildcard') {
        if (Array.isArray(node)) next.push(...node);
        else if (isRecord(node)) next.push(...Object.values(node));
      } else {
        const found: unknown[] = [];
        collectDescendants(node, found, new WeakSet<object>());
        next.push(...found);
      }
    }
    nodes = next;
  }
  return nodes;
}

function deepEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (typeof left === 'number' && typeof right === 'number' && Number.isNaN(left) && Number.isNaN(right)) {
    return true;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    for (let index = 0; index < left.length; index++) {
      if (!deepEqual(left[index], right[index])) return false;
    }
    return true;
  }
  if (isRecord(left) && isRecord(right)) {
    const leftKeys = Object.keys(left);
    if (leftKeys.length !== Object.keys(right).length) return false;
    for (const key of leftKeys) {
      if (!Object.prototype.hasOwnProperty.call(right, key)) return false;
      if (!deepEqual(left[key], right[key])) return false;
    }
    return true;
  }
  return false;
}

const childPath = (base: string, key: string): string =>
  IDENTIFIER_RE.test(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`;

export function jsonDiff(
  left: unknown,
  right: unknown
): { path: string; kind: 'added' | 'removed' | 'changed'; left?: unknown; right?: unknown }[] {
  const changes: { path: string; kind: 'added' | 'removed' | 'changed'; left?: unknown; right?: unknown }[] = [];

  const walk = (a: unknown, b: unknown, path: string): void => {
    if (deepEqual(a, b)) return;
    if (Array.isArray(a) && Array.isArray(b)) {
      const length = Math.max(a.length, b.length);
      for (let index = 0; index < length; index++) {
        const itemPath = `${path}[${index}]`;
        if (index >= a.length) changes.push({ path: itemPath, kind: 'added', right: b[index] });
        else if (index >= b.length) changes.push({ path: itemPath, kind: 'removed', left: a[index] });
        else walk(a[index], b[index], itemPath);
      }
      return;
    }
    if (isRecord(a) && isRecord(b)) {
      const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const key of keys) {
        const keyPath = childPath(path, key);
        if (!Object.prototype.hasOwnProperty.call(a, key)) {
          changes.push({ path: keyPath, kind: 'added', right: b[key] });
        } else if (!Object.prototype.hasOwnProperty.call(b, key)) {
          changes.push({ path: keyPath, kind: 'removed', left: a[key] });
        } else {
          walk(a[key], b[key], keyPath);
        }
      }
      return;
    }
    changes.push({ path, kind: 'changed', left: a, right: b });
  };

  walk(left, right, '$');
  return changes.sort((a, b) => compareText(a.path, b.path));
}

/* ------------------------------------------------------------------ */
/* JSON type inference                                                 */
/* ------------------------------------------------------------------ */

interface JsonShape {
  primitives: Set<JsonPrimitive>;
  booleans: Set<boolean>;
  object: { samples: number; props: Map<string, { seen: number; shape: JsonShape }> } | null;
  array: JsonShape | null;
  isArray: boolean;
}

const createShape = (): JsonShape => ({
  primitives: new Set<JsonPrimitive>(),
  booleans: new Set<boolean>(),
  object: null,
  array: null,
  isArray: false,
});

function mergeShape(shape: JsonShape, value: unknown): void {
  if (Array.isArray(value)) {
    shape.isArray = true;
    if (value.length > 0) {
      if (!shape.array) shape.array = createShape();
      for (const item of value) mergeShape(shape.array, item);
    }
    return;
  }
  if (isRecord(value)) {
    if (!shape.object) {
      shape.object = { samples: 0, props: new Map<string, { seen: number; shape: JsonShape }>() };
    }
    const object = shape.object;
    object.samples += 1;
    for (const [key, item] of Object.entries(value)) {
      let prop = object.props.get(key);
      if (!prop) {
        prop = { seen: 0, shape: createShape() };
        object.props.set(key, prop);
      }
      prop.seen += 1;
      mergeShape(prop.shape, item);
    }
    return;
  }
  if (typeof value === 'string') shape.primitives.add('string');
  else if (typeof value === 'number') shape.primitives.add('number');
  else if (typeof value === 'boolean') {
    shape.primitives.add('boolean');
    shape.booleans.add(value);
  } else shape.primitives.add('null');
}

function shapeOf(value: unknown): JsonShape {
  const shape = createShape();
  mergeShape(shape, value);
  return shape;
}

function shapeSignature(shape: JsonShape, depth = 0): string {
  if (depth > 24) return 'depth';
  const primitives = PRIMITIVE_ORDER.filter((primitive) => shape.primitives.has(primitive)).join('|');
  const booleans = [...shape.booleans].join(',');
  let object = '';
  const objectShape = shape.object;
  if (objectShape) {
    const props = [...objectShape.props.entries()]
      .map(([key, prop]) => {
        const optional = prop.seen < objectShape.samples ? '?' : '';
        return `${key}${optional}:${shapeSignature(prop.shape, depth + 1)}`;
      })
      .sort(compareText);
    object = `{${props.join(';')}}`;
  }
  const array = shape.isArray ? `[${shape.array ? shapeSignature(shape.array, depth + 1) : 'unknown'}]` : '';
  return `${primitives}#${booleans}#${object}#${array}`;
}

function singularize(word: string): string {
  if (/ies$/i.test(word)) return `${word.slice(0, -3)}y`;
  if (/(?:x|ch|sh|ss)es$/i.test(word)) return word.slice(0, -2);
  if (/[^s]s$/i.test(word) && !/(?:ss|us|is)$/i.test(word)) return word.slice(0, -1);
  return word;
}

const sanitiseTypeName = (value: string): string => value.replace(/[^\p{L}\p{N}_$]/gu, '');

function safeTypeName(name: string): string {
  const pascal = sanitiseTypeName(toPascalCase(name));
  if (pascal === '') return 'Root';
  return /^\p{N}/u.test(pascal) ? `T${pascal}` : pascal;
}

interface TypeScriptProp {
  key: string;
  optional: boolean;
  readonly: boolean;
  type: string;
}

interface TypeScriptNode {
  name: string;
  props: TypeScriptProp[];
}

interface TypeScriptContext {
  declarations: TypeScriptNode[];
  signatureToName: Map<string, string>;
  nameToSignature: Map<string, string>;
  optional: boolean;
  readonly: boolean;
}

function uniqueTypeName(context: TypeScriptContext, suggested: string, signature: string): string {
  let base = sanitiseTypeName(suggested.trim());
  if (base === '') base = 'Type';
  if (/^\p{N}/u.test(base)) base = `T${base}`;
  let name = base;
  let counter = 2;
  while (context.nameToSignature.has(name) && context.nameToSignature.get(name) !== signature) {
    name = `${base}${counter}`;
    counter++;
  }
  context.nameToSignature.set(name, signature);
  return name;
}

function declareTsInterface(shape: JsonShape, suggested: string, context: TypeScriptContext): string {
  const signature = shapeSignature(shape);
  const existing = context.signatureToName.get(signature);
  if (existing) return existing;

  const name = uniqueTypeName(context, suggested, signature);
  context.signatureToName.set(signature, name);
  const node: TypeScriptNode = { name, props: [] };
  context.declarations.push(node);

  const objectShape = shape.object;
  if (!objectShape) return name;

  for (const [key, prop] of objectShape.props) {
    const base = prop.shape.isArray ? singularize(key) : key;
    const type = renderTsType(prop.shape, `${name}${toPascalCase(base)}`, context);
    node.props.push({
      key,
      optional: context.optional || prop.seen < objectShape.samples,
      readonly: context.readonly,
      type,
    });
  }
  return name;
}

function renderTsType(shape: JsonShape, suggested: string, context: TypeScriptContext): string {
  const parts: string[] = [];
  for (const primitive of PRIMITIVE_ORDER) {
    if (shape.primitives.has(primitive)) parts.push(primitive);
  }
  if (shape.object) parts.push(declareTsInterface(shape, suggested, context));
  if (shape.isArray) {
    const itemType = shape.array ? renderTsType(shape.array, suggested, context) : 'unknown';
    parts.push(itemType.includes('|') ? `(${itemType})[]` : `${itemType}[]`);
  }
  if (parts.length === 0) return 'unknown';
  return parts.join(' | ');
}

function formatTsInterface(node: TypeScriptNode, prefix: string): string {
  if (node.props.length === 0) return `${prefix}interface ${node.name} {}`;
  const lines = [`${prefix}interface ${node.name} {`];
  for (const prop of node.props) {
    const key = IDENTIFIER_RE.test(prop.key) ? prop.key : JSON.stringify(prop.key);
    lines.push(`  ${prop.readonly ? 'readonly ' : ''}${key}${prop.optional ? '?' : ''}: ${prop.type};`);
  }
  lines.push('}');
  return lines.join('\n');
}

export function jsonToTypeScript(
  value: unknown,
  rootName: string,
  options: { exportInterfaces: boolean; optional: boolean; readonly: boolean }
): string {
  const root = safeTypeName(rootName);
  const shape = shapeOf(value);
  const context: TypeScriptContext = {
    declarations: [],
    signatureToName: new Map(),
    nameToSignature: new Map(),
    optional: options.optional,
    readonly: options.readonly,
  };
  const rootSuggestion = shape.isArray && shape.object === null && shape.primitives.size === 0 ? `${root}Item` : root;
  const rootType = renderTsType(shape, rootSuggestion, context);
  const prefix = options.exportInterfaces ? 'export ' : '';
  const rootIsInterface = shape.object !== null && shape.primitives.size === 0 && !shape.isArray;
  const blocks: string[] = [];
  if (!rootIsInterface) blocks.push(`${prefix}type ${root} = ${rootType};`);
  for (const declaration of context.declarations) blocks.push(formatTsInterface(declaration, prefix));
  return blocks.join('\n\n');
}

function objectSchema(shape: JsonShape): Record<string, unknown> {
  const objectShape = shape.object;
  if (!objectShape) return { type: 'object' };
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const [key, prop] of objectShape.props) {
    properties[key] = schemaForShape(prop.shape);
    if (prop.seen === objectShape.samples) required.push(key);
  }
  const schema: Record<string, unknown> = { type: 'object', properties };
  if (required.length > 0) schema.required = required;
  return schema;
}

function schemaForShape(shape: JsonShape): Record<string, unknown> {
  const branches: Record<string, unknown>[] = [];
  if (shape.object) branches.push(objectSchema(shape));
  if (shape.isArray) {
    branches.push(shape.array ? { type: 'array', items: schemaForShape(shape.array) } : { type: 'array' });
  }

  const primitives: string[] = [];
  for (const primitive of PRIMITIVE_ORDER) {
    if (shape.primitives.has(primitive)) primitives.push(primitive);
  }
  if (primitives.length === 1 && primitives[0] === 'boolean' && branches.length === 0) {
    branches.push({ type: 'boolean', enum: [...shape.booleans].sort() });
  } else if (primitives.length === 1) {
    branches.push({ type: primitives[0] });
  } else if (primitives.length > 1) {
    branches.push({ type: primitives });
  }

  if (branches.length === 0) return {};
  if (branches.length === 1) return branches[0];
  return { anyOf: branches };
}

export function jsonSchemaFromValue(value: unknown, rootName: string): string {
  const schema: Record<string, unknown> = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: rootName.trim() === '' ? 'Root' : rootName.trim(),
    ...schemaForShape(shapeOf(value)),
  };
  return JSON.stringify(schema, null, 2);
}

/* ------------------------------------------------------------------ */
/* SQL                                                                 */
/* ------------------------------------------------------------------ */

type SqlTokenKind = 'word' | 'number' | 'string' | 'quoted' | 'comment' | 'punct' | 'operator';

interface SqlToken {
  kind: SqlTokenKind;
  text: string;
  upper: string;
}

const SQL_OPERATORS = [
  '->>', '::', '<=', '>=', '<>', '!=', '||', '->', ':=', '=>', '=', '<', '>',
  '+', '-', '*', '/', '%', '&', '|', '^', '~', '!',
];

const SQL_KEYWORDS = new Set<string>([
  'SELECT', 'FROM', 'WHERE', 'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET',
  'JOIN', 'LEFT', 'RIGHT', 'FULL', 'INNER', 'OUTER', 'CROSS', 'NATURAL', 'ON',
  'AND', 'OR', 'NOT', 'UNION', 'ALL', 'DISTINCT', 'EXCEPT', 'INTERSECT', 'INSERT',
  'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'RETURNING', 'WITH', 'RECURSIVE',
  'AS', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'IN', 'IS', 'NULL', 'LIKE', 'ILIKE',
  'BETWEEN', 'EXISTS', 'ASC', 'DESC', 'CREATE', 'ALTER', 'DROP', 'TABLE', 'VIEW',
  'INDEX', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'DEFAULT', 'UNIQUE',
  'CONSTRAINT', 'CHECK', 'ADD', 'COLUMN', 'CASCADE', 'RESTRICT', 'REPLACE',
  'TRUNCATE', 'BEGIN', 'COMMIT', 'ROLLBACK', 'GRANT', 'REVOKE', 'USING', 'OVER',
  'PARTITION', 'WINDOW', 'FILTER', 'LATERAL', 'CAST', 'TRUE', 'FALSE',
  'CURRENT_DATE', 'CURRENT_TIMESTAMP', 'CURRENT_TIME', 'INTERVAL', 'DATE', 'TIME',
  'TIMESTAMP', 'BOOLEAN', 'INTEGER', 'INT', 'BIGINT', 'SMALLINT', 'TEXT', 'VARCHAR',
  'CHAR', 'DECIMAL', 'NUMERIC', 'REAL', 'DOUBLE', 'FLOAT', 'SERIAL', 'BIGSERIAL',
  'JSON', 'JSONB', 'UUID', 'BYTEA', 'BLOB', 'IF', 'EXPLAIN', 'ANALYZE',
]);

const SQL_JOIN_PHRASES = new Set<string>([
  'JOIN', 'LEFT JOIN', 'LEFT OUTER JOIN', 'RIGHT JOIN', 'RIGHT OUTER JOIN',
  'INNER JOIN', 'FULL JOIN', 'FULL OUTER JOIN', 'CROSS JOIN', 'NATURAL JOIN',
]);

const SQL_CLAUSE_PHRASES = new Set<string>([
  'SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET',
  'UNION', 'UNION ALL', 'UNION DISTINCT', 'EXCEPT', 'INTERSECT', 'INSERT INTO',
  'VALUES', 'UPDATE', 'SET', 'DELETE FROM', 'RETURNING', 'WITH', 'REPLACE INTO',
]);

const SQL_CONDITION_PHRASES = new Set<string>(['AND', 'OR', 'ON']);

const SQL_RELATION_KEYWORDS = new Set<string>(['FROM', 'INTO', 'UPDATE', 'JOIN', 'TABLE', 'DELETE', 'TRUNCATE', 'VIEW']);

const SQL_PHRASES: readonly (readonly string[])[] = [
  ['LEFT', 'OUTER', 'JOIN'],
  ['RIGHT', 'OUTER', 'JOIN'],
  ['FULL', 'OUTER', 'JOIN'],
  ['LEFT', 'JOIN'],
  ['RIGHT', 'JOIN'],
  ['INNER', 'JOIN'],
  ['FULL', 'JOIN'],
  ['CROSS', 'JOIN'],
  ['NATURAL', 'JOIN'],
  ['GROUP', 'BY'],
  ['ORDER', 'BY'],
  ['UNION', 'ALL'],
  ['UNION', 'DISTINCT'],
  ['INSERT', 'INTO'],
  ['DELETE', 'FROM'],
  ['REPLACE', 'INTO'],
  ['JOIN'],
  ['SELECT'],
  ['FROM'],
  ['WHERE'],
  ['HAVING'],
  ['LIMIT'],
  ['OFFSET'],
  ['UNION'],
  ['EXCEPT'],
  ['INTERSECT'],
  ['VALUES'],
  ['UPDATE'],
  ['SET'],
  ['RETURNING'],
  ['WITH'],
  ['AND'],
  ['OR'],
  ['ON'],
];

function matchSqlOperator(input: string, index: number): string | null {
  for (const operator of SQL_OPERATORS) {
    if (input.startsWith(operator, index)) return operator;
  }
  return null;
}

function tokeniseSql(input: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let index = 0;
  while (index < input.length) {
    const char = input[index];

    if (/\s/.test(char)) {
      index++;
      continue;
    }

    if (char === '-' && input[index + 1] === '-') {
      let end = input.indexOf('\n', index);
      if (end < 0) end = input.length;
      tokens.push({ kind: 'comment', text: input.slice(index, end).trimEnd(), upper: '' });
      index = end;
      continue;
    }

    if (char === '/' && input[index + 1] === '*') {
      const end = input.indexOf('*/', index + 2);
      const stop = end < 0 ? input.length : end + 2;
      tokens.push({ kind: 'comment', text: input.slice(index, stop), upper: '' });
      index = stop;
      continue;
    }

    if (char === "'" || char === '"' || char === '`') {
      const quote = char;
      let cursor = index + 1;
      let text = quote;
      while (cursor < input.length) {
        const current = input[cursor];
        text += current;
        if (current === '\\' && cursor + 1 < input.length) {
          text += input[cursor + 1];
          cursor += 2;
          continue;
        }
        if (current === quote) {
          if (input[cursor + 1] === quote) {
            text += input[cursor + 1];
            cursor += 2;
            continue;
          }
          cursor++;
          break;
        }
        cursor++;
      }
      tokens.push({ kind: quote === "'" ? 'string' : 'quoted', text, upper: '' });
      index = cursor;
      continue;
    }

    if (char === '(' || char === ')' || char === ',' || char === ';' || char === '.') {
      tokens.push({ kind: 'punct', text: char, upper: char });
      index++;
      continue;
    }

    const operator = matchSqlOperator(input, index);
    if (operator) {
      tokens.push({ kind: 'operator', text: operator, upper: operator });
      index += operator.length;
      continue;
    }

    if ((char === ':' || char === '@' || char === '$' || char === '#') && /[A-Za-z0-9_]/.test(input[index + 1] ?? '')) {
      let cursor = index + 1;
      while (cursor < input.length && /[A-Za-z0-9_]/.test(input[cursor])) cursor++;
      const text = input.slice(index, cursor);
      tokens.push({ kind: 'word', text, upper: text.toUpperCase() });
      index = cursor;
      continue;
    }

    if (/[0-9]/.test(char)) {
      const match = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(input.slice(index));
      if (match) {
        tokens.push({ kind: 'number', text: match[0], upper: match[0] });
        index += match[0].length;
        continue;
      }
    }

    if (/[A-Za-z_\u0080-\uffff]/.test(char)) {
      let cursor = index + 1;
      while (cursor < input.length && /[A-Za-z0-9_$]/.test(input[cursor])) cursor++;
      const text = input.slice(index, cursor);
      tokens.push({ kind: 'word', text, upper: text.toUpperCase() });
      index = cursor;
      continue;
    }

    tokens.push({ kind: 'operator', text: char, upper: char });
    index++;
  }
  return tokens;
}

function sqlPhraseAt(tokens: SqlToken[], index: number): { text: string; length: number } | null {
  for (const phrase of SQL_PHRASES) {
    if (index + phrase.length > tokens.length) continue;
    let matched = true;
    for (let offset = 0; offset < phrase.length; offset++) {
      const token = tokens[index + offset];
      if (token.kind !== 'word' || token.upper !== phrase[offset]) {
        matched = false;
        break;
      }
    }
    if (matched) return { text: phrase.join(' '), length: phrase.length };
  }
  return null;
}

function sqlBreakFor(phrase: string): 'clause' | 'join' | 'condition' | 'none' {
  if (SQL_JOIN_PHRASES.has(phrase)) return 'join';
  if (SQL_CONDITION_PHRASES.has(phrase)) return 'condition';
  if (SQL_CLAUSE_PHRASES.has(phrase)) return 'clause';
  return 'none';
}

function sqlSpaceBetween(previous: SqlToken, next: SqlToken, beforePrevious: SqlToken | null = null): boolean {
  if (previous.kind === 'punct' && (previous.text === '(' || previous.text === '.')) return false;
  if (next.kind === 'punct' && (next.text === ',' || next.text === ')' || next.text === ';' || next.text === '.')) {
    return false;
  }
  if (previous.kind === 'operator' && previous.text === '::') return false;
  if (next.kind === 'operator' && next.text === '::') return false;
  if (next.kind === 'punct' && next.text === '(') {
    // "COUNT(*)" is a call, but "INSERT INTO users (id)" and "CREATE TABLE t (id)" are not.
    if (previous.kind === 'word' && !SQL_KEYWORDS.has(previous.upper)) {
      const relational = beforePrevious !== null && beforePrevious.kind === 'word' && SQL_RELATION_KEYWORDS.has(beforePrevious.upper);
      return relational;
    }
    if (previous.kind === 'quoted') return false;
  }
  return true;
}

function findSubqueryParens(tokens: SqlToken[]): { openers: Set<number>; closers: Set<number> } {
  const stack: number[] = [];
  const openers = new Set<number>();
  const closers = new Set<number>();
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token.kind === 'punct' && token.text === '(') {
      stack.push(index);
      continue;
    }
    if (token.kind !== 'punct' || token.text !== ')') continue;
    const open = stack.pop();
    if (open === undefined) continue;
    let inner = open + 1;
    while (inner < index && tokens[inner].kind === 'comment') inner++;
    const first = tokens[inner];
    if (inner < index && first.kind === 'word' && (first.upper === 'SELECT' || first.upper === 'WITH')) {
      openers.add(open);
      closers.add(index);
    }
  }
  return { openers, closers };
}

function formatSqlStatement(tokens: SqlToken[], keywordCase: 'upper' | 'lower' | 'preserve', indentUnit: string): string {
  const { openers, closers } = findSubqueryParens(tokens);
  const lines: string[] = [];
  const parenStack: boolean[] = [];
  let line = '';
  let depth = 0;
  let previous: SqlToken | null = null;

  const hasContent = (): boolean => line.trim() !== '';
  const startLine = (level: number): void => {
    line = indentUnit.repeat(Math.max(0, level));
  };
  const flush = (): void => {
    const trimmed = line.replace(/\s+$/, '');
    if (trimmed.trim() !== '') lines.push(trimmed);
    line = '';
  };
  const breakLine = (level: number): void => {
    flush();
    startLine(level);
  };
  const append = (text: string, space: boolean): void => {
    if (space && hasContent()) line += ' ';
    line += text;
  };
  const renderWord = (original: string, upper: string): string => {
    if (!SQL_KEYWORDS.has(upper)) return original;
    if (keywordCase === 'upper') return original.toUpperCase();
    if (keywordCase === 'lower') return original.toLowerCase();
    return original;
  };

  startLine(0);
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];

    if (token.kind === 'comment') {
      if (token.text.startsWith('--')) {
        append(token.text, hasContent());
        breakLine(depth);
        previous = null;
      } else if (!hasContent()) {
        append(token.text, false);
        breakLine(depth);
        previous = null;
      } else {
        append(token.text, true);
        previous = token;
      }
      continue;
    }

    if (token.kind === 'word') {
      const phrase = sqlPhraseAt(tokens, index);
      if (phrase) {
        const inlineParenthesis = parenStack.length > 0 && parenStack[parenStack.length - 1] === false;
        const breakKind = sqlBreakFor(phrase.text);
        if (!inlineParenthesis) {
          if (breakKind === 'clause' || breakKind === 'join') breakLine(depth);
          else if (breakKind === 'condition') breakLine(depth + 1);
        }
        const words = phrase.text.split(' ');
        words.forEach((word, offset) => {
          const original = tokens[index + offset].text;
          // If the break was suppressed (inline parentheses) the first word still needs a space.
          append(renderWord(original, word), offset > 0 || hasContent());
        });
        previous = tokens[index + phrase.length - 1];
        index += phrase.length - 1;
        continue;
      }
    }

    if (token.kind === 'punct' && token.text === '(') {
      const beforePrevious = index >= 2 ? tokens[index - 2] : null;
      append('(', previous !== null && sqlSpaceBetween(previous, token, beforePrevious));
      const multiline = openers.has(index);
      parenStack.push(multiline);
      depth++;
      if (multiline) breakLine(depth);
      previous = token;
      continue;
    }

    if (token.kind === 'punct' && token.text === ')') {
      depth = Math.max(0, depth - 1);
      parenStack.pop();
      if (closers.has(index)) breakLine(depth);
      append(')', false);
      previous = token;
      continue;
    }

    if (token.kind === 'punct' && token.text === ';') {
      append(';', false);
      flush();
      previous = token;
      startLine(depth);
      continue;
    }

    const text = token.kind === 'word' ? renderWord(token.text, token.upper) : token.text;
    append(text, previous !== null && sqlSpaceBetween(previous, token));
    previous = token;
  }
  flush();
  return lines.join('\n');
}

export function formatSql(
  input: string,
  options: { keywordCase: 'upper' | 'lower' | 'preserve'; indent: number; linesBetweenStatements: number }
): string {
  const tokens = tokeniseSql(input);
  if (tokens.length === 0) return '';
  const indentUnit = ' '.repeat(Math.max(0, Math.floor(options.indent)));

  const statements: SqlToken[][] = [];
  let current: SqlToken[] = [];
  for (const token of tokens) {
    if (token.kind === 'punct' && token.text === ';') {
      current.push(token);
      statements.push(current);
      current = [];
    } else {
      current.push(token);
    }
  }
  if (current.length > 0) statements.push(current);

  const blankLines = Math.max(0, Math.floor(options.linesBetweenStatements));
  const gap = '\n'.repeat(1 + blankLines);
  return statements
    .map((statement) => formatSqlStatement(statement, options.keywordCase, indentUnit))
    .filter((statement) => statement.trim() !== '')
    .join(gap);
}

export function minifySql(input: string): string {
  const tokens = tokeniseSql(input);
  let output = '';
  let previous: SqlToken | null = null;
  for (const token of tokens) {
    if (token.kind === 'comment' && token.text.startsWith('--')) {
      if (output !== '' && !output.endsWith('\n')) output += ' ';
      output += token.text;
      output += '\n';
      previous = null;
      continue;
    }
    if (previous !== null && sqlSpaceBetween(previous, token)) output += ' ';
    output += token.text;
    previous = token;
  }
  return output.trim();
}

const SQL_LITERAL_QUOTES: Record<'single' | 'double' | 'backtick', string> = {
  single: "'",
  double: '"',
  backtick: '`',
};

const SQL_NUMBER_LITERAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

function quoteSqlLiteral(value: string, quote: string): string {
  const trimmed = value.trim();
  if (/^null$/i.test(trimmed)) return 'NULL';
  if (SQL_NUMBER_LITERAL.test(trimmed)) return trimmed;
  return `${quote}${value.split(quote).join(quote + quote)}${quote}`;
}

function quoteSqlIdentifier(name: string, quote: 'single' | 'double' | 'backtick'): string {
  if (name.includes('.')) {
    return name.split('.').map((part) => quoteSqlIdentifier(part, quote)).join('.');
  }
  if (IDENTIFIER_RE.test(name) && !SQL_KEYWORDS.has(name.toUpperCase())) return name;
  // Identifiers never use a single-quoted string, even when values do.
  const character = quote === 'backtick' ? '`' : '"';
  return `${character}${name.split(character).join(character + character)}${character}`;
}

/**
 * Builds batched INSERT statements (1000 rows per statement). Values equal to
 * NULL (case-insensitive) become SQL NULL, numeric strings stay unquoted, and
 * identifiers are quoted with double quotes or backticks as required — never
 * with the single quote used for string values.
 */
export function sqlInsertFromRows(
  table: { name: string; columns: string[]; rows: string[][] },
  quote: 'single' | 'double' | 'backtick'
): string {
  if (table.rows.length === 0 || table.columns.length === 0) return '';
  const quoteCharacter = SQL_LITERAL_QUOTES[quote];
  const tableName = quoteSqlIdentifier(table.name, quote);
  const columns = table.columns.map((column) => quoteSqlIdentifier(column, quote)).join(', ');
  const batchSize = 1000;
  const statements: string[] = [];

  for (let start = 0; start < table.rows.length; start += batchSize) {
    const batch = table.rows.slice(start, start + batchSize);
    const tuples = batch.map((row) => {
      const cells = table.columns.map((_, index) => quoteSqlLiteral(row[index] ?? '', quoteCharacter));
      return `  (${cells.join(', ')})`;
    });
    statements.push(`INSERT INTO ${tableName} (${columns}) VALUES\n${tuples.join(',\n')};`);
  }
  return statements.join('\n\n');
}

/**
 * Builds an IN list in chunks of 1000 values. Numeric strings and NULL pass
 * through unquoted; everything else is a single-quoted string.
 */
export function sqlInClause(values: string[], column: string): string {
  if (values.length === 0) return `${column} IN (NULL)`;
  const literal = (value: string): string => {
    const trimmed = value.trim();
    if (/^null$/i.test(trimmed)) return 'NULL';
    if (SQL_NUMBER_LITERAL.test(trimmed)) return trimmed;
    return `'${value.split("'").join("''")}'`;
  };
  const chunks: string[] = [];
  for (let start = 0; start < values.length; start += 1000) {
    const chunk = values.slice(start, start + 1000).map(literal).join(', ');
    chunks.push(`${column} IN (${chunk})`);
  }
  return chunks.join('\nOR ');
}

/* ------------------------------------------------------------------ */
/* HTML                                                                */
/* ------------------------------------------------------------------ */

type HtmlElementNode = {
  type: 'element';
  tag: string;
  openTag: string;
  closeTag: string;
  void: boolean;
  selfClosing: boolean;
  raw: boolean;
  children: HtmlNode[];
};

type HtmlNode =
  | { type: 'text'; value: string }
  | { type: 'comment'; value: string }
  | { type: 'doctype'; value: string }
  | HtmlElementNode;

const HTML_VOID_TAGS = new Set<string>([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
]);

const HTML_RAW_TAGS = new Set<string>(['pre', 'textarea', 'script', 'style']);

const HTML_INLINE_TAGS = new Set<string>([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'button', 'cite', 'code', 'data', 'del',
  'dfn', 'em', 'i', 'img', 'input', 'ins', 'kbd', 'label', 'mark', 'meter', 'output',
  'picture', 'progress', 'q', 'ruby', 's', 'samp', 'select', 'small', 'span',
  'strong', 'sub', 'sup', 'time', 'u', 'var', 'video', 'audio', 'canvas', 'svg',
  'wbr',
]);

const HTML_TAG_NAME_RE = /^<\s*([a-zA-Z][a-zA-Z0-9:-]*)/;

/** Collapses whitespace outside quoted attribute values and keeps the tag intact. */
function normaliseHtmlTag(raw: string): string {
  let output = '';
  let quote: string | null = null;
  let pendingSpace = false;
  for (const char of raw) {
    if (quote) {
      output += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      if (pendingSpace && output !== '') output += ' ';
      pendingSpace = false;
      quote = char;
      output += char;
      continue;
    }
    if (/\s/.test(char)) {
      pendingSpace = true;
      continue;
    }
    if (pendingSpace && output !== '') output += ' ';
    pendingSpace = false;
    output += char;
  }
  return output.trim();
}

/** Finds the closing `>` of a tag while ignoring `>` inside quoted attribute values. */
function findTagEnd(input: string, start: number): number {
  let quote: string | null = null;
  for (let index = start + 1; index < input.length; index++) {
    const char = input[index];
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '>') return index + 1;
  }
  return input.length;
}

function parseHtml(input: string): HtmlNode[] {
  const root: HtmlNode[] = [];
  const stack: HtmlElementNode[] = [];
  const currentChildren = (): HtmlNode[] => (stack.length > 0 ? stack[stack.length - 1].children : root);
  const push = (node: HtmlNode): void => {
    currentChildren().push(node);
  };
  let index = 0;

  while (index < input.length) {
    const nextTag = input.indexOf('<', index);
    if (nextTag < 0) {
      if (index < input.length) push({ type: 'text', value: input.slice(index) });
      break;
    }
    if (nextTag > index) push({ type: 'text', value: input.slice(index, nextTag) });

    if (input.startsWith('<!--', nextTag)) {
      const end = input.indexOf('-->', nextTag + 4);
      const stop = end < 0 ? input.length : end + 3;
      push({ type: 'comment', value: input.slice(nextTag, stop) });
      index = stop;
      continue;
    }

    if (input.startsWith('<!', nextTag) || input.startsWith('<?', nextTag)) {
      const stop = findTagEnd(input, nextTag);
      const raw = input.slice(nextTag, stop);
      push({ type: /^<!doctype/i.test(raw) ? 'doctype' : 'comment', value: raw });
      index = stop;
      continue;
    }

    if (input[nextTag + 1] === '/') {
      const stop = findTagEnd(input, nextTag);
      const raw = input.slice(nextTag, stop);
      const name = /^<\/\s*([^\s>]+)/.exec(raw)?.[1]?.toLowerCase() ?? '';
      let depth = stack.length - 1;
      while (depth >= 0 && stack[depth].tag !== name) depth--;
      if (depth >= 0) {
        for (let cursor = stack.length - 1; cursor >= depth; cursor--) {
          const element = stack[cursor];
          element.closeTag = cursor === depth ? normaliseHtmlTag(raw) : `</${element.tag}>`;
        }
        stack.length = depth;
      }
      index = stop;
      continue;
    }

    const stop = findTagEnd(input, nextTag);
    const raw = input.slice(nextTag, stop);
    const nameMatch = HTML_TAG_NAME_RE.exec(raw);
    if (!nameMatch) {
      push({ type: 'text', value: '<' });
      index = nextTag + 1;
      continue;
    }

    const tag = nameMatch[1].toLowerCase();
    const selfClosing = /\/\s*>$/.test(raw);
    const isVoid = HTML_VOID_TAGS.has(tag);
    const element: HtmlElementNode = {
      type: 'element',
      tag,
      openTag: normaliseHtmlTag(raw),
      closeTag: '',
      void: isVoid,
      selfClosing: selfClosing && !isVoid,
      raw: HTML_RAW_TAGS.has(tag),
      children: [],
    };
    push(element);
    index = stop;
    if (isVoid || selfClosing) continue;

    if (element.raw) {
      const closeRe = new RegExp(`</${tag}\\s*>`, 'i');
      const rest = input.slice(index);
      const match = closeRe.exec(rest);
      if (!match) {
        if (rest !== '') element.children.push({ type: 'text', value: rest });
        index = input.length;
      } else {
        if (match.index > 0) element.children.push({ type: 'text', value: rest.slice(0, match.index) });
        element.closeTag = normaliseHtmlTag(rest.slice(match.index, match.index + match[0].length));
        index += match.index + match[0].length;
      }
      continue;
    }
    stack.push(element);
  }
  return root;
}

function collapseHtmlText(value: string, trimStart: boolean): string {
  const collapsed = value.replace(/[ \t\r\n\f]+/g, ' ');
  return trimStart ? collapsed.replace(/^ /, '') : collapsed;
}

function renderInlineHtmlNode(node: HtmlNode): string {
  if (node.type === 'text') return collapseHtmlText(node.value, false);
  if (node.type === 'comment' || node.type === 'doctype') return node.value;
  if (node.void || node.selfClosing) return node.openTag;
  if (node.closeTag === '') return `${node.openTag}${renderInlineHtmlNodes(node.children)}`;
  return `${node.openTag}${renderInlineHtmlNodes(node.children)}${node.closeTag}`;
}

function renderInlineHtmlNodes(nodes: HtmlNode[]): string {
  let output = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      output += collapseHtmlText(node.value, output === '');
      continue;
    }
    output += renderInlineHtmlNode(node);
  }
  return output.replace(/\s+$/, '');
}

function isInlineHtmlNode(node: HtmlNode): boolean {
  return node.type !== 'element' || HTML_INLINE_TAGS.has(node.tag);
}

function renderHtmlElement(element: HtmlElementNode, level: number, indentUnit: string, lines: string[]): void {
  const indent = indentUnit.repeat(level);
  if (element.void || element.selfClosing) {
    lines.push(`${indent}${element.openTag}`);
    return;
  }
  if (element.raw) {
    const content = element.children.map((child) => (child.type === 'text' ? child.value : '')).join('');
    // Keep pre/textarea/script/style byte-for-byte: indenting them would change what they mean.
    lines.push(`${indent}${element.openTag}${content}${element.closeTag}`);
    return;
  }
  if (element.closeTag === '') {
    lines.push(`${indent}${element.openTag}`);
    renderHtmlNodes(element.children, level + 1, indentUnit, lines);
    return;
  }
  const hasBlockChild = element.children.some(
    (child) => child.type === 'element' && !HTML_INLINE_TAGS.has(child.tag)
  );
  if (!hasBlockChild) {
    lines.push(`${indent}${element.openTag}${renderInlineHtmlNodes(element.children)}${element.closeTag}`);
    return;
  }
  lines.push(`${indent}${element.openTag}`);
  renderHtmlNodes(element.children, level + 1, indentUnit, lines);
  lines.push(`${indent}${element.closeTag}`);
}

function renderHtmlNodes(nodes: HtmlNode[], level: number, indentUnit: string, lines: string[]): void {
  let run: HtmlNode[] = [];
  const flushRun = (): void => {
    if (run.length === 0) return;
    const text = renderInlineHtmlNodes(run).trim();
    if (text !== '') lines.push(`${indentUnit.repeat(level)}${text}`);
    run = [];
  };
  for (const node of nodes) {
    if (node.type === 'doctype') {
      flushRun();
      lines.push(`${indentUnit.repeat(level)}${node.value}`);
      continue;
    }
    if (node.type === 'element' && !isInlineHtmlNode(node)) {
      flushRun();
      renderHtmlElement(node, level, indentUnit, lines);
      continue;
    }
    run.push(node);
  }
  flushRun();
}

export function formatHtml(input: string, indent: number): string {
  if (input.trim() === '') return '';
  const indentUnit = ' '.repeat(Math.max(0, Math.floor(indent)));
  const lines: string[] = [];
  renderHtmlNodes(parseHtml(input), 0, indentUnit, lines);
  return lines.join('\n');
}

function collapseSpacesOutsideTags(text: string): string {
  let output = '';
  let inTag = false;
  let inPlaceholder = false;
  let quote: string | null = null;
  let pendingSpace = false;
  let lastWasTag = false;
  let lastTagInline = false;
  let tagBuffer = '';

  const flushPending = (): void => {
    if (!pendingSpace) return;
    // Whitespace after a block tag is insignificant; after text or an inline tag it is not.
    if (output !== '' && (!lastWasTag || lastTagInline)) output += ' ';
    pendingSpace = false;
  };

  for (const char of text) {
    if (inPlaceholder) {
      output += char;
      if (char === '\u0000') {
        inPlaceholder = false;
        lastWasTag = false;
        lastTagInline = false;
      }
      continue;
    }
    if (char === '\u0000') {
      flushPending();
      inPlaceholder = true;
      output += char;
      continue;
    }
    if (inTag) {
      output += char;
      tagBuffer += char;
      if (quote !== null) {
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === '>') {
        inTag = false;
        const name = /^<\s*\/?\s*([a-zA-Z][a-zA-Z0-9:-]*)/.exec(tagBuffer)?.[1]?.toLowerCase() ?? '';
        lastTagInline = HTML_INLINE_TAGS.has(name);
        lastWasTag = true;
        tagBuffer = '';
      }
      continue;
    }
    if (char === '<') {
      flushPending();
      inTag = true;
      tagBuffer = '<';
      output += char;
      continue;
    }
    if (/\s/.test(char)) {
      pendingSpace = true;
      continue;
    }
    flushPending();
    output += char;
    lastWasTag = false;
    lastTagInline = false;
  }
  return output.trim();
}

export function minifyHtml(input: string): string {
  const segments: string[] = [];
  const preserve = (value: string): string => `\u0000${segments.push(value) - 1}\u0000`;
  let output = '';
  let index = 0;

  while (index < input.length) {
    const nextTag = input.indexOf('<', index);
    if (nextTag < 0) {
      output += collapseHtmlText(input.slice(index), output === '');
      break;
    }
    if (nextTag > index) output += collapseHtmlText(input.slice(index, nextTag), output === '');

    if (input.startsWith('<!--', nextTag)) {
      const end = input.indexOf('-->', nextTag + 4);
      const stop = end < 0 ? input.length : end + 3;
      const comment = input.slice(nextTag, stop);
      // Keep conditional comments; drop the rest.
      if (/^<!--\s*\[if/i.test(comment) || /^<!--\s*<!\[endif/i.test(comment)) output += preserve(comment);
      index = stop;
      continue;
    }

    if (input.startsWith('<!', nextTag) || input.startsWith('<?', nextTag)) {
      const stop = findTagEnd(input, nextTag);
      output += preserve(input.slice(nextTag, stop));
      index = stop;
      continue;
    }

    if (input[nextTag + 1] === '/') {
      const stop = findTagEnd(input, nextTag);
      output += normaliseHtmlTag(input.slice(nextTag, stop));
      index = stop;
      continue;
    }

    const stop = findTagEnd(input, nextTag);
    const raw = input.slice(nextTag, stop);
    if (!HTML_TAG_NAME_RE.test(raw)) {
      output += '&lt;';
      index = nextTag + 1;
      continue;
    }
    output += normaliseHtmlTag(raw);
    index = stop;

    const tag = (HTML_TAG_NAME_RE.exec(raw)?.[1] ?? '').toLowerCase();
    if (!HTML_RAW_TAGS.has(tag) || /\/\s*>$/.test(raw)) continue;
    const closeRe = new RegExp(`</${tag}\\s*>`, 'i');
    const rest = input.slice(index);
    const match = closeRe.exec(rest);
    if (!match) {
      output += preserve(rest);
      index = input.length;
      continue;
    }
    output += preserve(rest.slice(0, match.index));
    output += preserve(rest.slice(match.index, match.index + match[0].length));
    index += match.index + match[0].length;
  }

  return collapseSpacesOutsideTags(output).replace(/\u0000(\d+)\u0000/g, (_, slot: string) => segments[Number(slot)]);
}

/* ------------------------------------------------------------------ */
/* XML                                                                 */
/* ------------------------------------------------------------------ */

function xmlEscapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function xmlEscapeAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;')
    .replace(/\t/g, '&#9;')
    .replace(/\n/g, '&#10;')
    .replace(/\r/g, '&#13;');
}

function xmlAttributes(element: Element): string {
  let output = '';
  for (const attribute of Array.from(element.attributes)) {
    output += ` ${attribute.name}="${xmlEscapeAttribute(attribute.value)}"`;
  }
  return output;
}

function serialiseXmlNode(node: Node): string {
  if (node.nodeType === Node.COMMENT_NODE) return `<!--${node.nodeValue ?? ''}-->`;
  if (node.nodeType === Node.CDATA_SECTION_NODE) return `<![CDATA[${node.nodeValue ?? ''}]]>`;
  if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
    const value = node.nodeValue ?? '';
    return `<?${node.nodeName}${value === '' ? '' : ` ${value}`}?>`;
  }
  return node.nodeValue ?? '';
}

function serialiseXmlChildren(element: Element): string {
  let output = '';
  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const childElement = child as Element;
      const start = `<${childElement.nodeName}${xmlAttributes(childElement)}`;
      if (childElement.childNodes.length === 0) output += `${start}/>`;
      else output += `${start}>${serialiseXmlChildren(childElement)}</${childElement.nodeName}>`;
      continue;
    }
    if (child.nodeType === Node.TEXT_NODE) {
      output += xmlEscapeText(child.nodeValue ?? '');
      continue;
    }
    output += serialiseXmlNode(child);
  }
  return output;
}

function serialiseDoctype(doctype: DocumentType): string {
  if (doctype.publicId !== '') {
    const system = doctype.systemId === '' ? '' : ` "${doctype.systemId}"`;
    return `<!DOCTYPE ${doctype.name} PUBLIC "${doctype.publicId}"${system}>`;
  }
  if (doctype.systemId !== '') return `<!DOCTYPE ${doctype.name} SYSTEM "${doctype.systemId}">`;
  return `<!DOCTYPE ${doctype.name}>`;
}

function renderXmlElement(element: Element, level: number, indentUnit: string, lines: string[]): void {
  const indent = indentUnit.repeat(level);
  const start = `<${element.nodeName}${xmlAttributes(element)}`;
  const allChildren = Array.from(element.childNodes);
  const meaningful = allChildren.filter(
    (node) => !(node.nodeType === Node.TEXT_NODE && (node.nodeValue ?? '').trim() === '')
  );
  if (meaningful.length === 0) {
    lines.push(`${indent}${start}/>`);
    return;
  }

  const preserveWhitespace = element.getAttribute('xml:space') === 'preserve';
  const elementChildren = meaningful.filter((node) => node.nodeType === Node.ELEMENT_NODE);
  const textChildren = meaningful.filter(
    (node) => node.nodeType === Node.TEXT_NODE && (node.nodeValue ?? '') !== ''
  );
  if (preserveWhitespace || (elementChildren.length > 0 && textChildren.length > 0)) {
    lines.push(`${indent}${start}>${serialiseXmlChildren(element)}</${element.nodeName}>`);
    return;
  }
  if (elementChildren.length === 0) {
    lines.push(`${indent}${start}>${serialiseXmlChildren(element)}</${element.nodeName}>`);
    return;
  }

  lines.push(`${indent}${start}>`);
  const childIndent = indentUnit.repeat(level + 1);
  for (const child of allChildren) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      renderXmlElement(child as Element, level + 1, indentUnit, lines);
    } else if (child.nodeType === Node.TEXT_NODE) {
      const value = child.nodeValue ?? '';
      if (value.trim() !== '') lines.push(`${childIndent}${xmlEscapeText(value.trim())}`);
    } else if (child.nodeType === Node.COMMENT_NODE || child.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
      lines.push(`${childIndent}${serialiseXmlNode(child)}`);
    } else if (child.nodeType === Node.CDATA_SECTION_NODE) {
      lines.push(`${childIndent}${serialiseXmlNode(child)}`);
    }
  }
  lines.push(`${indent}</${element.nodeName}>`);
}

export function formatXml(input: string, indent: number): { output: string; error?: string } {
  if (input.trim() === '') return { output: '' };
  if (typeof DOMParser === 'undefined') {
    return { output: input, error: 'DOMParser is not available in this environment.' };
  }
  const document = new DOMParser().parseFromString(input, 'application/xml');
  const errorNode = document.getElementsByTagName('parsererror')[0];
  if (errorNode) {
    const message = (errorNode.textContent ?? 'Invalid XML.').replace(/\s+/g, ' ').trim();
    return { output: input, error: message === '' ? 'Invalid XML.' : message };
  }

  const indentUnit = ' '.repeat(Math.max(0, Math.floor(indent)));
  const lines: string[] = [];
  if (document.doctype) lines.push(serialiseDoctype(document.doctype));
  for (const node of Array.from(document.childNodes)) {
    if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
      lines.push(serialiseXmlNode(node));
      continue;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      renderXmlElement(node as Element, 0, indentUnit, lines);
      continue;
    }
    if (node.nodeType === Node.COMMENT_NODE) lines.push(serialiseXmlNode(node));
  }
  return { output: lines.join('\n') };
}

export function validateXml(input: string): {
  valid: boolean;
  error?: string;
  rootElement?: string;
  elementCount?: number;
} {
  if (input.trim() === '') return { valid: false, error: 'There is no XML to validate.' };
  if (typeof DOMParser === 'undefined') return { valid: false, error: 'DOMParser is not available in this environment.' };
  const document = new DOMParser().parseFromString(input, 'application/xml');
  const errorNode = document.getElementsByTagName('parsererror')[0];
  if (errorNode) {
    const message = (errorNode.textContent ?? 'Invalid XML.').replace(/\s+/g, ' ').trim();
    return { valid: false, error: message === '' ? 'Invalid XML.' : message };
  }
  const root = document.documentElement;
  if (!root) return { valid: false, error: 'The document has no root element.' };
  return {
    valid: true,
    rootElement: root.nodeName,
    elementCount: document.getElementsByTagName('*').length,
  };
}

/* ------------------------------------------------------------------ */
/* CSS                                                                 */
/* ------------------------------------------------------------------ */

interface CssDeclaration {
  kind: 'declaration';
  property: string;
  value: string;
}

interface CssCommentNode {
  kind: 'comment';
  text: string;
}

interface CssRuleNode {
  kind: 'rule';
  prelude: string;
  children: CssNode[] | null;
}

type CssNode = CssDeclaration | CssCommentNode | CssRuleNode;

function findCssColon(text: string): number {
  let quote: string | null = null;
  let paren = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quote) {
      if (char === quote && text[index - 1] !== '\\') quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(') paren++;
    else if (char === ')') paren = Math.max(0, paren - 1);
    else if (char === ':' && paren === 0) return index;
  }
  return -1;
}

function cssStatement(text: string): CssNode {
  if (text.startsWith('@')) return { kind: 'rule', prelude: text, children: null };
  const colon = findCssColon(text);
  if (colon < 0) return { kind: 'rule', prelude: text, children: null };
  return {
    kind: 'declaration',
    property: text.slice(0, colon).trim(),
    value: text.slice(colon + 1).trim(),
  };
}

function parseCssNodes(input: string, start: number, inBlock: boolean): { nodes: CssNode[]; index: number } {
  const nodes: CssNode[] = [];
  let index = start;

  while (index < input.length) {
    while (index < input.length && /\s/.test(input[index])) index++;
    if (index >= input.length) break;

    if (input[index] === '}') {
      index++;
      if (inBlock) return { nodes, index };
      continue;
    }

    if (input.startsWith('/*', index)) {
      const end = input.indexOf('*/', index + 2);
      const stop = end < 0 ? input.length : end + 2;
      nodes.push({ kind: 'comment', text: input.slice(index, stop) });
      index = stop;
      continue;
    }

    let prelude = '';
    let quote: string | null = null;
    let parenDepth = 0;
    let terminator: '{' | ';' | '}' | null = null;

    while (index < input.length) {
      if (input.startsWith('/*', index)) {
        const end = input.indexOf('*/', index + 2);
        const stop = end < 0 ? input.length : end + 2;
        prelude += input.slice(index, stop);
        index = stop;
        continue;
      }
      const char = input[index];
      if (quote) {
        prelude += char;
        if (char === quote) quote = null;
        index++;
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        prelude += char;
        index++;
        continue;
      }
      if (char === '(' || char === '[') parenDepth++;
      else if (char === ')' || char === ']') parenDepth = Math.max(0, parenDepth - 1);
      if (parenDepth === 0 && (char === '{' || char === ';' || char === '}')) {
        terminator = char;
        break;
      }
      prelude += char;
      index++;
    }

    const trimmed = prelude.trim();
    if (terminator === '{') {
      index++;
      const nested = parseCssNodes(input, index, true);
      index = nested.index;
      nodes.push({ kind: 'rule', prelude: trimmed, children: nested.nodes });
      continue;
    }
    if (terminator === ';') {
      index++;
      if (trimmed !== '') nodes.push(cssStatement(trimmed));
      continue;
    }
    if (terminator === '}') {
      index++;
      if (trimmed !== '') nodes.push(cssStatement(trimmed));
      if (inBlock) return { nodes, index };
      continue;
    }
    if (trimmed !== '') nodes.push(cssStatement(trimmed));
    break;
  }
  return { nodes, index };
}

function collapseCssWhitespace(text: string): string {
  let output = '';
  let quote: string | null = null;
  let pendingSpace = false;
  for (const char of text) {
    if (quote) {
      output += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      if (pendingSpace && output !== '') output += ' ';
      pendingSpace = false;
      quote = char;
      output += char;
      continue;
    }
    if (/\s/.test(char)) {
      pendingSpace = true;
      continue;
    }
    if (pendingSpace && output !== '') output += ' ';
    pendingSpace = false;
    output += char;
  }
  return output.trim();
}

function sortCssDeclarations(nodes: CssNode[]): CssNode[] {
  if (!nodes.every((node) => node.kind === 'declaration' || node.kind === 'comment')) return nodes;
  const entries: { declaration: CssDeclaration; comments: string[] }[] = [];
  let pending: string[] = [];
  for (const node of nodes) {
    if (node.kind === 'comment') {
      pending.push(node.text);
      continue;
    }
    if (node.kind === 'declaration') {
      entries.push({ declaration: node, comments: pending });
      pending = [];
    }
  }
  entries.sort((left, right) =>
    left.declaration.property.toLowerCase().localeCompare(right.declaration.property.toLowerCase())
  );
  const sorted: CssNode[] = [];
  for (const entry of entries) {
    for (const comment of entry.comments) sorted.push({ kind: 'comment', text: comment });
    sorted.push(entry.declaration);
  }
  for (const comment of pending) sorted.push({ kind: 'comment', text: comment });
  return sorted;
}

function renderCssList(
  nodes: CssNode[],
  depth: number,
  sortProperties: boolean,
  indentUnit: string,
  lines: string[]
): void {
  const prepared = sortProperties ? sortCssDeclarations(nodes) : nodes;
  const indent = indentUnit.repeat(Math.max(0, depth));
  for (const node of prepared) {
    if (node.kind === 'comment') {
      for (const line of node.text.split('\n')) lines.push(`${indent}${line.trim()}`.trimEnd());
      continue;
    }
    if (node.kind === 'declaration') {
      lines.push(`${indent}${node.property.trim()}: ${collapseCssWhitespace(node.value)};`);
      continue;
    }
    const prelude = collapseCssWhitespace(node.prelude);
    if (node.children === null) {
      lines.push(`${indent}${prelude};`);
    } else if (node.children.length === 0) {
      lines.push(`${indent}${prelude} {}`);
    } else {
      lines.push(`${indent}${prelude} {`);
      renderCssList(node.children, depth + 1, sortProperties, indentUnit, lines);
      lines.push(`${indent}}`);
    }
    if (depth === 0) lines.push('');
  }
}

function stripCssComments(text: string): string {
  let output = '';
  let quote: string | null = null;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quote) {
      output += char;
      if (char === quote && text[index - 1] !== '\\') quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      output += char;
      continue;
    }
    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      index = end < 0 ? text.length : end + 1;
      continue;
    }
    output += char;
  }
  return output;
}

function minifyCssNodes(nodes: CssNode[], sortProperties: boolean): string {
  const prepared = sortProperties ? sortCssDeclarations(nodes) : nodes;
  let output = '';
  for (const node of prepared) {
    if (node.kind === 'comment') continue;
    if (node.kind === 'declaration') {
      const value = collapseCssWhitespace(stripCssComments(node.value));
      output += `${stripCssComments(node.property).trim()}:${value};`;
      continue;
    }
    const prelude = collapseCssWhitespace(stripCssComments(node.prelude));
    if (node.children === null) {
      output += `${prelude};`;
      continue;
    }
    output += `${prelude}{${minifyCssNodes(node.children, sortProperties)}}`;
  }
  return output;
}

export function formatCss(
  input: string,
  options: { indent: number; sortProperties: boolean; minify: boolean }
): string {
  const parsed = parseCssNodes(input, 0, false);
  if (options.minify) return minifyCssNodes(parsed.nodes, options.sortProperties);
  const indentUnit = ' '.repeat(Math.max(0, Math.floor(options.indent)));
  const lines: string[] = [];
  renderCssList(parsed.nodes, 0, options.sortProperties, indentUnit, lines);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const CSS_VENDOR_HINTS: Record<string, string[]> = {
  'user-select': ['-webkit-', '-moz-', '-ms-'],
  appearance: ['-webkit-', '-moz-'],
  'backdrop-filter': ['-webkit-'],
  filter: ['-webkit-'],
  mask: ['-webkit-'],
  'mask-image': ['-webkit-'],
  'mask-position': ['-webkit-'],
  'mask-size': ['-webkit-'],
  'mask-repeat': ['-webkit-'],
  'mask-clip': ['-webkit-'],
  'mask-origin': ['-webkit-'],
  'mask-composite': ['-webkit-'],
  'text-size-adjust': ['-webkit-', '-ms-'],
  'clip-path': ['-webkit-'],
  hyphens: ['-webkit-', '-ms-'],
  columns: ['-webkit-', '-moz-'],
  'column-count': ['-webkit-', '-moz-'],
  'column-gap': ['-webkit-', '-moz-'],
  'column-rule': ['-webkit-', '-moz-'],
  'column-width': ['-webkit-', '-moz-'],
  'column-span': ['-webkit-', '-moz-'],
  'box-decoration-break': ['-webkit-'],
  'text-decoration-skip-ink': ['-webkit-'],
  'font-feature-settings': ['-webkit-'],
  'tab-size': ['-moz-', '-o-'],
  'writing-mode': ['-webkit-', '-ms-'],
};

export function cssVendorHints(input: string): { property: string; suggestion: string }[] {
  const seen = new Set<string>();
  const hints: { property: string; suggestion: string }[] = [];
  const declarationRe = /(?:^|[;{\s])(-?[a-zA-Z][a-zA-Z0-9-]*)\s*:\s*([^;{}]*)/g;
  for (const match of input.matchAll(declarationRe)) {
    const base = match[1].toLowerCase().replace(/^-(?:webkit|moz|ms|o)-/, '');
    const prefixes = CSS_VENDOR_HINTS[base];
    if (!prefixes || seen.has(base)) continue;
    seen.add(base);
    hints.push({ property: base, suggestion: prefixes.map((prefix) => `${prefix}${base}`).join(', ') });
  }
  return hints;
}

/* ------------------------------------------------------------------ */
/* YAML                                                                */
/* ------------------------------------------------------------------ */

function yamlErrorMessage(error: unknown): string {
  if (isRecord(error)) {
    const reason =
      typeof error.reason === 'string'
        ? error.reason
        : typeof error.message === 'string'
          ? error.message
          : 'Invalid YAML.';
    const mark = isRecord(error.mark) ? error.mark : null;
    const line = mark && typeof mark.line === 'number' ? mark.line : null;
    const column = mark && typeof mark.column === 'number' ? mark.column : null;
    if (line !== null && column !== null) {
      return `${reason} (line ${line + 1}, column ${column + 1})`;
    }
    return reason;
  }
  return error instanceof Error ? error.message : 'Invalid YAML.';
}

export async function formatYaml(input: string, indent: 2 | 4): Promise<{ output: string; error?: string }> {
  if (input.trim() === '') return { output: '' };
  try {
    const yaml = await import('js-yaml');
    const value: unknown = yaml.load(input);
    const output = yaml.dump(value, { indent, lineWidth: -1, noRefs: true });
    return { output: output.replace(/\n$/, '') };
  } catch (error) {
    return { output: input, error: yamlErrorMessage(error) };
  }
}

export async function yamlToJson(input: string): Promise<{ output: string; error?: string }> {
  if (input.trim() === '') return { output: '' };
  try {
    const yaml = await import('js-yaml');
    const value: unknown = yaml.load(input);
    return { output: JSON.stringify(value, null, 2) ?? 'null' };
  } catch (error) {
    return { output: input, error: yamlErrorMessage(error) };
  }
}

export async function jsonToYaml(input: string): Promise<{ output: string; error?: string }> {
  if (input.trim() === '') return { output: '' };
  try {
    const value: unknown = JSON.parse(input);
    const yaml = await import('js-yaml');
    const output = yaml.dump(value, { indent: 2, lineWidth: -1, noRefs: true });
    return { output: output.replace(/\n$/, '') };
  } catch (error) {
    return { output: input, error: error instanceof Error ? error.message : 'Invalid JSON.' };
  }
}

/* ------------------------------------------------------------------ */
/* URLs and query strings                                              */
/* ------------------------------------------------------------------ */

interface EditableUrl {
  url: URL;
  mode: 'absolute' | 'protocol-relative' | 'relative';
  leadingSlash: boolean;
}

const RELATIVE_BASE = 'http://relative.invalid';

function openUrl(input: string): EditableUrl {
  const raw = input.trim();
  if (raw === '') throw new Error('Enter a URL.');
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
    try {
      return { url: new URL(raw), mode: 'absolute', leadingSlash: true };
    } catch {
      throw new Error(`"${input}" is not a valid URL.`);
    }
  }
  if (raw.startsWith('//')) {
    try {
      return { url: new URL(`http:${raw}`), mode: 'protocol-relative', leadingSlash: true };
    } catch {
      throw new Error(`"${input}" is not a valid URL.`);
    }
  }
  const leadingSlash = raw.startsWith('/');
  const path = leadingSlash || raw.startsWith('?') || raw.startsWith('#') ? raw : `/${raw}`;
  try {
    return { url: new URL(path, RELATIVE_BASE), mode: 'relative', leadingSlash };
  } catch {
    throw new Error(`"${input}" is not a valid relative URL.`);
  }
}

function closeUrl(editable: EditableUrl): string {
  const { url, mode, leadingSlash } = editable;
  if (mode === 'absolute') return url.toString();
  if (mode === 'protocol-relative') return `//${url.host}${url.pathname}${url.search}${url.hash}`;
  const path = leadingSlash ? url.pathname : url.pathname.replace(/^\//, '');
  return `${path}${url.search}${url.hash}`;
}

export function parseUrl(input: string): {
  protocol: string;
  username: string;
  password: string;
  host: string;
  hostname: string;
  port: string;
  pathname: string;
  search: string;
  hash: string;
  params: [string, string][];
} {
  const editable = openUrl(input);
  const { url, mode } = editable;
  const hasAuthority = mode !== 'relative';
  const params: [string, string][] = [];
  for (const [key, value] of url.searchParams) params.push([key, value]);
  return {
    protocol: mode === 'absolute' ? url.protocol : '',
    username: hasAuthority ? url.username : '',
    password: hasAuthority ? url.password : '',
    host: hasAuthority ? url.host : '',
    hostname: hasAuthority ? url.hostname : '',
    port: hasAuthority ? url.port : '',
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
    params,
  };
}

/**
 * Click-tracking parameters that `cleanUrl` strips: Facebook, Google, Microsoft,
 * Mailchimp, Yandex, TikTok, Twitter, LinkedIn, Reddit and generic `ref`/`si`.
 * `utm_*` parameters are matched by prefix rather than listed here.
 */
const TRACKING_PARAMETERS = new Set<string>([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'msclkid', 'mc_cid', 'mc_eid', 'ref', 'igshid', 'si',
  '_ga', '_gl', 'yclid', 'twclid', 'ttclid', 'li_fat_id', 'srsltid', 'wbraid', 'gbraid',
  'oly_anon_id', 'oly_enc_id', 'vero_id',
]);

/**
 * Normalises a URL while preserving whether it was written as absolute,
 * protocol-relative or relative. `uppercaseParams` uppercases query keys, and
 * duplicate key/value pairs are collapsed to the first occurrence.
 */
export function cleanUrl(
  input: string,
  options: { stripTracking: boolean; stripHash: boolean; stripWww: boolean; uppercaseParams: boolean }
): string {
  const editable = openUrl(input);
  const params: [string, string][] = [];
  const seen = new Set<string>();
  for (const [key, value] of editable.url.searchParams) {
    const lower = key.toLowerCase();
    if (options.stripTracking && (lower.startsWith('utm_') || TRACKING_PARAMETERS.has(lower))) continue;
    const duplicateKey = `${lower}\u0000${value}`;
    if (seen.has(duplicateKey)) continue;
    seen.add(duplicateKey);
    params.push([options.uppercaseParams ? key.toUpperCase() : key, value]);
  }

  const search = new URLSearchParams();
  for (const [key, value] of params) search.append(key, value);
  editable.url.search = search.toString();
  if (options.stripHash) editable.url.hash = '';
  if (options.stripWww && editable.url.hostname.toLowerCase().startsWith('www.')) {
    editable.url.hostname = editable.url.hostname.slice(4);
  }
  return closeUrl(editable);
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

export function parseQueryString(input: string): { key: string; value: string; decoded: string }[] {
  const source = input.trim().replace(/^[?&]+/, '');
  if (source === '') return [];
  return source.split('&').filter((pair) => pair !== '').map((pair) => {
    const equals = pair.indexOf('=');
    const key = equals < 0 ? pair : pair.slice(0, equals);
    const value = equals < 0 ? '' : pair.slice(equals + 1);
    return { key, value, decoded: safeDecode(value) };
  });
}

export function buildQueryString(pairs: { key: string; value: string }[]): string {
  const params = new URLSearchParams();
  for (const pair of pairs) {
    if (pair.key === '') continue;
    params.append(pair.key, pair.value);
  }
  return params.toString();
}

export function buildUtmUrl(
  base: string,
  params: { source: string; medium: string; campaign: string; term?: string; content?: string }
): string {
  const editable = openUrl(base);
  const search = new URLSearchParams();
  for (const [key, value] of editable.url.searchParams) {
    if (!key.toLowerCase().startsWith('utm_')) search.append(key, value);
  }
  search.set('utm_source', params.source);
  search.set('utm_medium', params.medium);
  search.set('utm_campaign', params.campaign);
  if (params.term !== undefined && params.term.trim() !== '') search.set('utm_term', params.term);
  if (params.content !== undefined && params.content.trim() !== '') search.set('utm_content', params.content);
  editable.url.search = search.toString();
  return closeUrl(editable);
}

export function cleanUtm(url: string): string {
  const editable = openUrl(url);
  const search = new URLSearchParams();
  for (const [key, value] of editable.url.searchParams) {
    if (!key.toLowerCase().startsWith('utm_')) search.append(key, value);
  }
  editable.url.search = search.toString();
  return closeUrl(editable);
}

const WINDOWS_VERSIONS: Record<string, string> = {
  '10.0': '10/11',
  '6.4': '10',
  '6.3': '8.1',
  '6.2': '8',
  '6.1': '7',
  '6.0': 'Vista',
  '5.2': 'Server 2003',
  '5.1': 'XP',
  '5.0': '2000',
};

export function parseUserAgent(ua: string): {
  browser: string;
  version: string;
  engine: string;
  os: string;
  osVersion: string;
  device: string;
  isMobile: boolean;
  isBot: boolean;
} {
  const source = ua.trim();
  const lower = source.toLowerCase();

  const botPatterns: [RegExp, string][] = [
    [/googlebot\/([\d.]+)/i, 'Googlebot'],
    [/bingbot\/([\d.]+)/i, 'Bingbot'],
    [/duckduckbot\/([\d.]+)/i, 'DuckDuckBot'],
    [/baiduspider\/([\d.]+)/i, 'Baiduspider'],
    [/yandexbot\/([\d.]+)/i, 'YandexBot'],
    [/facebookexternalhit\/([\d.]+)/i, 'Facebook'],
    [/twitterbot\/([\d.]+)/i, 'Twitterbot'],
    [/slackbot/i, 'Slackbot'],
    [/headlesschrome\/([\d.]+)/i, 'Headless Chrome'],
    [/curl\/([\d.]+)/i, 'curl'],
    [/wget\/([\d.]+)/i, 'Wget'],
  ];
  const bot = botPatterns.find(([pattern]) => pattern.test(source));
  const isBot = bot !== undefined || /bot\b|crawler|spider|slurp|preview|monitor|headless/i.test(lower);

  const browserTests: { name: string; pattern: RegExp; engine: string }[] = [
    { name: 'Edge', pattern: /Edg(?:e|A|iOS)?\/([\d.]+)/, engine: 'Blink' },
    { name: 'Edge', pattern: /Edge\/([\d.]+)/, engine: 'EdgeHTML' },
    { name: 'Opera', pattern: /OPR\/([\d.]+)/, engine: 'Blink' },
    { name: 'Samsung Internet', pattern: /SamsungBrowser\/([\d.]+)/, engine: 'Blink' },
    { name: 'Opera', pattern: /Opera[ /]([\d.]+)/, engine: 'Presto' },
    { name: 'Chrome', pattern: /(?:Chrome|CriOS|Chromium)\/([\d.]+)/, engine: 'Blink' },
    { name: 'Firefox', pattern: /(?:Firefox|FxiOS)\/([\d.]+)/, engine: 'Gecko' },
    { name: 'Safari', pattern: /Version\/([\d.]+)[^)]*Safari/, engine: 'WebKit' },
    { name: 'Internet Explorer', pattern: /(?:MSIE |Trident\/.*rv:)([\d.]+)/, engine: 'Trident' },
  ];

  let browser = 'Unknown';
  let version = '';
  let engine = 'Unknown';
  for (const test of browserTests) {
    const match = test.pattern.exec(source);
    if (match) {
      browser = test.name;
      version = match[1];
      engine = test.engine;
      break;
    }
  }
  if (/(?:CriOS|FxiOS|EdgiOS)/.test(source)) engine = 'WebKit';
  if (bot) {
    const match = bot[0].exec(source);
    browser = bot[1];
    version = match?.[1] ?? '';
    if (engine === 'Unknown') engine = /applewebkit/i.test(lower) ? 'WebKit' : 'Unknown';
  }

  let os = 'Unknown';
  let osVersion = '';
  const windows = /Windows NT ([\d.]+)/.exec(source);
  const windowsPhone = /Windows Phone(?: OS)? ([\d.]+)/.exec(source);
  const android = /Android ([\d.]+)/.exec(source);
  const ios = /(?:iPhone|iPad|iPod).*?OS ([\d_]+)/.exec(source);
  const mac = /Mac OS X ([\d_.]+)/.exec(source);

  if (windowsPhone) {
    os = 'Windows Phone';
    osVersion = windowsPhone[1];
  } else if (windows) {
    os = 'Windows';
    osVersion = WINDOWS_VERSIONS[windows[1]] ?? windows[1];
  } else if (android) {
    os = 'Android';
    osVersion = android[1];
  } else if (ios) {
    os = 'iOS';
    osVersion = ios[1].replace(/_/g, '.');
  } else if (mac) {
    os = 'macOS';
    osVersion = mac[1].replace(/_/g, '.');
  } else if (/CrOS/.test(source)) {
    os = 'Chrome OS';
  } else if (/Linux/.test(source)) {
    os = 'Linux';
  }

  let device = 'Desktop';
  if (/iPad/.test(source)) device = 'iPad';
  else if (/iPhone/.test(source)) device = 'iPhone';
  else if (/iPod/.test(source)) device = 'iPod';
  else if (/Android/.test(source)) device = /Mobile/.test(source) ? 'Android phone' : 'Android tablet';
  else if (/Windows Phone/.test(source)) device = 'Windows phone';
  else if (/Macintosh|Mac OS X/.test(source)) device = 'Mac';
  else if (/Windows/.test(source)) device = 'PC';
  else if (/CrOS/.test(source)) device = 'Chromebook';
  else if (/Linux/.test(source)) device = 'Linux desktop';
  if (isBot) device = 'Bot';

  const isMobile =
    /iPhone|iPod|Windows Phone|BlackBerry|Opera Mini/i.test(source) ||
    /Android.*Mobile/i.test(source) ||
    /Mobi/i.test(source);

  return { browser, version, engine, os, osVersion, device, isMobile, isBot };
}

/* ------------------------------------------------------------------ */
/* IP addressing                                                       */
/* ------------------------------------------------------------------ */

function parseIpv4(value: string): number {
  const parts = value.trim().split('.');
  if (parts.length !== 4) throw new Error(`"${value}" is not a valid IPv4 address.`);
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) throw new Error(`"${value}" is not a valid IPv4 address.`);
    const octet = Number(part);
    if (octet > 255) throw new Error(`"${value}" has an octet outside 0-255.`);
    result = result * 256 + octet;
  }
  return result;
}

function formatIpv4(value: number): string {
  return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join('.');
}

function prefixToMask(prefix: number): number {
  if (prefix <= 0) return 0;
  if (prefix >= 32) return 0xffffffff;
  return (0xffffffff << (32 - prefix)) >>> 0;
}

function ipv4Class(ip: number): string {
  const first = (ip >>> 24) & 255;
  if (first < 128) return 'A';
  if (first < 192) return 'B';
  if (first < 224) return 'C';
  if (first < 240) return 'D (multicast)';
  return 'E (reserved)';
}

function isPrivateIpv4(ip: number): boolean {
  const first = (ip >>> 24) & 255;
  const second = (ip >>> 16) & 255;
  if (first === 10) return true;
  if (first === 172 && second >= 16 && second <= 31) return true;
  return first === 192 && second === 168;
}

export function parseCidr(cidr: string): {
  network: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  netmask: string;
  wildcard: string;
  prefix: number;
  totalHosts: number;
  usableHosts: number;
  ipClass: string;
  isPrivate: boolean;
} {
  const match = /^([0-9.]+)\/([0-9]{1,2})$/.exec(cidr.trim());
  if (!match) throw new Error('Use CIDR notation such as 192.168.1.0/24.');
  const prefix = Number(match[2]);
  if (prefix > 32) throw new Error('The prefix length must be between 0 and 32.');

  const ip = parseIpv4(match[1]);
  const mask = prefixToMask(prefix);
  const network = (ip & mask) >>> 0;
  const wildcard = (~mask) >>> 0;
  const broadcast = (network | wildcard) >>> 0;
  const totalHosts = 2 ** (32 - prefix);
  const usableHosts = prefix >= 31 ? totalHosts : Math.max(0, totalHosts - 2);
  const firstHost = prefix >= 31 ? network : network + 1;
  const lastHost = prefix >= 31 ? broadcast : broadcast - 1;

  return {
    network: formatIpv4(network),
    broadcast: formatIpv4(broadcast),
    firstHost: formatIpv4(firstHost),
    lastHost: formatIpv4(lastHost),
    netmask: formatIpv4(mask),
    wildcard: formatIpv4(wildcard),
    prefix,
    totalHosts,
    usableHosts,
    ipClass: ipv4Class(ip),
    isPrivate: isPrivateIpv4(ip),
  };
}

export function splitCidr(cidr: string, newPrefix: number): string[] {
  const parsed = parseCidr(cidr);
  if (!Number.isInteger(newPrefix) || newPrefix < parsed.prefix || newPrefix > 32) {
    throw new Error(`The new prefix must be between ${parsed.prefix} and 32.`);
  }
  const network = parseIpv4(parsed.network);
  const count = 2 ** (newPrefix - parsed.prefix);
  if (count > 65536) throw new Error(`That would produce ${count} subnets; narrow the prefix instead.`);
  const size = 2 ** (32 - newPrefix);
  const subnets: string[] = [];
  for (let index = 0; index < count; index++) {
    subnets.push(`${formatIpv4(network + index * size)}/${newPrefix}`);
  }
  return subnets;
}

function trailingZeroBits(value: number): number {
  if (value === 0) return 32;
  let remaining = value;
  let count = 0;
  while (remaining % 2 === 0) {
    remaining /= 2;
    count++;
  }
  return count;
}

function floorLog2(value: number): number {
  let remaining = value;
  let power = 0;
  while (remaining >= 2) {
    remaining = Math.floor(remaining / 2);
    power++;
  }
  return power;
}

export function ipRangeToCidrs(startIp: string, endIp: string): string[] {
  const start = parseIpv4(startIp);
  const end = parseIpv4(endIp);
  if (start > end) throw new Error('The start address must not be greater than the end address.');
  const cidrs: string[] = [];
  let current = start;
  while (current <= end) {
    const remaining = end - current + 1;
    const size = Math.min(trailingZeroBits(current), floorLog2(remaining), 32);
    cidrs.push(`${formatIpv4(current)}/${32 - size}`);
    current += 2 ** size;
  }
  return cidrs;
}

function parseIpv6Groups(input: string): number[] {
  let value = input.trim();
  const slash = value.indexOf('/');
  if (slash >= 0) value = value.slice(0, slash);
  value = value.replace(/^\[/, '').replace(/\]$/, '').replace(/%.*$/, '');
  if (!value.includes(':')) throw new Error(`"${input}" is not a valid IPv6 address.`);

  let head = value;
  let embedded: number[] | null = null;
  const lastColon = head.lastIndexOf(':');
  const tail = head.slice(lastColon + 1);
  if (tail.includes('.')) {
    const ipv4 = parseIpv4(tail);
    embedded = [(ipv4 >>> 16) & 0xffff, ipv4 & 0xffff];
    head = head.slice(0, lastColon + 1);
  }

  const doubleIndex = head.indexOf('::');
  if (doubleIndex >= 0 && doubleIndex !== head.lastIndexOf('::')) {
    throw new Error('An IPv6 address can only contain one "::".');
  }

  const toGroups = (part: string): number[] => {
    if (part === '') return [];
    return part.split(':').map((piece) => {
      if (!/^[0-9a-fA-F]{1,4}$/.test(piece)) throw new Error(`"${piece}" is not a valid IPv6 group.`);
      return parseInt(piece, 16);
    });
  };

  let groups: number[];
  if (doubleIndex >= 0) {
    const left = toGroups(head.slice(0, doubleIndex));
    const right = toGroups(head.slice(doubleIndex + 2).replace(/:$/, ''));
    const explicit = left.length + right.length + (embedded?.length ?? 0);
    if (explicit > 7) throw new Error('An IPv6 address cannot have more than 8 groups.');
    const zeros = 8 - explicit;
    groups = [...left, ...Array.from({ length: zeros }, () => 0), ...right, ...(embedded ?? [])];
  } else {
    const withoutTrailing = head.endsWith(':') ? head.slice(0, -1) : head;
    groups = [...toGroups(withoutTrailing), ...(embedded ?? [])];
  }
  if (groups.length !== 8) throw new Error(`"${input}" does not expand to 8 groups.`);
  return groups;
}

export function expandIpv6(input: string): string {
  return parseIpv6Groups(input)
    .map((group) => group.toString(16).padStart(4, '0'))
    .join(':');
}

export function compressIpv6(input: string): string {
  const groups = parseIpv6Groups(input);
  const isMapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  if (isMapped) {
    return `::ffff:${(groups[6] >>> 8) & 255}.${groups[6] & 255}.${(groups[7] >>> 8) & 255}.${groups[7] & 255}`;
  }
  let bestStart = -1;
  let bestLength = 1;
  let runStart = -1;
  let runLength = 0;
  for (let index = 0; index <= groups.length; index++) {
    if (index < groups.length && groups[index] === 0) {
      if (runStart < 0) runStart = index;
      runLength++;
    } else {
      if (runLength > bestLength) {
        bestStart = runStart;
        bestLength = runLength;
      }
      runStart = -1;
      runLength = 0;
    }
  }
  const text = groups.map((group) => group.toString(16));
  if (bestStart >= 0 && bestLength >= 2) {
    const left = text.slice(0, bestStart).join(':');
    const right = text.slice(bestStart + bestLength).join(':');
    if (left === '' && right === '') return '::';
    if (left === '') return `::${right}`;
    if (right === '') return `${left}::`;
    return `${left}::${right}`;
  }
  return text.join(':');
}

export function parseIpv6(input: string): {
  expanded: string;
  compressed: string;
  prefix: number;
  network: string;
  interfaceId: string;
  isMapped: boolean;
  ipv4Mapped?: string;
} {
  const value = input.trim();
  const slash = value.indexOf('/');
  const address = slash >= 0 ? value.slice(0, slash) : value;
  const prefix = slash >= 0 ? Number(value.slice(slash + 1)) : 64;
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) {
    throw new Error('The IPv6 prefix must be between 0 and 128.');
  }

  const groups = parseIpv6Groups(address);
  const expanded = groups.map((group) => group.toString(16).padStart(4, '0')).join(':');
  const compressed = compressIpv6(address);
  const hex = groups.map((group) => group.toString(16).padStart(4, '0')).join('');
  const mask = prefix === 0 ? 0n : ((1n << BigInt(prefix)) - 1n) << BigInt(128 - prefix);
  const networkHex = (BigInt(`0x${hex}`) & mask).toString(16).padStart(32, '0');
  const networkAddress = networkHex.match(/.{4}/g)?.join(':') ?? '0:0:0:0:0:0:0:0';
  const isMapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  const ipv4Mapped = isMapped
    ? `${(groups[6] >>> 8) & 255}.${groups[6] & 255}.${(groups[7] >>> 8) & 255}.${groups[7] & 255}`
    : undefined;

  const result = {
    expanded,
    compressed,
    prefix,
    network: `${compressIpv6(networkAddress)}/${prefix}`,
    interfaceId: groups.slice(4).map((group) => group.toString(16)).join(':'),
    isMapped,
  };
  return ipv4Mapped === undefined ? result : { ...result, ipv4Mapped };
}

/** Converts IPv4 (or IPv4-mapped IPv6) to decimal, hex and binary; full IPv6 uses parseIpv6. */
export function convertIp(input: string): {
  decimal: number;
  hex: string;
  binary: string;
  ipv4Mapped?: string;
} {
  const value = input.trim();
  let address = value;
  if (value.includes(':')) {
    const parsed = parseIpv6(value);
    const mapped = parsed.ipv4Mapped;
    if (mapped === undefined) {
      throw new Error('A full IPv6 address does not fit a JavaScript number; use expandIpv6 or parseIpv6 instead.');
    }
    address = mapped;
  }
  const ipv4 = parseIpv4(address);
  return {
    decimal: ipv4,
    hex: ipv4.toString(16).toUpperCase().padStart(8, '0'),
    binary: ipv4.toString(2).padStart(32, '0'),
    ipv4Mapped: `::ffff:${formatIpv4(ipv4)}`,
  };
}

export function chmodToOctal(symbolic: string): string {
  const cleaned = symbolic.trim();
  const mode = cleaned.length === 10 ? cleaned.slice(1) : cleaned;
  if (!/^[rwxstST-]{9}$/.test(mode)) {
    throw new Error('Use a symbolic mode such as rwxr-xr-x, or rwsr-xr-x with setuid.');
  }
  const permissions: number[] = [];
  for (let who = 0; who < 3; who++) {
    const read = mode[who * 3] === 'r' ? 4 : 0;
    const write = mode[who * 3 + 1] === 'w' ? 2 : 0;
    const exec = mode[who * 3 + 2];
    const execute = exec === 'x' || exec === 's' || exec === 't' ? 1 : 0;
    permissions.push(read + write + execute);
  }
  let special = 0;
  if (mode[2] === 's' || mode[2] === 'S') special += 4;
  if (mode[5] === 's' || mode[5] === 'S') special += 2;
  if (mode[8] === 't' || mode[8] === 'T') special += 1;
  const digits = permissions.join('');
  return special > 0 ? `${special}${digits}` : digits;
}

export function octalToChmod(octal: string): string {
  const match = /^0?([0-7]{3,4})$/.exec(octal.trim());
  if (!match) throw new Error('Use an octal mode such as 755 or 4755.');
  const digits = match[1];
  const special = digits.length === 4 ? Number(digits[0]) : 0;
  const permissions = digits.slice(-3).split('').map(Number);
  const characters: string[] = [];
  for (let who = 0; who < 3; who++) {
    const value = permissions[who];
    characters.push(value & 4 ? 'r' : '-');
    characters.push(value & 2 ? 'w' : '-');
    const execute = value & 1;
    if (who === 0 && special & 4) characters.push(execute ? 's' : 'S');
    else if (who === 1 && special & 2) characters.push(execute ? 's' : 'S');
    else if (who === 2 && special & 1) characters.push(execute ? 't' : 'T');
    else characters.push(execute ? 'x' : '-');
  }
  return characters.join('');
}

/* ------------------------------------------------------------------ */
/* Cron                                                                */
/* ------------------------------------------------------------------ */

interface CronField {
  values: number[];
  wildcard: boolean;
}

const CRON_MONTH_NAMES: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

const CRON_DAY_NAMES: Record<string, number> = {
  SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6,
};

const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad2 = (value: number): string => String(value).padStart(2, '0');

function resolveCronToken(
  token: string,
  names: Readonly<Record<string, number | undefined>>,
  min: number,
  max: number,
  label: string
): number {
  const upper = token.trim().toUpperCase();
  if (upper === '') throw new Error(`Empty value in the ${label} field.`);
  if (/^\d+$/.test(upper)) {
    const value = Number(upper);
    if (value < min || value > max) throw new Error(`The ${label} field only accepts ${min}-${max}.`);
    return value;
  }
  const named = names[upper];
  if (named !== undefined) return named;
  throw new Error(`"${token}" is not a valid ${label} value.`);
}

function parseCronField(
  source: string,
  min: number,
  max: number,
  names: Readonly<Record<string, number | undefined>>,
  label: string
): CronField {
  const values = new Set<number>();
  const pieces = source.split(',');
  if (pieces.some((piece) => piece === '')) throw new Error(`Empty list item in the ${label} field.`);

  for (const piece of pieces) {
    const slash = piece.split('/');
    if (slash.length > 2) throw new Error(`Too many "/" separators in "${piece}".`);
    const rangePart = slash[0];
    const stepPart: string | undefined = slash[1];

    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart)) throw new Error(`"${stepPart}" is not a valid step.`);
      step = Number(stepPart);
      if (step < 1) throw new Error(`The step in "${piece}" must be at least 1.`);
    }

    let start: number;
    let end: number;
    if (rangePart === '*' || rangePart === '?') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const bounds = rangePart.split('-');
      if (bounds.length !== 2) throw new Error(`"${rangePart}" is not a valid range.`);
      start = resolveCronToken(bounds[0], names, min, max, label);
      end = resolveCronToken(bounds[1], names, min, max, label);
      if (start > end) throw new Error(`The range "${rangePart}" runs backwards.`);
    } else {
      start = resolveCronToken(rangePart, names, min, max, label);
      end = stepPart === undefined ? start : max;
    }

    for (let value = start; value <= end; value += step) {
      values.add(label === 'day-of-week' && value === 7 ? 0 : value);
    }
  }

  if (values.size === 0) throw new Error(`The ${label} field has no values.`);
  return {
    values: [...values].sort((left, right) => left - right),
    wildcard: source.trim() === '*' || source.trim() === '?',
  };
}

function parseCronExpression(expression: string): {
  minute: CronField;
  hour: CronField;
  dayOfMonth: CronField;
  month: CronField;
  dayOfWeek: CronField;
} {
  const fields = expression.trim().split(/\s+/).filter(Boolean);
  if (fields.length === 0) {
    throw new Error('Enter a five-field cron expression, such as 0 9 * * MON-FRI.');
  }
  if (fields.length !== 5) {
    throw new Error(`A cron expression has 5 fields; this one has ${fields.length}.`);
  }
  return {
    minute: parseCronField(fields[0], 0, 59, {}, 'minute'),
    hour: parseCronField(fields[1], 0, 23, {}, 'hour'),
    dayOfMonth: parseCronField(fields[2], 1, 31, {}, 'day-of-month'),
    month: parseCronField(fields[3], 1, 12, CRON_MONTH_NAMES, 'month'),
    dayOfWeek: parseCronField(fields[4], 0, 7, CRON_DAY_NAMES, 'day-of-week'),
  };
}

function commonCronStep(values: number[]): number | null {
  if (values.length < 2) return null;
  const step = values[1] - values[0];
  if (step <= 0) return null;
  for (let index = 2; index < values.length; index++) {
    if (values[index] - values[index - 1] !== step) return null;
  }
  return step;
}

function describeCronTime(minute: CronField, hour: CronField): string {
  const minutes = minute.values;
  const hours = hour.values;

  if (minute.wildcard && hour.wildcard) return 'Every minute';
  if (minute.wildcard) {
    if (hours.length === 1) return `Every minute during hour ${pad2(hours[0])}`;
    return `Every minute during hours ${hours.map(pad2).join(', ')}`;
  }

  const step = commonCronStep(minutes);
  if (step !== null && step > 1) {
    if (hour.wildcard) {
      return minutes[0] === 0
        ? `Every ${step} minutes`
        : `Every ${step} minutes starting at minute ${pad2(minutes[0])}`;
    }
    const scope = hours.length === 1 ? `hour ${pad2(hours[0])}` : `hours ${hours.map(pad2).join(', ')}`;
    const start = minutes[0] === 0 ? '' : `, starting at minute ${pad2(minutes[0])}`;
    return `Every ${step} minutes during ${scope}${start}`;
  }

  if (minutes.length === 1) {
    if (hours.length === 1) return `At ${pad2(hours[0])}:${pad2(minutes[0])}`;
    if (hours.length <= 4) return `At ${hours.map((value) => `${pad2(value)}:${pad2(minutes[0])}`).join(', ')}`;
    return `At minute ${pad2(minutes[0])} past hours ${hours.map(pad2).join(', ')}`;
  }

  if (hour.wildcard) return `At minutes ${minutes.map(pad2).join(', ')} of every hour`;
  if (hours.length === 1) return `At minutes ${minutes.map(pad2).join(', ')} past hour ${pad2(hours[0])}`;
  return `At minutes ${minutes.map(pad2).join(', ')} past hours ${hours.map(pad2).join(', ')}`;
}

function describeCron(schedule: ReturnType<typeof parseCronExpression>): string {
  const parts = [describeCronTime(schedule.minute, schedule.hour)];
  if (!schedule.dayOfMonth.wildcard) {
    parts.push(`on day-of-month ${schedule.dayOfMonth.values.join(', ')}`);
  }
  if (!schedule.month.wildcard) {
    parts.push(`in ${schedule.month.values.map((value) => MONTH_LABELS[value - 1] ?? value).join(', ')}`);
  }
  if (!schedule.dayOfWeek.wildcard) {
    parts.push(`on ${schedule.dayOfWeek.values.map((value) => DAY_LABELS[value] ?? value).join(', ')}`);
  }
  return parts.join(', ');
}

function cronDayMatches(schedule: ReturnType<typeof parseCronExpression>, date: Date): boolean {
  if (!schedule.month.values.includes(date.getMonth() + 1)) return false;
  const dayOfMonthMatches = schedule.dayOfMonth.values.includes(date.getDate());
  const dayOfWeekMatches = schedule.dayOfWeek.values.includes(date.getDay());
  if (schedule.dayOfMonth.wildcard && schedule.dayOfWeek.wildcard) return true;
  if (schedule.dayOfMonth.wildcard) return dayOfWeekMatches;
  if (schedule.dayOfWeek.wildcard) return dayOfMonthMatches;
  // Vixie cron treats day-of-month and day-of-week as an OR when both are set.
  return dayOfMonthMatches || dayOfWeekMatches;
}

function nextCronRuns(schedule: ReturnType<typeof parseCronExpression>, from: Date, count: number): string[] {
  const results: string[] = [];
  const base = new Date(from.getTime());
  base.setSeconds(0, 0);
  base.setMinutes(base.getMinutes() + 1);
  const startDay = new Date(base.getFullYear(), base.getMonth(), base.getDate());

  for (let offset = 0; offset < 3660 && results.length < count; offset++) {
    const day = new Date(startDay.getFullYear(), startDay.getMonth(), startDay.getDate() + offset);
    if (!cronDayMatches(schedule, day)) continue;
    for (const hour of schedule.hour.values) {
      for (const minute of schedule.minute.values) {
        const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
        if (candidate.getTime() <= from.getTime()) continue;
        results.push(candidate.toISOString());
        if (results.length >= count) return results;
      }
    }
  }
  return results;
}

export function explainCron(
  expression: string,
  from: Date = new Date()
): { valid: boolean; error?: string; description: string; next: string[] } {
  try {
    const schedule = parseCronExpression(expression);
    return { valid: true, description: describeCron(schedule), next: nextCronRuns(schedule, from, 5) };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : 'Invalid cron expression.',
      description: '',
      next: [],
    };
  }
}

/* ------------------------------------------------------------------ */
/* Semantic versions                                                   */
/* ------------------------------------------------------------------ */

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
  build: string[];
}

const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function parseSemver(input: string): {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
  build: string[];
  valid: boolean;
} | null {
  const match = SEMVER_RE.exec(input.trim());
  if (!match) return null;
  const prereleaseToken: string | undefined = match[4];
  const buildToken: string | undefined = match[5];
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: prereleaseToken === undefined ? [] : prereleaseToken.split('.'),
    build: buildToken === undefined ? [] : buildToken.split('.'),
    valid: true,
  };
}

function comparePrerelease(left: string[], right: string[]): number {
  if (left.length === 0 && right.length === 0) return 0;
  if (left.length === 0) return 1;
  if (right.length === 0) return -1;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index++) {
    if (index >= left.length) return -1;
    if (index >= right.length) return 1;
    const a = left[index];
    const b = right[index];
    const aNumeric = /^\d+$/.test(a);
    const bNumeric = /^\d+$/.test(b);
    if (aNumeric && bNumeric) {
      const difference = Number(a) - Number(b);
      if (difference !== 0) return difference < 0 ? -1 : 1;
    } else if (aNumeric !== bNumeric) {
      return aNumeric ? -1 : 1;
    } else if (a !== b) {
      return a < b ? -1 : 1;
    }
  }
  return 0;
}

function compareSemverValues(left: ParsedSemver, right: ParsedSemver): number {
  if (left.major !== right.major) return left.major - right.major;
  if (left.minor !== right.minor) return left.minor - right.minor;
  if (left.patch !== right.patch) return left.patch - right.patch;
  return comparePrerelease(left.prerelease, right.prerelease);
}

export function compareSemver(a: string, b: string): number {
  const left = parseSemver(a);
  const right = parseSemver(b);
  if (!left || !right) throw new Error('Both values must be valid semantic versions.');
  return compareSemverValues(left, right);
}

interface RangeVersion {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
  precision: 0 | 1 | 2 | 3;
}

const RANGE_VERSION_RE =
  /^v?(\*|[xX]|\d+)(?:\.(\*|[xX]|\d+))?(?:\.(\*|[xX]|\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;

const isWildcardToken = (token: string): boolean => token === '*' || token === 'x' || token === 'X';

function parseRangeVersion(raw: string): RangeVersion {
  const match = RANGE_VERSION_RE.exec(raw.trim());
  if (!match) throw new Error(`"${raw}" is not a valid semantic version or range.`);
  const majorToken = match[1];
  const minorToken: string | undefined = match[2];
  const patchToken: string | undefined = match[3];

  let precision: 0 | 1 | 2 | 3 = 0;
  let major = 0;
  let minor = 0;
  let patch = 0;

  if (!isWildcardToken(majorToken)) {
    major = Number(majorToken);
    precision = 1;
    if (minorToken !== undefined && !isWildcardToken(minorToken)) {
      minor = Number(minorToken);
      precision = 2;
      if (patchToken !== undefined && !isWildcardToken(patchToken)) {
        patch = Number(patchToken);
        precision = 3;
      }
    }
  }

  const prereleaseToken: string | undefined = match[4];
  return {
    major,
    minor,
    patch,
    prerelease: prereleaseToken === undefined ? [] : prereleaseToken.split('.').filter((part) => part !== ''),
    precision,
  };
}

type SemverOperator = '>' | '>=' | '<' | '<=' | '=';

interface SemverComparator {
  operator: SemverOperator;
  version: ParsedSemver;
}

const makeSemver = (major: number, minor: number, patch: number, prerelease: string[] = []): ParsedSemver => ({
  major,
  minor,
  patch,
  prerelease,
  build: [],
});

function expandComparator(operator: string, raw: string): SemverComparator[] {
  const version = parseRangeVersion(raw);
  const { major, minor, patch, precision, prerelease } = version;
  if (precision === 0) return [];

  const lower = makeSemver(major, minor, patch, prerelease);
  const nextMinor = makeSemver(major, minor + 1, 0);
  const nextMajor = makeSemver(major + 1, 0, 0);

  if (operator === '^') {
    let upper: ParsedSemver;
    if (major > 0) upper = nextMajor;
    else if (precision === 1) upper = makeSemver(1, 0, 0);
    else if (precision === 2) upper = nextMinor;
    else if (minor > 0) upper = nextMinor;
    else upper = makeSemver(0, 0, patch + 1);
    return [{ operator: '>=', version: lower }, { operator: '<', version: upper }];
  }

  if (operator === '~') {
    const upper = precision >= 2 ? nextMinor : nextMajor;
    return [{ operator: '>=', version: lower }, { operator: '<', version: upper }];
  }

  if (operator === '=' || operator === '') {
    if (precision === 3) return [{ operator: '=', version: lower }];
    if (precision === 2) return [{ operator: '>=', version: lower }, { operator: '<', version: nextMinor }];
    return [{ operator: '>=', version: lower }, { operator: '<', version: nextMajor }];
  }

  if (operator === '>=') return [{ operator: '>=', version: lower }];
  if (operator === '>') {
    if (precision === 3) return [{ operator: '>', version: lower }];
    if (precision === 2) return [{ operator: '>=', version: nextMinor }];
    return [{ operator: '>=', version: nextMajor }];
  }
  if (operator === '<=') {
    if (precision === 3) return [{ operator: '<=', version: lower }];
    if (precision === 2) return [{ operator: '<', version: nextMinor }];
    return [{ operator: '<', version: nextMajor }];
  }
  if (operator === '<') return [{ operator: '<', version: lower }];
  throw new Error(`"${operator}" is not a supported version operator.`);
}

function testComparator(comparator: SemverComparator, version: ParsedSemver): boolean {
  const comparison = compareSemverValues(version, comparator.version);
  switch (comparator.operator) {
    case '=':
      return comparison === 0;
    case '>':
      return comparison > 0;
    case '>=':
      return comparison >= 0;
    case '<':
      return comparison < 0;
    case '<=':
      return comparison <= 0;
    default:
      return false;
  }
}

function rangeGroupMatches(version: ParsedSemver, group: string): boolean {
  const tokens = group
    .replace(/,/g, ' ')
    .replace(/([<>]=?|=|\^|~)\s+/g, '$1')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return false;

  const comparators: SemverComparator[] = [];
  const prereleaseBases: string[] = [];
  for (const token of tokens) {
    const match = /^(\^|~|>=|<=|>|<|=)?(.+)$/.exec(token);
    if (!match) throw new Error(`Could not read the range component "${token}".`);
    const operator = match[1] ?? '';
    const rawVersion = match[2];
    const expanded = expandComparator(operator, rawVersion);
    for (const comparator of expanded) {
      comparators.push(comparator);
      if (comparator.version.prerelease.length > 0) {
        prereleaseBases.push(`${comparator.version.major}.${comparator.version.minor}.${comparator.version.patch}`);
      }
    }
  }

  if (!comparators.every((comparator) => testComparator(comparator, version))) return false;
  if (version.prerelease.length > 0) {
    const base = `${version.major}.${version.minor}.${version.patch}`;
    return prereleaseBases.includes(base);
  }
  return true;
}

export function satisfiesSemver(version: string, range: string): boolean {
  const parsedVersion = parseSemver(version);
  if (!parsedVersion) return false;
  const groups = range.split('||').map((group) => group.trim()).filter((group) => group !== '');
  if (groups.length === 0) throw new Error('Enter a semantic-version range.');
  return groups.some((group) => rangeGroupMatches(parsedVersion, group));
}

export function nextSemver(version: string, bump: 'major' | 'minor' | 'patch' | 'prerelease'): string {
  const parsed = parseSemver(version);
  if (!parsed) throw new Error(`"${version}" is not a valid semantic version.`);
  switch (bump) {
    case 'major':
      return `${parsed.major + 1}.0.0`;
    case 'minor':
      return `${parsed.major}.${parsed.minor + 1}.0`;
    case 'patch':
      return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
    case 'prerelease': {
      if (parsed.prerelease.length === 0) {
        return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}-0`;
      }
      const identifiers = [...parsed.prerelease];
      const last = identifiers[identifiers.length - 1];
      if (/^\d+$/.test(last)) identifiers[identifiers.length - 1] = String(Number(last) + 1);
      else identifiers.push('0');
      return `${parsed.major}.${parsed.minor}.${parsed.patch}-${identifiers.join('.')}`;
    }
    default:
      throw new Error(`Unknown bump "${bump}".`);
  }
}

/* ------------------------------------------------------------------ */
/* Unix timestamps                                                     */
/* ------------------------------------------------------------------ */

function formatRelativeTime(target: number, now: number): string {
  const difference = target - now;
  const magnitude = Math.abs(difference);
  if (magnitude < 45_000) return 'just now';
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31_536_000_000],
    ['month', 2_592_000_000],
    ['week', 604_800_000],
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
    ['second', 1_000],
  ];
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [unit, milliseconds] of units) {
    if (magnitude >= milliseconds) return formatter.format(Math.round(difference / milliseconds), unit);
  }
  return 'just now';
}

export function unixToDate(
  value: number | string,
  unit: 's' | 'ms'
): { iso: string; local: string; utc: string; relative: string } {
  const numeric = typeof value === 'number' ? value : Number(value.trim());
  if (!Number.isFinite(numeric)) throw new Error('Enter a numeric Unix timestamp.');
  const milliseconds = unit === 's' ? numeric * 1000 : numeric;
  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) {
    throw new Error('That timestamp is outside the range JavaScript dates support.');
  }
  const iso = date.toISOString();
  const local = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'long' }).format(date);
  return {
    iso,
    local,
    utc: `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`,
    relative: formatRelativeTime(date.getTime(), Date.now()),
  };
}

export function dateToUnix(date: Date): { seconds: number; milliseconds: number } {
  const milliseconds = date.getTime();
  if (Number.isNaN(milliseconds)) throw new Error('That date is not valid.');
  return { seconds: Math.floor(milliseconds / 1000), milliseconds };
}

/* ------------------------------------------------------------------ */
/* Commit and branch helpers                                           */
/* ------------------------------------------------------------------ */

export function conventionalCommit(
  type: string,
  scope: string,
  subject: string,
  body?: string,
  breaking?: boolean
): string {
  const cleanType = type.trim().toLowerCase().replace(/\s+/g, '-') || 'chore';
  const cleanScope = scope.trim().replace(/^\(/, '').replace(/\)$/, '').trim();
  const cleanSubject = subject.trim().replace(/\s+/g, ' ');
  const header = `${cleanType}${cleanScope === '' ? '' : `(${cleanScope})`}${breaking ? '!' : ''}: ${cleanSubject}`;
  const blocks = [header];
  if (body !== undefined && body.trim() !== '') blocks.push(body.trim());
  if (breaking) blocks.push(`BREAKING CHANGE: ${cleanSubject}`);
  return blocks.join('\n\n');
}

export function gitBranchName(input: string, prefix?: string): string {
  const cleanPrefix = prefix === undefined ? '' : slugify(prefix.replace(/\/+/g, '-')).replace(/^-+|-+$/g, '');
  let body = slugify(input).replace(/^-+|-+$/g, '');
  if (body === '') body = 'update';
  if (body.length > 60) body = body.slice(0, 60).replace(/-+$/g, '');
  const combined = cleanPrefix === '' ? body : `${cleanPrefix}/${body}`;
  return combined.slice(0, 80).replace(/\/+$/, '').replace(/-+$/, '');
}

const GITIGNORE_TEMPLATES: Record<string, string> = {
  node: `# Logs
logs
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*

# Dependencies
node_modules/
.pnp
.pnp.js

# Build output
dist/
build/
out/
.eslintcache
.tsbuildinfo

# Environment
.env
.env.local
.env.*.local

# Test output
coverage/

# Editor
.idea/
.vscode/`,
  react: `# Dependencies
/node_modules
/.pnp
.pnp.js

# Testing
/coverage

# Production
/build

# Misc
.DS_Store
.env.local
.env.development.local
.env.test.local
.env.production.local

# Logs
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*`,
  vue: `.DS_Store
node_modules
/dist
/dist-ssr
*.local

# Editor directories and files
.vscode/*
!.vscode/extensions.json
.idea
*.suo
*.ntvs*
*.njsproj
*.sln
*.sw?

# Environment
.env
.env.*.local

# Logs
logs
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*`,
  python: `# Byte-compiled / cached files
__pycache__/
*.py[cod]
*$py.class

# Virtual environments
.venv/
venv/
env/
ENV/

# Packaging
build/
dist/
*.egg-info/
.eggs/
wheels/
pip-wheel-metadata/

# Testing and coverage
.pytest_cache/
.coverage
htmlcov/
.tox/

# Type checkers and linters
.mypy_cache/
.ruff_cache/

# Environment
.env
.env.local

# IDE
.idea/
.vscode/`,
  go: `# Binaries
*.exe
*.exe~
*.dll
*.so
*.dylib
bin/
dist/

# Test output
*.test
*.out

# Coverage
coverage.out

# Go workspace
go.work
go.work.sum

# Vendor dependencies (uncomment to commit them)
# vendor/

# Environment
.env`,
  rust: `# Build output
/target/
**/*.rs.bk
*.pdb

# Cargo.lock is kept for applications; uncomment for libraries:
# Cargo.lock

# Environment
.env

# IDE
.idea/
.vscode/`,
  java: `# Compiled class files
*.class

# Build output
target/
build/
out/
bin/

# Package files
*.jar
*.war
*.nar
*.ear
*.zip
*.tar.gz
*.rar

# Maven / Gradle
.mvn/timing.properties
.mvn/wrapper/maven-wrapper.jar
.gradle/
!gradle/wrapper/gradle-wrapper.jar

# IDE
.idea/
*.iml
*.ipr
*.iws
.classpath
.project
.settings/`,
  macos: `.DS_Store
.AppleDouble
.LSOverride

# Icon files carry a CR in their name but this pattern covers them
Icon

# Thumbnails
._*

# Volume metadata
.DocumentRevisions-V100
.fseventsd
.Spotlight-V100
.TemporaryItems
.Trashes
.VolumeIcon.icns
.com.apple.timemachine.donotpresent

# AppleDouble files on network shares
.AppleDB
.AppleSharePending`,
  windows: `# Windows image file caches
Thumbs.db
ehthumbs.db

# Folder config file
Desktop.ini

# Recycle Bin used on file shares
$RECYCLE.BIN/

# Windows installer files
*.msi
*.msix
*.msm
*.msp

# Visual Studio temporary files
.vs/
*.suo
*.user
*.userosscache
*.sln.docstates`,
  jetbrains: `# JetBrains IDEs
.idea/
*.iml
*.ipr
*.iws
out/
gen/

# IntelliJ module files
.idea_modules/

# Gradle
.gradle/
build/

# Eclipse project metadata written by some plugins
.classpath
.project
.settings/`,
  vscode: `.vscode/*
!.vscode/settings.json
!.vscode/tasks.json
!.vscode/launch.json
!.vscode/extensions.json
*.code-workspace

# Local history
.history/`,
};

export function gitignoreTemplate(stack: string): string {
  const key = stack.trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(GITIGNORE_TEMPLATES, key)) {
    throw new Error(`No gitignore template for "${stack}". Try ${Object.keys(GITIGNORE_TEMPLATES).join(', ')}.`);
  }
  return GITIGNORE_TEMPLATES[key];
}

export function parseGithubUrl(url: string): {
  owner: string;
  repo: string;
  type: 'repo' | 'issue' | 'pull' | 'file' | 'tree' | 'commit' | 'release' | 'unknown';
  ref?: string;
  path?: string;
  number?: number;
} | null {
  let raw = url.trim();
  if (raw === '') return null;

  const ssh = /^git@github\.com:([^/\s]+)\/([^\s/]+?)(?:\.git)?\/?$/.exec(raw);
  if (ssh) {
    const repo = ssh[2].replace(/\.git$/, '');
    return repo === '' ? null : { owner: ssh[1], repo, type: 'repo' };
  }

  if (/^(?:www\.)?github\.com\//i.test(raw)) raw = `https://${raw}`;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname
    .split('/')
    .filter((segment) => segment !== '')
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });

  if (host === 'raw.githubusercontent.com') {
    if (segments.length < 4) return null;
    return {
      owner: segments[0],
      repo: segments[1].replace(/\.git$/, ''),
      type: 'file',
      ref: segments[2],
      path: segments.slice(3).join('/'),
    };
  }

  if (host !== 'github.com' || segments.length < 2) return null;
  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/, '');
  if (owner === '' || repo === '') return null;
  if (segments.length === 2) return { owner, repo, type: 'repo' };

  const kind = segments[2].toLowerCase();
  const readNumber = (value: string): number | undefined => (/^\d+$/.test(value) ? Number(value) : undefined);

  if (kind === 'issues' || kind === 'pull') {
    if (segments.length < 4) return { owner, repo, type: 'unknown' };
    const number = readNumber(segments[3]);
    if (number === undefined) return { owner, repo, type: 'unknown' };
    return { owner, repo, type: kind === 'issues' ? 'issue' : 'pull', number };
  }

  if (kind === 'blob' || kind === 'tree') {
    if (segments.length < 4) return { owner, repo, type: 'unknown' };
    const path = segments.slice(4).join('/');
    const type = kind === 'blob' ? ('file' as const) : ('tree' as const);
    const result = { owner, repo, type, ref: segments[3] };
    return path === '' ? result : { ...result, path };
  }

  if (kind === 'commit') {
    if (segments.length < 4) return { owner, repo, type: 'unknown' };
    return { owner, repo, type: 'commit', ref: segments[3] };
  }

  if (kind === 'releases') {
    if (segments.length >= 5 && segments[3] === 'tag') {
      return { owner, repo, type: 'release', ref: segments[4] };
    }
    if (segments.length >= 4 && segments[3] === 'latest') {
      return { owner, repo, type: 'release', ref: 'latest' };
    }
    return { owner, repo, type: 'unknown' };
  }

  return { owner, repo, type: 'unknown' };
}

/* ------------------------------------------------------------------ */
/* curl conversion                                                     */
/* ------------------------------------------------------------------ */

interface CurlRequest {
  method: string;
  url: string;
  headers: [string, string][];
  data: string | null;
  form: [string, string][] | null;
  user: string | null;
  head: boolean;
  queryData: boolean;
}

function base64Encode(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function splitShellTokens(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;
  let started = false;

  for (const char of input) {
    if (escaped) {
      current += char;
      escaped = false;
      started = true;
      continue;
    }
    if (char === '\\' && quote !== "'") {
      escaped = true;
      started = true;
      continue;
    }
    if (quote !== null) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      started = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (started) {
        tokens.push(current);
        current = '';
        started = false;
      }
      continue;
    }
    current += char;
    started = true;
  }
  if (escaped) current += '\\';
  if (started) tokens.push(current);
  return tokens;
}

function parseCurl(input: string): CurlRequest {
  const normalized = input.replace(/\\\r?\n/g, ' ');
  const tokens = splitShellTokens(normalized);
  if (tokens.length === 0) throw new Error('Paste a curl command first.');

  let cursor = tokens[0].toLowerCase() === 'curl' ? 1 : tokens[0] === '$' && tokens[1]?.toLowerCase() === 'curl' ? 2 : 0;
  const headers: [string, string][] = [];
  const dataParts: string[] = [];
  const formParts: [string, string][] = [];
  let method = '';
  let url = '';
  let user: string | null = null;
  let head = false;
  let queryData = false;
  let jsonMode = false;

  const setHeader = (name: string, value: string): void => {
    const existing = headers.findIndex(([key]) => key.toLowerCase() === name.toLowerCase());
    if (existing >= 0) headers[existing] = [name, value];
    else headers.push([name, value]);
  };

  const valueFlags = new Set<string>([
    '-o', '--output', '-w', '--write-out', '-x', '--proxy', '--max-time', '-m', '--retry',
    '--cert', '--cacert', '--key', '-T', '--upload-file', '--cookie-jar', '-c',
    '--connect-timeout', '--resolve', '-E', '--capath', '-U', '--proxy-user',
    '--retry-delay', '--retry-max-time', '--limit-rate', '--interface', '--dns-servers',
    '--local-port', '--output-dir', '--trace', '--trace-ascii', '--stderr',
    '--keepalive-time', '--url-query', '--oauth2-bearer',
  ]);

  while (cursor < tokens.length) {
    let token = tokens[cursor];
    if (!token.startsWith('-')) {
      if (url === '') url = token;
      cursor++;
      continue;
    }

    let inlineValue: string | null = null;
    if (token.startsWith('--') && token.includes('=')) {
      const equals = token.indexOf('=');
      inlineValue = token.slice(equals + 1);
      token = token.slice(0, equals);
    } else if (!token.startsWith('--') && token.length > 2) {
      const short = token.slice(0, 2);
      if (['-X', '-H', '-d', '-u', '-F', '-A', '-e', '-b', '-m', '-o', '-w', '-x', '-T', '-E'].includes(short)) {
        inlineValue = token.slice(2);
        token = short;
      }
    }

    const takeValue = (): string => {
      if (inlineValue !== null) return inlineValue;
      cursor++;
      if (cursor >= tokens.length) throw new Error(`The ${token} flag needs a value.`);
      return tokens[cursor];
    };

    switch (token) {
      case '-X':
      case '--request':
        method = takeValue().toUpperCase();
        break;
      case '-H':
      case '--header': {
        const header = takeValue();
        const colon = header.indexOf(':');
        if (colon < 0) setHeader(header.replace(/;$/, ''), '');
        else setHeader(header.slice(0, colon).trim(), header.slice(colon + 1).trim());
        break;
      }
      case '-d':
      case '--data':
      case '--data-raw':
      case '--data-binary':
      case '--data-ascii':
        dataParts.push(takeValue());
        break;
      case '--data-urlencode': {
        const rawValue = takeValue();
        const equals = rawValue.indexOf('=');
        dataParts.push(
          equals < 0
            ? encodeURIComponent(rawValue)
            : `${rawValue.slice(0, equals)}=${encodeURIComponent(rawValue.slice(equals + 1))}`
        );
        break;
      }
      case '--json':
        jsonMode = true;
        dataParts.push(takeValue());
        break;
      case '-u':
      case '--user':
        user = takeValue();
        break;
      case '--url':
        url = takeValue();
        break;
      case '-F':
      case '--form': {
        const field = takeValue();
        const equals = field.indexOf('=');
        if (equals < 0) formParts.push([field.trim(), '']);
        else formParts.push([field.slice(0, equals).trim(), field.slice(equals + 1)]);
        break;
      }
      case '-A':
      case '--user-agent':
        setHeader('User-Agent', takeValue());
        break;
      case '-e':
      case '--referer':
        setHeader('Referer', takeValue());
        break;
      case '-b':
      case '--cookie':
        setHeader('Cookie', takeValue());
        break;
      case '-I':
      case '--head':
        head = true;
        break;
      case '-G':
      case '--get':
        queryData = true;
        break;
      case '--compressed':
      case '-L':
      case '--location':
      case '-k':
      case '--insecure':
      case '-s':
      case '--silent':
      case '-v':
      case '--verbose':
      case '-i':
      case '--include':
        break;
      default:
        if (valueFlags.has(token)) takeValue();
        break;
    }
    cursor++;
  }

  if (url === '') throw new Error('No URL found in that curl command.');
  if (jsonMode) {
    setHeader('Content-Type', 'application/json');
    setHeader('Accept', 'application/json');
  }
  if (user !== null) setHeader('Authorization', `Basic ${base64Encode(user)}`);

  let data = dataParts.length > 0 ? dataParts.join('&') : null;
  if (queryData && data !== null) {
    url = `${url}${url.includes('?') ? '&' : '?'}${data}`;
    data = null;
  }
  const finalMethod = method === '' ? (head ? 'HEAD' : data !== null || formParts.length > 0 ? 'POST' : 'GET') : method;

  return {
    method: finalMethod,
    url,
    headers,
    data,
    form: formParts.length > 0 ? formParts : null,
    user,
    head,
    queryData,
  };
}

function parseJsonBody(data: string | null): { value: unknown } | null {
  if (data === null) return null;
  const trimmed = data.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    return { value: JSON.parse(trimmed) as unknown };
  } catch {
    return null;
  }
}

const jsString = (value: string): string => JSON.stringify(value);

function prettyJsonLines(value: unknown): string[] {
  return JSON.stringify(value, null, 2).split('\n');
}

function headersWithoutMultipart(headers: [string, string][]): [string, string][] {
  return headers.filter(([name, value]) => {
    if (name.toLowerCase() !== 'content-type') return true;
    return !value.toLowerCase().includes('multipart/form-data');
  });
}

function renderFetchHeaders(headers: [string, string][], indent: string): string[] {
  if (headers.length === 0) return [];
  const lines = [`${indent}headers: {`];
  headers.forEach(([name, value], index) => {
    const comma = index === headers.length - 1 ? '' : ',';
    lines.push(`${indent}  ${jsString(name)}: ${jsString(value)}${comma}`);
  });
  lines.push(`${indent}},`);
  return lines;
}

function formDataCode(form: [string, string][]): { setup: string[]; variable: string } {
  const setup: string[] = ['const formData = new FormData();'];
  const files: string[] = [];
  for (const [name, value] of form) {
    if (value.startsWith('@')) {
      const path = value.slice(1);
      const filename = path.split('/').pop() ?? 'upload';
      const variable = `file${files.length}`;
      files.push(
        `const ${variable} = new File([], ${jsString(filename)}); // replace with the file to upload (${path})`
      );
      setup.push(`formData.append(${jsString(name)}, ${variable}, ${jsString(filename)});`);
    } else {
      setup.push(`formData.append(${jsString(name)}, ${jsString(value)});`);
    }
  }
  return { setup: [...files, ...setup], variable: 'formData' };
}

export function curlToFetch(curl: string): string {
  const request = parseCurl(curl);
  const headers = request.form ? headersWithoutMultipart(request.headers) : request.headers;
  const parsedJson = request.form ? null : parseJsonBody(request.data);
  const lines: string[] = [];
  let formSetup: string[] = [];

  if (request.form) {
    const form = formDataCode(request.form);
    formSetup = [...form.setup, ''];
  }

  const options: string[] = [`  method: ${jsString(request.method)},`];
  const headerLines = renderFetchHeaders(headers, '  ');
  if (headerLines.length > 0) options.push(...headerLines);

  if (request.form) {
    const form = formDataCode(request.form);
    options.push(`  body: ${form.variable}`);
  } else if (parsedJson) {
    const pretty = prettyJsonLines(parsedJson.value);
    const bodyLines = [`  body: JSON.stringify(${pretty[0]}`];
    for (let index = 1; index < pretty.length; index++) bodyLines.push(`  ${pretty[index]}`);
    bodyLines[bodyLines.length - 1] += ')';
    options.push(...bodyLines);
  } else if (request.data !== null) {
    options.push(`  body: ${jsString(request.data)}`);
  }

  const hasOptions = options.length > 1 || request.method !== 'GET';
  lines.push(...formSetup);
  if (hasOptions) {
    lines.push(`const response = await fetch(${jsString(request.url)}, {`);
    lines.push(...options);
    lines.push('});');
  } else {
    lines.push(`const response = await fetch(${jsString(request.url)});`);
  }
  lines.push('');
  const expectsJson =
    request.form === null &&
    (parsedJson !== null ||
      headers.some(([name, value]) => name.toLowerCase() === 'content-type' && value.toLowerCase().includes('json')));
  lines.push(`const data = await response.${expectsJson ? 'json' : 'text'}();`);
  lines.push('console.log(data);');
  return lines.join('\n');
}

export function curlToAxios(curl: string): string {
  const request = parseCurl(curl);
  const headers = request.form ? headersWithoutMultipart(request.headers) : request.headers;
  const parsedJson = request.form ? null : parseJsonBody(request.data);
  const lines: string[] = ['import axios from "axios";', ''];

  let formSetup: string[] = [];
  if (request.form) {
    const form = formDataCode(request.form);
    formSetup = [...form.setup, ''];
  }
  lines.push(...formSetup);
  lines.push('const response = await axios.request({');
  lines.push(`  url: ${jsString(request.url)},`);
  lines.push(`  method: ${jsString(request.method.toLowerCase())},`);
  if (headers.length > 0) {
    lines.push('  headers: {');
    headers.forEach(([name, value], index) => {
      const comma = index === headers.length - 1 ? '' : ',';
      lines.push(`    ${jsString(name)}: ${jsString(value)}${comma}`);
    });
    lines.push('  },');
  }
  if (request.form) {
    lines.push(`  data: ${formDataCode(request.form).variable}`);
  } else if (parsedJson) {
    const pretty = prettyJsonLines(parsedJson.value);
    lines.push(`  data: ${pretty[0]}`);
    for (let index = 1; index < pretty.length; index++) lines.push(`  ${pretty[index]}`);
  } else if (request.data !== null) {
    lines.push(`  data: ${jsString(request.data)}`);
  }
  lines.push('});');
  lines.push('');
  lines.push('console.log(response.data);');
  return lines.join('\n');
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

export function curlToHttpie(curl: string): string {
  const request = parseCurl(curl);
  const bodyItems: string[] = [];
  let useForm = request.form !== null;
  let rawBody: string | null = null;

  if (request.form) {
    for (const [name, value] of request.form) {
      if (value.startsWith('@')) bodyItems.push(shellQuote(`${name}@${value.slice(1)}`));
      else bodyItems.push(shellQuote(`${name}=${value}`));
    }
  } else if (request.data !== null) {
    const rawData = request.data ?? '';
    const parsedJson = parseJsonBody(rawData);
    if (parsedJson && isRecord(parsedJson.value)) {
      for (const [key, value] of Object.entries(parsedJson.value)) {
        if (typeof value === 'string') bodyItems.push(shellQuote(`${key}=${value}`));
        else bodyItems.push(shellQuote(`${key}:=${JSON.stringify(value)}`));
      }
    } else if (parsedJson) {
      rawBody = JSON.stringify(parsedJson.value);
    } else if (
      request.headers.some(
        ([name, value]) => name.toLowerCase() === 'content-type' && value.toLowerCase().includes('urlencoded')
      )
    ) {
      useForm = true;
      for (const pair of parseQueryString(rawData)) {
        bodyItems.push(shellQuote(`${pair.key}=${pair.decoded}`));
      }
    } else {
      rawBody = rawData;
    }
  }

  const headerItems = request.headers.map(([name, value]) => shellQuote(`${name}: ${value}`));
  const parts: string[] = [];
  if (useForm) parts.push('--form');
  parts.push(request.method, shellQuote(request.url), ...headerItems, ...bodyItems);
  const command = `http ${parts.join(' ')}`;
  return rawBody === null ? command : `${command} <<< ${shellQuote(rawBody)}`;
}

/* ------------------------------------------------------------------ */
/* fetch() to curl                                                     */
/* ------------------------------------------------------------------ */

interface ParsedJsCall {
  __jsCall: string;
  arguments: unknown[];
}

interface ParsedJsNew {
  __jsNew: string;
  argument: unknown;
}

const isParsedJsCall = (value: unknown): value is ParsedJsCall =>
  isRecord(value) && typeof value.__jsCall === 'string' && Array.isArray(value.arguments);

const isParsedJsNew = (value: unknown): value is ParsedJsNew =>
  isRecord(value) && typeof value.__jsNew === 'string' && 'argument' in value;

/** Parses the JavaScript literal subset used in fetch() snippets. */
function parseJsLiteral(text: string): unknown {
  let index = 0;

  const skipWhitespace = (): void => {
    while (index < text.length) {
      const char = text[index];
      if (/\s/.test(char)) {
        index++;
        continue;
      }
      if (char === '/' && text[index + 1] === '/') {
        const end = text.indexOf('\n', index);
        index = end < 0 ? text.length : end;
        continue;
      }
      if (char === '/' && text[index + 1] === '*') {
        const end = text.indexOf('*/', index + 2);
        index = end < 0 ? text.length : end + 2;
        continue;
      }
      break;
    }
  };

  const parseString = (): string => {
    const quote = text[index];
    index++;
    let output = '';
    while (index < text.length) {
      const char = text[index];
      if (char === '\\') {
        if (index + 1 >= text.length) throw new Error('Dangling escape in a string literal.');
        const next = text[index + 1];
        const simple: Record<string, string> = {
          n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0',
          '\\': '\\', "'": "'", '"': '"', '`': '`',
        };
        if (next in simple) {
          output += simple[next];
          index += 2;
          continue;
        }
        if (next === 'u') {
          const hex = text.slice(index + 2, index + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Error('Invalid \\u escape.');
          output += String.fromCharCode(parseInt(hex, 16));
          index += 6;
          continue;
        }
        if (next === 'x') {
          const hex = text.slice(index + 2, index + 4);
          if (!/^[0-9a-fA-F]{2}$/.test(hex)) throw new Error('Invalid \\x escape.');
          output += String.fromCharCode(parseInt(hex, 16));
          index += 4;
          continue;
        }
        output += next;
        index += 2;
        continue;
      }
      if (char === quote) {
        index++;
        return output;
      }
      if (quote === '`' && char === '$' && text[index + 1] === '{') {
        throw new Error('Template interpolation is not supported.');
      }
      output += char;
      index++;
    }
    throw new Error('Unterminated string literal.');
  };

  const parseIdentifier = (): string => {
    const match = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(text.slice(index));
    if (!match) throw new Error(`Expected an identifier near "${text.slice(index, index + 12)}".`);
    index += match[0].length;
    return match[0];
  };

  const parseNumber = (): number => {
    const match = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(text.slice(index));
    if (!match) throw new Error(`Expected a number near "${text.slice(index, index + 12)}".`);
    index += match[0].length;
    return Number(match[0]);
  };

  const parseArguments = (): unknown[] => {
    const args: unknown[] = [];
    skipWhitespace();
    if (text[index] === ')') {
      index++;
      return args;
    }
    while (index < text.length) {
      args.push(parseValue());
      skipWhitespace();
      if (text[index] === ',') {
        index++;
        skipWhitespace();
        if (text[index] === ')') {
          index++;
          return args;
        }
        continue;
      }
      if (text[index] === ')') {
        index++;
        return args;
      }
      throw new Error(`Expected "," or ")" near "${text.slice(index, index + 12)}".`);
    }
    throw new Error('Unterminated argument list.');
  };

  const parseObject = (): Record<string, unknown> => {
    const result: Record<string, unknown> = {};
    while (index < text.length) {
      skipWhitespace();
      if (text[index] === '}') break;
      let key: string;
      if (text[index] === '"' || text[index] === "'" || text[index] === '`') key = parseString();
      else if (/[A-Za-z_$]/.test(text[index])) key = parseIdentifier();
      else if (/[0-9]/.test(text[index])) key = String(parseNumber());
      else throw new Error(`Unexpected property key near "${text.slice(index, index + 12)}".`);
      skipWhitespace();
      if (text[index] !== ':') throw new Error(`Expected ":" after property "${key}".`);
      index++;
      result[key] = parseValue();
      skipWhitespace();
      if (text[index] === ',') {
        index++;
        continue;
      }
      if (text[index] === '}') break;
      throw new Error(`Expected "," or "}" near "${text.slice(index, index + 12)}".`);
    }
    skipWhitespace();
    if (text[index] !== '}') throw new Error('Unterminated object literal.');
    index++;
    return result;
  };

  const parseArray = (): unknown[] => {
    const result: unknown[] = [];
    skipWhitespace();
    if (text[index] === ']') {
      index++;
      return result;
    }
    while (index < text.length) {
      result.push(parseValue());
      skipWhitespace();
      if (text[index] === ',') {
        index++;
        skipWhitespace();
        if (text[index] === ']') {
          index++;
          return result;
        }
        continue;
      }
      if (text[index] === ']') {
        index++;
        return result;
      }
      throw new Error(`Expected "," or "]" near "${text.slice(index, index + 12)}".`);
    }
    throw new Error('Unterminated array literal.');
  };

  const parseConstructor = (): unknown => {
    const name = parseIdentifier();
    skipWhitespace();
    let argument: unknown = null;
    if (text[index] === '(') {
      index++;
      skipWhitespace();
      if (text[index] === ')') {
        index++;
        return { __jsNew: name, argument };
      }
      argument = parseValue();
      skipWhitespace();
      while (text[index] === ',') {
        index++;
        skipWhitespace();
        if (text[index] === ')') break;
        parseValue();
        skipWhitespace();
      }
      if (text[index] !== ')') throw new Error(`Unterminated "new ${name}(...)".`);
      index++;
    }
    return { __jsNew: name, argument };
  };

  const parseValue = (): unknown => {
    skipWhitespace();
    if (index >= text.length) throw new Error('Unexpected end of expression.');
    const char = text[index];
    if (char === '{') {
      index++;
      return parseObject();
    }
    if (char === '[') {
      index++;
      return parseArray();
    }
    if (char === '"' || char === "'" || char === '`') return parseString();
    if (char === '-' || /[0-9]/.test(char)) return parseNumber();
    if (!/[A-Za-z_$]/.test(char)) throw new Error(`Unexpected "${char}" near "${text.slice(index, index + 12)}".`);

    let path = parseIdentifier();
    skipWhitespace();
    if (path === 'new') return parseConstructor();
    while (text[index] === '.') {
      index++;
      path += `.${parseIdentifier()}`;
      skipWhitespace();
    }
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null' || path === 'undefined') return null;
    if (text[index] === '(') {
      index++;
      return { __jsCall: path, arguments: parseArguments() };
    }
    throw new Error(`Unsupported expression "${path}".`);
  };

  skipWhitespace();
  const value = parseValue();
  skipWhitespace();
  if (text[index] === ';') {
    index++;
    skipWhitespace();
  }
  if (index < text.length) throw new Error(`Unexpected "${text.slice(index, index + 16)}" after the literal.`);
  return value;
}

function findMatchingDelimiter(text: string, openIndex: number): number {
  const open = text[openIndex];
  const close = open === '(' ? ')' : open === '{' ? '}' : open === '[' ? ']' : '';
  if (close === '') return -1;
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  for (let index = openIndex; index < text.length; index++) {
    const char = text[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (quote !== null) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (char === open) depth++;
    else if (char === close) {
      depth--;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  for (const char of text) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === '\\') {
      current += char;
      escaped = true;
      continue;
    }
    if (quote !== null) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(' || char === '{' || char === '[') depth++;
    else if (char === ')' || char === '}' || char === ']') depth--;
    else if (char === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim() !== '') parts.push(current.trim());
  return parts;
}

function readStringExpression(expression: string): string | null {
  try {
    const value = parseJsLiteral(expression);
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

function readFetchHeaders(value: unknown): [string, string][] {
  if (isParsedJsNew(value)) {
    if (isRecord(value.argument)) {
      return Object.entries(value.argument).map(([key, item]): [string, string] => [key, String(item)]);
    }
    if (Array.isArray(value.argument)) {
      const pairs: [string, string][] = [];
      for (const entry of value.argument) {
        if (Array.isArray(entry) && entry.length >= 2) pairs.push([String(entry[0]), String(entry[1])]);
      }
      return pairs;
    }
  }
  if (Array.isArray(value)) {
    const pairs: [string, string][] = [];
    for (const entry of value) {
      if (Array.isArray(entry) && entry.length >= 2) pairs.push([String(entry[0]), String(entry[1])]);
    }
    return pairs;
  }
  if (isRecord(value)) {
    return Object.entries(value).map(([key, item]): [string, string] => [key, String(item)]);
  }
  throw new Error('Headers must be an object literal, an array of pairs, or new Headers({...}).');
}

function readFetchBody(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (isParsedJsCall(value) && value.__jsCall === 'JSON.stringify' && value.arguments.length > 0) {
    return JSON.stringify(value.arguments[0]);
  }
  if (isParsedJsNew(value)) {
    const name = value.__jsNew.toLowerCase();
    if (name === 'urlsearchparams') {
      if (typeof value.argument === 'string') return value.argument;
      if (isRecord(value.argument)) {
        const params = new URLSearchParams();
        for (const [key, item] of Object.entries(value.argument)) params.append(key, String(item));
        return params.toString();
      }
      if (Array.isArray(value.argument)) {
        const params = new URLSearchParams();
        for (const entry of value.argument) {
          if (Array.isArray(entry) && entry.length >= 2) params.append(String(entry[0]), String(entry[1]));
        }
        return params.toString();
      }
    }
    throw new Error(`A ${value.__jsNew} body cannot be reconstructed as curl data.`);
  }
  if (isRecord(value) || Array.isArray(value)) return JSON.stringify(value);
  throw new Error('The fetch body uses an expression that cannot be represented as curl data.');
}

export function fetchToCurl(fetchCode: string): string {
  const call = /\bfetch\s*\(/.exec(fetchCode);
  if (!call) throw new Error('No fetch() call found in that snippet.');
  const open = fetchCode.indexOf('(', call.index ?? 0);
  const close = findMatchingDelimiter(fetchCode, open);
  if (open < 0 || close < 0) throw new Error('Could not find the end of the fetch() call.');
  const args = splitTopLevel(fetchCode.slice(open + 1, close));
  if (args.length === 0) throw new Error('The fetch() call has no URL.');

  const url = readStringExpression(args[0]);
  if (url === null) throw new Error('The fetch URL must be a plain string literal so curl can keep it exact.');

  let method = 'GET';
  let headers: [string, string][] = [];
  let data: string | null = null;

  if (args.length > 1) {
    let options: unknown;
    try {
      options = parseJsLiteral(args[1]);
    } catch (error) {
      throw new Error(`Could not read the fetch options: ${error instanceof Error ? error.message : 'unsupported syntax'}.`);
    }
    if (!isRecord(options)) throw new Error('The fetch options must be an object literal.');
    if (typeof options.method === 'string') method = options.method.toUpperCase();
    if (options.headers !== undefined) headers = readFetchHeaders(options.headers);
    if (options.body !== undefined) data = readFetchBody(options.body);
  }

  let command = 'curl';
  if (method !== 'GET') command += ` -X ${method}`;
  command += ` ${shellQuote(url)}`;
  const lines = [command];
  for (const [name, value] of headers) lines.push(`  -H ${shellQuote(`${name}: ${value}`)}`);
  if (data !== null) lines.push(`  --data-raw ${shellQuote(data)}`);
  return lines.join(' \\\n');
}

/* ------------------------------------------------------------------ */
/* Mock data                                                           */
/* ------------------------------------------------------------------ */

type MockType =
  | 'name'
  | 'email'
  | 'phone'
  | 'address'
  | 'company'
  | 'word'
  | 'sentence'
  | 'uuid'
  | 'number'
  | 'boolean'
  | 'date'
  | 'ip'
  | 'url';

const MOCK_FIRST_NAMES = [
  'Ada', 'Grace', 'Alan', 'Linus', 'Margaret', 'Dennis', 'Barbara', 'Ken', 'Radia', 'Tim',
  'Hedy', 'Guido', 'Katherine', 'James', 'Anita', 'Vint', 'Frances', 'Edsger', 'Shafi', 'Geoffrey',
];

const MOCK_LAST_NAMES = [
  'Lovelace', 'Hopper', 'Turing', 'Torvalds', 'Hamilton', 'Ritchie', 'Liskov', 'Thompson',
  'Perlman', 'Berners-Lee', 'Lamarr', 'van Rossum', 'Johnson', 'Gosling', 'Borg', 'Cerf',
  'Allen', 'Dijkstra', 'Goldwasser', 'Hinton',
];

const MOCK_COMPANIES = [
  'Northwind Systems', 'Contoso Labs', 'Initech', 'Umbrella Data', 'Hooli',
  'Vandelay Industries', 'Globex', 'Soylent Cloud', 'Massive Dynamic', 'Acme Analytics',
];

const MOCK_STREETS = [
  'Maple Street', 'Oak Avenue', 'Cedar Lane', 'Birch Road', 'Elm Court',
  'Juniper Way', 'Willow Drive', 'Aspen Place', 'Redwood Terrace', 'Harbor Boulevard',
];

const MOCK_PLACES: [string, string, string][] = [
  ['Springfield', 'IL', '62704'],
  ['Portland', 'OR', '97205'],
  ['Austin', 'TX', '78701'],
  ['Denver', 'CO', '80202'],
  ['Seattle', 'WA', '98101'],
  ['Boston', 'MA', '02108'],
  ['Chicago', 'IL', '60601'],
  ['Atlanta', 'GA', '30303'],
  ['San Diego', 'CA', '92101'],
  ['Nashville', 'TN', '37203'],
];

const MOCK_DOMAINS = ['example.com', 'acme.dev', 'mail.test', 'corp.io', 'dataworks.dev', 'northwind.co'];

const MOCK_WORDS = [
  'alpha', 'beta', 'gamma', 'delta', 'signal', 'matrix', 'pixel', 'vector', 'kernel', 'buffer',
  'stream', 'socket', 'render', 'compile', 'deploy', 'query', 'index', 'schema', 'cursor', 'cache',
  'router', 'packet', 'cluster', 'lambda', 'token', 'proxy', 'daemon', 'format', 'encode', 'decode',
];

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pickMock<T>(rng: () => number, values: readonly T[]): T {
  return values[Math.floor(rng() * values.length)];
}

const randomInt = (rng: () => number, min: number, max: number): number =>
  min + Math.floor(rng() * (max - min + 1));

function normaliseMockType(type: string): MockType | null {
  const aliases: Record<string, MockType> = {
    name: 'name', fullname: 'name', email: 'email', mail: 'email', phone: 'phone', tel: 'phone',
    address: 'address', company: 'company', org: 'company', word: 'word', string: 'word',
    sentence: 'sentence', text: 'sentence', uuid: 'uuid', guid: 'uuid', number: 'number',
    integer: 'number', int: 'number', float: 'number', boolean: 'boolean', bool: 'boolean',
    date: 'date', datetime: 'date', timestamp: 'date', ip: 'ip', ipv4: 'ip', url: 'url', link: 'url',
  };
  return aliases[type.trim().toLowerCase()] ?? null;
}

function mockEmail(rng: () => number): string {
  const first = pickMock(rng, MOCK_FIRST_NAMES).toLowerCase().replace(/[^a-z]/g, '');
  const last = pickMock(rng, MOCK_LAST_NAMES).toLowerCase().replace(/[^a-z]/g, '');
  return `${first}.${last}@${pickMock(rng, MOCK_DOMAINS)}`;
}

function mockUuid(rng: () => number): string {
  const hex = (length: number): string => {
    let output = '';
    for (let index = 0; index < length; index++) output += Math.floor(rng() * 16).toString(16);
    return output;
  };
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${pickMock(rng, ['8', '9', 'a', 'b'])}${hex(3)}-${hex(12)}`;
}

function generateMockValue(type: MockType, rng: () => number): string {
  switch (type) {
    case 'name':
      return `${pickMock(rng, MOCK_FIRST_NAMES)} ${pickMock(rng, MOCK_LAST_NAMES)}`;
    case 'email':
      return mockEmail(rng);
    case 'phone':
      return `+1 (${randomInt(rng, 200, 999)}) ${randomInt(rng, 200, 999)}-${String(randomInt(rng, 0, 9999)).padStart(4, '0')}`;
    case 'address': {
      const [city, state, zip] = pickMock(rng, MOCK_PLACES);
      return `${randomInt(rng, 1, 9999)} ${pickMock(rng, MOCK_STREETS)}, ${city}, ${state} ${zip}`;
    }
    case 'company':
      return pickMock(rng, MOCK_COMPANIES);
    case 'word':
      return pickMock(rng, MOCK_WORDS);
    case 'sentence': {
      const count = randomInt(rng, 6, 12);
      const words = Array.from({ length: count }, () => pickMock(rng, MOCK_WORDS));
      return `${words[0].charAt(0).toUpperCase()}${words[0].slice(1)} ${words.slice(1).join(' ')}.`;
    }
    case 'uuid':
      return mockUuid(rng);
    case 'number':
      return String(randomInt(rng, 1, 100_000));
    case 'boolean':
      return rng() < 0.5 ? 'true' : 'false';
    case 'date':
      return new Date(Date.UTC(2020, 0, 1) + randomInt(rng, 0, 2190) * 86_400_000).toISOString().slice(0, 10);
    case 'ip':
      return `${randomInt(rng, 1, 223)}.${randomInt(rng, 0, 255)}.${randomInt(rng, 0, 255)}.${randomInt(rng, 1, 254)}`;
    case 'url':
      return `https://${pickMock(rng, MOCK_DOMAINS)}/${pickMock(rng, MOCK_WORDS)}/${pickMock(rng, MOCK_WORDS)}-${randomInt(rng, 100, 999)}`;
    default:
      throw new Error(`Unknown mock type "${type}".`);
  }
}

export function mockValue(
  type: 'name' | 'email' | 'phone' | 'address' | 'company' | 'word' | 'sentence' | 'uuid' | 'number' | 'boolean' | 'date' | 'ip' | 'url',
  seed: number
): string {
  const normalised = normaliseMockType(type);
  if (normalised === null) throw new Error(`Unknown mock type "${type}".`);
  return generateMockValue(normalised, mulberry32(seed));
}

export function mockRows(
  columns: { name: string; type: string }[],
  count: number,
  seed: number
): Record<string, string>[] {
  const types = columns.map((column) => {
    const normalised = normaliseMockType(column.type);
    if (normalised === null) throw new Error(`Unknown mock type "${column.type}" for column "${column.name}".`);
    return normalised;
  });
  const total = Math.max(0, Math.floor(count));
  const rng = mulberry32(seed);
  const rows: Record<string, string>[] = [];
  for (let row = 0; row < total; row++) {
    const record: Record<string, string> = {};
    columns.forEach((column, index) => {
      record[column.name] = generateMockValue(types[index], rng);
    });
    rows.push(record);
  }
  return rows;
}

export function mockJson(columns: { name: string; type: string }[], count: number, seed: number): string {
  return JSON.stringify(mockRows(columns, count, seed), null, 2);
}

export function mockCsv(columns: { name: string; type: string }[], count: number, seed: number): string {
  const rows = mockRows(columns, count, seed);
  return toCsv(
    {
      headers: columns.map((column) => column.name),
      rows: rows.map((row) => columns.map((column) => row[column.name] ?? '')),
    },
    ',',
    true
  );
}

export function mockFromSchema(schemaText: string, count: number): string {
  const columns: { name: string; type: string }[] = [];
  for (const rawLine of schemaText.split('\n')) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (line === '' || line.startsWith('//')) continue;
    const match = /^([^:]+):\s*(\S+)\s*$/.exec(line);
    if (!match) throw new Error(`Schema line "${rawLine.trim()}" must look like name: type.`);
    columns.push({ name: match[1].trim(), type: match[2] });
  }
  if (columns.length === 0) throw new Error('Add at least one "name: type" line to the schema.');
  return JSON.stringify(mockRows(columns, count, 1), null, 2);
}

/* ------------------------------------------------------------------ */
/* Tables, numbers and reference data                                  */
/* ------------------------------------------------------------------ */

function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code === 0x200d) continue;
    if (code >= 0x0300 && code <= 0x036f) continue;
    const wide =
      (code >= 0x1100 && code <= 0x115f) ||
      code === 0x2329 ||
      code === 0x232a ||
      (code >= 0x2e80 && code <= 0xa4cf && code !== 0x303f) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x1f300 && code <= 0x1faff) ||
      (code >= 0x20000 && code <= 0x3fffd);
    width += wide ? 2 : 1;
  }
  return width;
}

function padCell(text: string, width: number, align: 'left' | 'right' | 'center'): string {
  const padding = Math.max(0, width - displayWidth(text));
  if (align === 'right') return `${' '.repeat(padding)}${text}`;
  if (align === 'center') {
    const left = Math.floor(padding / 2);
    return `${' '.repeat(left)}${text}${' '.repeat(padding - left)}`;
  }
  return `${text}${' '.repeat(padding)}`;
}

export function asciiTable(
  rows: string[][],
  options: { borders: boolean; align: 'left' | 'right' | 'center' }
): string {
  if (rows.length === 0) return '';
  const columnCount = Math.max(...rows.map((row) => row.length));
  if (columnCount === 0) return '';

  const grid = rows.map((row) =>
    Array.from({ length: columnCount }, (_, index) => (row[index] ?? '').split(/\r?\n/))
  );
  const widths = Array.from({ length: columnCount }, (_, column) =>
    Math.max(1, ...grid.map((row) => Math.max(...row[column].map((cell) => displayWidth(cell)))))
  );

  const horizontal = (left: string, middle: string, right: string): string =>
    `${left}${widths.map((width) => '─'.repeat(width + 2)).join(middle)}${right}`;

  const lines: string[] = [];
  if (options.borders) lines.push(horizontal('┌', '┬', '┐'));
  for (const cellLines of grid) {
    const height = Math.max(...cellLines.map((cell) => cell.length));
    for (let lineIndex = 0; lineIndex < height; lineIndex++) {
      const cells = cellLines.map((cell, column) => padCell(cell[lineIndex] ?? '', widths[column], options.align));
      lines.push(options.borders ? `│ ${cells.join(' │ ')} │` : cells.join('  ').replace(/\s+$/, ''));
    }
  }
  if (options.borders) lines.push(horizontal('└', '┴', '┘'));
  return lines.join('\n');
}

function parseBigIntBase(text: string, base: number): bigint {
  const digits = '0123456789abcdefghijklmnopqrstuvwxyz';
  let result = 0n;
  const bigBase = BigInt(base);
  for (const char of text.toLowerCase()) {
    const digit = digits.indexOf(char);
    if (digit < 0 || digit >= base) throw new Error(`"${char}" is not a digit in base ${base}.`);
    result = result * bigBase + BigInt(digit);
  }
  return result;
}

export function numberBase(
  value: string,
  fromBase: 2 | 8 | 10 | 16 | 36
): Record<'bin' | 'oct' | 'dec' | 'hex' | 'b36', string> {
  let text = value.trim().replace(/_/g, '').replace(/\s+/g, '');
  if (text === '') throw new Error('Enter a number to convert.');
  const negative = text.startsWith('-');
  if (negative || text.startsWith('+')) text = text.slice(1);

  const prefixes: Record<number, string[]> = {
    2: ['0b', '0B'],
    8: ['0o', '0O'],
    10: [],
    16: ['0x', '0X'],
    36: [],
  };
  for (const prefix of prefixes[fromBase]) {
    if (text.toLowerCase().startsWith(prefix.toLowerCase())) {
      text = text.slice(prefix.length);
      break;
    }
  }
  if (text === '') throw new Error('Enter at least one digit.');

  const numeric = parseBigIntBase(text, fromBase);
  const sign = negative && numeric !== 0n ? '-' : '';
  return {
    bin: `${sign}${numeric.toString(2)}`,
    oct: `${sign}${numeric.toString(8)}`,
    dec: `${sign}${numeric.toString(10)}`,
    hex: `${sign}${numeric.toString(16).toUpperCase()}`,
    b36: `${sign}${numeric.toString(36)}`,
  };
}

const HTTP_STATUSES: Record<number, { name: string; description: string }> = {
  100: { name: 'Continue', description: 'The server has received the request headers and the client should proceed to send the body.' },
  101: { name: 'Switching Protocols', description: 'The server is switching protocols as requested by the client.' },
  102: { name: 'Processing', description: 'The server has received and is processing the request, but no response is available yet.' },
  103: { name: 'Early Hints', description: 'Allows the server to send response headers before the final response.' },
  200: { name: 'OK', description: 'The request succeeded and the response contains the result.' },
  201: { name: 'Created', description: 'The request succeeded and a new resource was created.' },
  202: { name: 'Accepted', description: 'The request was accepted for processing but is not complete.' },
  203: { name: 'Non-Authoritative Information', description: 'The returned metadata came from a local or third-party copy, not the origin server.' },
  204: { name: 'No Content', description: 'The request succeeded and there is no body to return.' },
  205: { name: 'Reset Content', description: 'The client should reset the document view that submitted the request.' },
  206: { name: 'Partial Content', description: 'The server is delivering part of the resource in response to a range request.' },
  207: { name: 'Multi-Status', description: 'The response body contains multiple independent status codes, usually for WebDAV.' },
  208: { name: 'Already Reported', description: 'Members of a WebDAV binding have already been enumerated.' },
  226: { name: 'IM Used', description: 'The server fulfilled the request using instance manipulations.' },
  300: { name: 'Multiple Choices', description: 'The request has more than one possible response.' },
  301: { name: 'Moved Permanently', description: 'The resource has moved permanently to a new URL.' },
  302: { name: 'Found', description: 'The resource is temporarily available at another URL.' },
  303: { name: 'See Other', description: 'The client should retrieve the resource with a GET request at another URL.' },
  304: { name: 'Not Modified', description: 'The cached resource is still valid and no body is needed.' },
  305: { name: 'Use Proxy', description: 'The requested resource must be accessed through the specified proxy.' },
  307: { name: 'Temporary Redirect', description: 'The resource is temporarily at another URL and the method must not change.' },
  308: { name: 'Permanent Redirect', description: 'The resource has moved permanently and the method must not change.' },
  400: { name: 'Bad Request', description: 'The server cannot process the request because the syntax is invalid.' },
  401: { name: 'Unauthorized', description: 'Authentication is required and has failed or not been provided.' },
  402: { name: 'Payment Required', description: 'Reserved for future use, originally intended for digital payment systems.' },
  403: { name: 'Forbidden', description: 'The server understood the request but refuses to authorise it.' },
  404: { name: 'Not Found', description: 'The server cannot find the requested resource.' },
  405: { name: 'Method Not Allowed', description: 'The request method is not supported for this resource.' },
  406: { name: 'Not Acceptable', description: 'The server cannot produce a response matching the Accept headers.' },
  407: { name: 'Proxy Authentication Required', description: 'The client must authenticate with the proxy first.' },
  408: { name: 'Request Timeout', description: 'The server timed out waiting for the request.' },
  409: { name: 'Conflict', description: 'The request conflicts with the current state of the resource.' },
  410: { name: 'Gone', description: 'The resource is no longer available and no forwarding address is known.' },
  411: { name: 'Length Required', description: 'The request must include a Content-Length header.' },
  412: { name: 'Precondition Failed', description: 'A request precondition evaluated to false on the server.' },
  413: { name: 'Content Too Large', description: 'The request body is larger than the server is willing to process.' },
  414: { name: 'URI Too Long', description: 'The request URI is longer than the server is willing to interpret.' },
  415: { name: 'Unsupported Media Type', description: 'The request body format is not supported for this resource.' },
  416: { name: 'Range Not Satisfiable', description: 'The requested byte range cannot be satisfied.' },
  417: { name: 'Expectation Failed', description: 'The server cannot meet the requirements of the Expect header.' },
  418: { name: "I'm a Teapot", description: 'An April Fools status code from RFC 2324, the Hyper Text Coffee Pot Control Protocol.' },
  421: { name: 'Misdirected Request', description: 'The request was sent to a server that cannot produce a response for it.' },
  422: { name: 'Unprocessable Content', description: 'The request is well-formed but contains semantic errors.' },
  423: { name: 'Locked', description: 'The target resource is locked, usually in WebDAV authoring.' },
  424: { name: 'Failed Dependency', description: 'The request failed because a previous request it depended on failed.' },
  425: { name: 'Too Early', description: 'The server is unwilling to risk processing a request that may be replayed.' },
  426: { name: 'Upgrade Required', description: 'The client must switch to a different protocol to complete the request.' },
  428: { name: 'Precondition Required', description: 'The server requires the request to be conditional to avoid lost updates.' },
  429: { name: 'Too Many Requests', description: 'The client has sent too many requests in a given amount of time.' },
  431: { name: 'Request Header Fields Too Large', description: 'The request headers are too large for the server to process.' },
  451: { name: 'Unavailable For Legal Reasons', description: 'The resource is unavailable because of a legal demand.' },
  500: { name: 'Internal Server Error', description: 'The server encountered an unexpected condition and could not complete the request.' },
  501: { name: 'Not Implemented', description: 'The server does not support the functionality required to fulfil the request.' },
  502: { name: 'Bad Gateway', description: 'A gateway or proxy received an invalid response from an upstream server.' },
  503: { name: 'Service Unavailable', description: 'The server is not ready to handle the request, often due to maintenance or overload.' },
  504: { name: 'Gateway Timeout', description: 'A gateway or proxy did not receive a timely response from an upstream server.' },
  505: { name: 'HTTP Version Not Supported', description: 'The server does not support the HTTP version used in the request.' },
  506: { name: 'Variant Also Negotiates', description: 'Content negotiation for the target resource results in a circular reference.' },
  507: { name: 'Insufficient Storage', description: 'The server cannot store the representation needed to complete the request.' },
  508: { name: 'Loop Detected', description: 'The server detected an infinite loop while processing the request.' },
  510: { name: 'Not Extended', description: 'Further extensions to the request are required for the server to fulfil it.' },
  511: { name: 'Network Authentication Required', description: 'The client needs to authenticate to gain network access, as on a captive portal.' },
};

export function httpStatusLookup(code: number): {
  code: number;
  name: string;
  description: string;
  category: string;
} | null {
  const entry = HTTP_STATUSES[code];
  if (!entry) return null;
  const bucket = Math.floor(code / 100);
  const labels: Record<number, string> = {
    1: 'Informational',
    2: 'Success',
    3: 'Redirection',
    4: 'Client error',
    5: 'Server error',
  };
  return { code, ...entry, category: `${bucket}xx ${labels[bucket] ?? 'Unknown'}` };
}

const MIME_TYPES: { extension: string; mime: string; description: string }[] = [
  { extension: '.html', mime: 'text/html', description: 'HTML document' },
  { extension: '.htm', mime: 'text/html', description: 'HTML document' },
  { extension: '.css', mime: 'text/css', description: 'Cascading Style Sheet' },
  { extension: '.js', mime: 'text/javascript', description: 'JavaScript module' },
  { extension: '.mjs', mime: 'text/javascript', description: 'ECMAScript module' },
  { extension: '.cjs', mime: 'text/javascript', description: 'CommonJS module' },
  { extension: '.json', mime: 'application/json', description: 'JSON data' },
  { extension: '.jsonld', mime: 'application/ld+json', description: 'JSON-LD linked data' },
  { extension: '.ndjson', mime: 'application/x-ndjson', description: 'Newline-delimited JSON' },
  { extension: '.jsonl', mime: 'application/x-ndjson', description: 'Newline-delimited JSON' },
  { extension: '.txt', mime: 'text/plain', description: 'Plain text' },
  { extension: '.md', mime: 'text/markdown', description: 'Markdown document' },
  { extension: '.csv', mime: 'text/csv', description: 'Comma-separated values' },
  { extension: '.tsv', mime: 'text/tab-separated-values', description: 'Tab-separated values' },
  { extension: '.xml', mime: 'application/xml', description: 'XML document' },
  { extension: '.xhtml', mime: 'application/xhtml+xml', description: 'XHTML document' },
  { extension: '.rss', mime: 'application/rss+xml', description: 'RSS feed' },
  { extension: '.atom', mime: 'application/atom+xml', description: 'Atom feed' },
  { extension: '.yaml', mime: 'application/yaml', description: 'YAML document' },
  { extension: '.yml', mime: 'application/yaml', description: 'YAML document' },
  { extension: '.toml', mime: 'application/toml', description: 'TOML configuration' },
  { extension: '.pdf', mime: 'application/pdf', description: 'PDF document' },
  { extension: '.zip', mime: 'application/zip', description: 'ZIP archive' },
  { extension: '.gz', mime: 'application/gzip', description: 'Gzip archive' },
  { extension: '.tar', mime: 'application/x-tar', description: 'Tar archive' },
  { extension: '.7z', mime: 'application/x-7z-compressed', description: '7-Zip archive' },
  { extension: '.rar', mime: 'application/vnd.rar', description: 'RAR archive' },
  { extension: '.iso', mime: 'application/x-iso9660-image', description: 'Disc image' },
  { extension: '.dmg', mime: 'application/x-apple-diskimage', description: 'Apple disk image' },
  { extension: '.apk', mime: 'application/vnd.android.package-archive', description: 'Android package' },
  { extension: '.exe', mime: 'application/x-msdownload', description: 'Windows executable' },
  { extension: '.msi', mime: 'application/x-msdownload', description: 'Windows installer package' },
  { extension: '.wasm', mime: 'application/wasm', description: 'WebAssembly module' },
  { extension: '.bin', mime: 'application/octet-stream', description: 'Binary data' },
  { extension: '.png', mime: 'image/png', description: 'PNG image' },
  { extension: '.jpg', mime: 'image/jpeg', description: 'JPEG image' },
  { extension: '.jpeg', mime: 'image/jpeg', description: 'JPEG image' },
  { extension: '.gif', mime: 'image/gif', description: 'GIF image' },
  { extension: '.webp', mime: 'image/webp', description: 'WebP image' },
  { extension: '.avif', mime: 'image/avif', description: 'AVIF image' },
  { extension: '.svg', mime: 'image/svg+xml', description: 'SVG image' },
  { extension: '.ico', mime: 'image/x-icon', description: 'Icon image' },
  { extension: '.bmp', mime: 'image/bmp', description: 'Bitmap image' },
  { extension: '.tif', mime: 'image/tiff', description: 'TIFF image' },
  { extension: '.tiff', mime: 'image/tiff', description: 'TIFF image' },
  { extension: '.heic', mime: 'image/heic', description: 'HEIC image' },
  { extension: '.mp3', mime: 'audio/mpeg', description: 'MP3 audio' },
  { extension: '.ogg', mime: 'audio/ogg', description: 'Ogg audio' },
  { extension: '.wav', mime: 'audio/wav', description: 'WAV audio' },
  { extension: '.flac', mime: 'audio/flac', description: 'FLAC audio' },
  { extension: '.aac', mime: 'audio/aac', description: 'AAC audio' },
  { extension: '.m4a', mime: 'audio/mp4', description: 'MPEG-4 audio' },
  { extension: '.opus', mime: 'audio/opus', description: 'Opus audio' },
  { extension: '.mid', mime: 'audio/midi', description: 'MIDI audio' },
  { extension: '.mp4', mime: 'video/mp4', description: 'MPEG-4 video' },
  { extension: '.m4v', mime: 'video/x-m4v', description: 'MPEG-4 video' },
  { extension: '.webm', mime: 'video/webm', description: 'WebM video' },
  { extension: '.ogv', mime: 'video/ogg', description: 'Ogg video' },
  { extension: '.mov', mime: 'video/quicktime', description: 'QuickTime video' },
  { extension: '.avi', mime: 'video/x-msvideo', description: 'AVI video' },
  { extension: '.mkv', mime: 'video/x-matroska', description: 'Matroska video' },
  { extension: '.3gp', mime: 'video/3gpp', description: '3GPP video' },
  { extension: '.m3u8', mime: 'application/vnd.apple.mpegurl', description: 'HLS playlist' },
  { extension: '.woff', mime: 'font/woff', description: 'WOFF font' },
  { extension: '.woff2', mime: 'font/woff2', description: 'WOFF2 font' },
  { extension: '.ttf', mime: 'font/ttf', description: 'TrueType font' },
  { extension: '.otf', mime: 'font/otf', description: 'OpenType font' },
  { extension: '.eot', mime: 'application/vnd.ms-fontobject', description: 'Embedded OpenType font' },
  { extension: '.doc', mime: 'application/msword', description: 'Word document' },
  { extension: '.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', description: 'Word document' },
  { extension: '.xls', mime: 'application/vnd.ms-excel', description: 'Excel spreadsheet' },
  { extension: '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', description: 'Excel spreadsheet' },
  { extension: '.ppt', mime: 'application/vnd.ms-powerpoint', description: 'PowerPoint presentation' },
  { extension: '.pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', description: 'PowerPoint presentation' },
  { extension: '.odt', mime: 'application/vnd.oasis.opendocument.text', description: 'OpenDocument text' },
  { extension: '.ods', mime: 'application/vnd.oasis.opendocument.spreadsheet', description: 'OpenDocument spreadsheet' },
  { extension: '.odp', mime: 'application/vnd.oasis.opendocument.presentation', description: 'OpenDocument presentation' },
  { extension: '.rtf', mime: 'application/rtf', description: 'Rich Text Format' },
  { extension: '.epub', mime: 'application/epub+zip', description: 'EPUB book' },
  { extension: '.ics', mime: 'text/calendar', description: 'iCalendar data' },
  { extension: '.vcf', mime: 'text/vcard', description: 'vCard contact' },
  { extension: '.sql', mime: 'application/sql', description: 'SQL script' },
  { extension: '.graphql', mime: 'application/graphql', description: 'GraphQL query' },
  { extension: '.php', mime: 'application/x-httpd-php', description: 'PHP script' },
  { extension: '.sh', mime: 'application/x-sh', description: 'Shell script' },
  { extension: '.webmanifest', mime: 'application/manifest+json', description: 'Web app manifest' },
  { extension: '.gltf', mime: 'model/gltf+json', description: 'glTF model' },
  { extension: '.glb', mime: 'model/gltf-binary', description: 'glTF binary model' },
  { extension: '.obj', mime: 'model/obj', description: 'Wavefront 3D model' },
  { extension: '.kml', mime: 'application/vnd.google-earth.kml+xml', description: 'KML geographic data' },
  { extension: '.svgz', mime: 'image/svg+xml', description: 'Compressed SVG image' },
];

export function mimeLookup(query: string): { extension: string; mime: string; description: string }[] {
  const needle = query.trim().toLowerCase().replace(/^\./, '');
  if (needle === '') return [...MIME_TYPES];
  return MIME_TYPES.map((entry) => {
    const extension = entry.extension.replace(/^\./, '');
    let score = 0;
    if (extension === needle || entry.mime.toLowerCase() === needle) score = 4;
    else if (extension.startsWith(needle)) score = 3;
    else if (entry.mime.toLowerCase().includes(needle)) score = 2;
    else if (entry.description.toLowerCase().includes(needle)) score = 1;
    return { entry, score };
  })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || left.entry.extension.localeCompare(right.entry.extension))
    .slice(0, 50)
    .map((item) => item.entry);
}

