// The public tree has the same shape as the score on disk.
export const PPQ = 960;
export const limits = { depth: 64, size: 16_384 } as const;
export type Note = { readonly note: number; readonly velocity?: number };
export type Value = number | boolean | Note;
export type Hold = { readonly extent: number; readonly value: Value; readonly trigger?: never };
export type Trigger = { readonly extent: number; readonly trigger: true; readonly value?: never };
export type NamedLayer = { readonly [name: string]: Expression };
export type Reference = { readonly ref: string | readonly string[] };
export type Expression =
  | Reference
  | { readonly reverse: Expression }
  | { readonly whenPresent: Expression; readonly take: Expression; readonly otherwise?: Expression }
  | Hold
  | Trigger
  | { readonly rest: number }
  | { readonly sequence: readonly Expression[] }
  | { readonly layer: readonly Expression[] | NamedLayer }
  | { readonly repeat: number; readonly of: Expression }
  | { readonly rotate: number; readonly of: Expression };

export function isNamedLayer(layer: NamedLayer | readonly Expression[]): layer is NamedLayer {
  return !Array.isArray(layer);
}

function requireAt(ok: unknown, path: string, message: string): asserts ok {
  if (!ok) throw new TypeError(`${path}: ${message}`);
}

export function tick(n: unknown, path: string): number {
  requireAt(typeof n === "number" && Number.isSafeInteger(n), path, "expected a safe integer");
  return n;
}

function positive(n: unknown, path: string): number {
  const count = tick(n, path);
  requireAt(count > 0, path, "expected a positive integer");
  return count;
}

function object(input: unknown, path: string): asserts input is Record<string, unknown> {
  requireAt(input !== null && typeof input === "object" && !Array.isArray(input), path, "expected an object");
}

function fields(node: Record<string, unknown>, path: string, ...allowed: string[]) {
  for (const key of Object.keys(node)) requireAt(allowed.includes(key), `${path}.${key}`, "unexpected field");
}

function bounded(n: unknown, limit: number, path: string) {
  requireAt(typeof n === "number" && n >= 0 && n <= limit, path, `expected a number from 0 through ${limit}`);
  return n;
}

function value(input: unknown, path: string): Value {
  if (typeof input === "boolean") return input;
  if (typeof input === "number") {
    requireAt(Number.isFinite(input), path, "expected a finite value");
    return input;
  }
  object(input, path);
  fields(input, path, "note", "velocity");
  const note = bounded(input.note, 127, path + ".note");
  if (!Object.hasOwn(input, "velocity")) return { note };
  return { note, velocity: bounded(input.velocity, 1, path + ".velocity") };
}

export function memberPath(path: string, key: number | string): string {
  return path + "[" + JSON.stringify(key) + "]";
}

type Definition = { readonly node: Expression; readonly path: string };

function segments(ref: unknown, path: string): string[] {
  const names: unknown = typeof ref === "string" ? ref.split(".") : ref;
  requireAt(Array.isArray(names) && names.length > 0, path, "expected a name or list of names");
  return names.map((key: unknown) => {
    requireAt(typeof key === "string" && key.trim().length > 0, path, "expected nonblank name segments");
    return key;
  });
}

// Index only authored fields. Entering an anonymous expression leaves the
// enclosing name intact. A use never registers another copy of its target.
export function parseDocument(text: string) {
  const names = new Map<string, Definition | null>();
  function resolve(ref: Reference["ref"], path: string): Definition {
    const target = names.get(JSON.stringify(segments(ref, path)));
    requireAt(target !== undefined, path, `unknown name ${JSON.stringify(ref)}`);
    requireAt(target !== null, path, `ambiguous name ${JSON.stringify(ref)}`);
    return target;
  }

  let stored = 0;
  function read(input: unknown, path: string, depth: number, scope: readonly string[]): Expression {
    requireAt(depth <= limits.depth, path, "score exceeds the nesting limit");
    requireAt(++stored <= limits.size, path, "score exceeds the expression limit");
    object(input, path);
    const child = (key: string) => read(input[key], path + "." + key, depth + 1, scope);
    if (Object.hasOwn(input, "ref")) {
      fields(input, path, "ref");
      const parts = segments(input.ref, path + ".ref");
      return { ref: typeof input.ref === "string" ? input.ref : parts };
    }
    if (Object.hasOwn(input, "reverse")) {
      fields(input, path, "reverse");
      return { reverse: child("reverse") };
    }
    if (Object.hasOwn(input, "whenPresent")) {
      fields(input, path, "whenPresent", "take", "otherwise");
      const choice = { whenPresent: child("whenPresent"), take: child("take") };
      return Object.hasOwn(input, "otherwise") ? { ...choice, otherwise: child("otherwise") } : choice;
    }
    for (const op of ["sequence", "layer"] as const) {
      if (!Object.hasOwn(input, op)) continue;
      fields(input, path, op);
      const list = input[op];
      if (op === "layer" && !Array.isArray(list)) {
        const here = path + ".layer";
        object(list, here);
        const entries = Object.entries(list);
        requireAt(entries.length > 0, here, "expected a nonempty layer");
        const fields = entries.map(([key, child]) => {
          const address = memberPath(here, key);
          requireAt(key.trim().length > 0, address, "expected a nonblank layer name");
          const nested = [...scope, key];
          const node = read(child, address, depth + 1, nested);
          const name = JSON.stringify(nested);
          names.set(name, names.has(name) ? null : { node, path: address });
          return [key, node] as const;
        });
        return { layer: Object.fromEntries(fields) };
      }
      requireAt(Array.isArray(list) && list.length > 0, path + "." + op, "expected a nonempty array");
      const children = list.map((child: unknown, i) =>
        read(child, memberPath(path + "." + op, i), depth + 1, scope),
      );
      return op === "sequence" ? { sequence: children } : { layer: children };
    }
    if (Object.hasOwn(input, "rotate")) {
      fields(input, path, "rotate", "of");
      return { rotate: tick(input.rotate, path + ".rotate"), of: child("of") };
    }
    if (Object.hasOwn(input, "repeat")) {
      fields(input, path, "repeat", "of");
      const repeat = positive(input.repeat, path + ".repeat");
      const of = child("of");
      return { repeat, of };
    }
    if (Object.hasOwn(input, "rest")) {
      fields(input, path, "rest");
      return { rest: positive(input.rest, path + ".rest") };
    }
    const extent = positive(input.extent, path + ".extent");
    if (Object.hasOwn(input, "trigger")) {
      fields(input, path, "extent", "trigger");
      requireAt(input.trigger === true, path + ".trigger", "expected true");
      return { extent, trigger: true };
    }
    fields(input, path, "extent", "value");
    return { extent, value: value(input.value, path + ".value") };
  }
  const expression = read(JSON.parse(text), "$", 0, []);
  return { expression, resolve };
}
