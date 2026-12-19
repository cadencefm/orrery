import {
  type Binary,
  type Binding,
  type Cell,
  type Hit,
  parseBinding,
  printCell,
  type Range,
  type Step,
  spelling,
} from "./phrase.ts";

const modes = { mask: "meet", prefer: "weave", stack: "stack", chain: "chain" } as const;
type Input = {
  a: string;
  mode: "link" | "slice" | "reverse" | (typeof modes)[Binary];
  start: number;
  count: number;
  b?: string;
};
type Material = {
  length: number;
  notes: Record<number, Hit | null>;
  phase: number;
  input?: Input;
  shift?: number;
};
type Part = Material & { id: string; source?: string };
type Project = { nodes: Part[] };
type StoredPart = Part | { id: string; source: string };
type Label = { id: string; length: number };

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw Error(message);
  return value;
}
function resolve(binding: Binding, scope: Map<string, Label>): Material {
  const use = (name: string) => required(scope.get(name), "Define " + name + " before " + binding.name.text);
  const { base, steps } = binding;
  const notes: Material["notes"] = {};
  let i = 0;
  function next<K extends Step["op"]>(op: K) {
    if (steps[i]?.op !== op) return;
    return steps[i++] as Step & { op: K };
  }
  let length: number;
  let input: Input | undefined;
  let shift = 0;
  if (base.kind === "pattern") {
    length = base.cells.length;
    base.cells.forEach(({ value }, k) => {
      if (value) notes[k] = value;
    });
  } else {
    const source = use(base.token.text);
    const cut = next("cut");
    length = cut ? Number(cut.count.text) : source.length;
    input = {
      a: source.id,
      mode: cut ? "slice" : "link",
      start: cut ? Number(cut.offset.text) : 0,
      count: length,
    };
    if (next("reverse")) input.mode = "reverse";
    else {
      const binary = steps[i];
      if (binary && "other" in binary) {
        i++;
        const other = use(binary.other.text);
        input.mode = modes[binary.op];
        input.b = other.id;
        if (input.mode === "chain") length += other.length;
      }
    }
    shift = Number(next("transpose")?.amount.text ?? 0);
  }
  if (length > 128) throw Error("At most 128 steps in a part");
  while (steps[i]?.op === "set") {
    const change = next("set");
    if (!change || !input) throw Error("Change the note directly in the pattern");
    const index = Number(change.index.text);
    if (Object.hasOwn(notes, index)) throw Error("Duplicate local step " + index);
    notes[index] = change.cell.value;
  }
  const phase = Number(next("rotate")?.amount.text ?? 0);
  if (i !== steps.length)
    throw Error("Use cut, one transform, transpose, local edits and rotation in that order");
  return { notes, length, phase, ...(input ? { input, shift } : {}) };
}
function symbol(n: Part) {
  return n.source === undefined ? n.id : parseBinding(n.source).name.text;
}
function declare(scope: Map<string, Label>, name: string, id: string, length: number) {
  if (scope.has(name) || (/^p\d+$/.test(name) && id !== name))
    throw Error("Choose a different name for " + name);
  scope.set(name, { id, length });
}
function materialize(node: StoredPart, b: Binding, scope: Map<string, Label>): Part {
  const next = resolve(b, scope);
  declare(scope, b.name.text, node.id, next.length);
  const part = Object.assign({ ...node }, next);
  if (!next.input) {
    delete part.input;
    delete part.shift;
  }
  return part;
}
// Bindings are ordered by definition, independently of the order of section visits.
export function readProject<T extends { nodes: StoredPart[] }>(data: T) {
  if (!Array.isArray(data?.nodes) || data.nodes.length > 256) throw Error("Invalid project");
  const scope = new Map<string, Label>();
  const nodes = data.nodes.map((n) => {
    if (n.source === undefined && "length" in n) {
      declare(scope, n.id, n.id, n.length);
      return n;
    }
    if (typeof n.source !== "string") throw Error("Expected a part definition");
    return materialize(n, parseBinding(n.source), scope);
  });
  return { ...data, nodes };
}
export function editBinding(project: Project, id: string, source: string) {
  const scope = new Map<string, Label>();
  const binding = parseBinding(source);
  for (const [index, n] of project.nodes.entries()) {
    if (n.id === id) {
      if (project.nodes.some((p) => p !== n && symbol(p) === binding.name.text))
        throw Error("Name already in use");
      project.nodes[index] = materialize({ ...n, source }, binding, scope);
      return;
    }
    declare(scope, symbol(n), n.id, n.length);
  }
  throw Error("Unknown part");
}
type Change = Range & { text: string };
function apply(source: string, changes: Change[]) {
  for (const c of changes.sort((a, b) => b.start - a.start))
    source = source.slice(0, c.start) + c.text + source.slice(c.end);
  return source;
}
function same(cell: Cell, hit: Hit | null) {
  return printCell(cell.value) === printCell(hit);
}
function pattern(node: Part) {
  const cells = Array.from(
    { length: node.length },
    (_, i) => (i && i % 8 === 0 ? "| " : "") + printCell(node.notes[i] ?? null),
  );
  return "[" + cells.join(" ") + "]";
}
function print(node: Part, nameOf: (id: string) => string) {
  const input = node.input;
  let expr: string;
  if (input) {
    expr = nameOf(input.a);
    if (input.mode !== "link") expr += " | cut " + input.start + " " + input.count;
    if (input.mode === "reverse") expr += " | reverse";
    if (input.b) {
      const op = Object.entries(modes).find(([, mode]) => mode === input.mode)?.[0];
      expr += " | " + required(op, "Invalid combination") + " " + nameOf(input.b);
    }
    if (node.shift) expr += " | transpose " + node.shift;
    for (const [k, value] of Object.entries(node.notes)) expr += " | set " + k + " " + printCell(value);
  } else expr = pattern(node);
  if (node.phase) expr += " | rotate " + node.phase;
  return symbol(node) + " = " + expr;
}

// Preserve lexical trivia and enharmonic spellings when patching a gesture.
function write(node: Part, nameOf: (id: string) => string) {
  const source = node.source;
  if (source === undefined) return print(node, nameOf);
  const { base, steps, name } = parseBinding(source);
  const edits: Change[] = [];
  function change(r: Range, text: string) {
    edits.push({ ...r, text });
  }
  function writeCell(cell: Cell, hit: Hit | null) {
    if (same(cell, hit)) return;
    const old = cell.value;
    if (
      !old ||
      !hit ||
      !cell.tones ||
      cell.tones.length !== hit.notes.length ||
      old.velocity !== hit.velocity ||
      old.len !== hit.len
    ) {
      change(cell, printCell(hit));
      return;
    }
    for (const [i, tone] of cell.tones.entries()) {
      const next = hit.notes[i];
      if (next !== undefined && next !== old.notes[i]) change(tone.pitch, spelling(next));
      const velocity = hit.velocities?.[i] ?? null;
      if (velocity !== (old.velocities?.[i] ?? null))
        change({ start: tone.pitch.end, end: tone.end }, velocity === null ? "" : "@" + velocity);
    }
  }
  const input = node.input;
  if (base.kind === "pattern" && !input) {
    if (base.cells.length !== node.length) change(base, pattern(node));
    else
      base.cells.forEach((cell, k) => {
        const value = node.notes[k] ?? null;
        writeCell(cell, value);
      });
  } else if (base.kind === "use" && input) {
    change(base.token, nameOf(input.a));
    const cut = steps.find((s) => s.op === "cut");
    if (cut?.op === "cut") {
      if (+cut.offset.text !== input.start) change(cut.offset, String(input.start));
      if (+cut.count.text !== input.count) change(cut.count, String(input.count));
    } else if (input.mode !== "link") {
      change({ start: base.token.end, end: base.token.end }, " | cut " + input.start + " " + input.count);
    }
    for (const stage of steps) if ("other" in stage && input.b) change(stage.other, nameOf(input.b));
  } else {
    // Detaching replaces the entire derivation with the audible phrase.
    const start = base.kind === "pattern" ? base.start : base.token.start;
    const end = steps.at(-1)?.end ?? (base.kind === "pattern" ? base.end : base.token.end);
    return source.slice(0, start) + print(node, nameOf).slice(name.text.length + 3) + source.slice(end);
  }
  const extras = new Map(Object.entries(node.notes));
  const phase = steps.find((s) => s.op === "rotate");
  const shift = steps.find((s) => s.op === "transpose");
  for (const s of steps) {
    if (s.op === "rotate" || s.op === "transpose") {
      const value = s.op === "rotate" ? node.phase : (node.shift ?? 0);
      if (+s.amount.text !== value) change(s.amount, String(value));
    } else if (s.op === "set") {
      const key = String(+s.index.text),
        hit = extras.get(key);
      if (hit === undefined) change(s, "");
      else writeCell(s.cell, hit);
      extras.delete(key);
    }
  }
  const start = base.kind === "pattern" ? base.end : base.token.end;
  function insert(at: number, text: string) {
    change({ start: at, end: at }, text);
  }
  const end = steps.at(-1)?.end ?? start;
  // Insert later operations first when several additions share the same boundary.
  if (!phase && node.phase) insert(end, " | rotate " + node.phase);
  if (input) {
    const before = phase?.start ?? end;
    const added = Array.from(extras, ([i, value]) => "| set " + i + " " + printCell(value));
    if (added.length) insert(before, phase ? added.join(" ") + " " : " " + added.join(" "));
    if (!shift && node.shift) {
      const after = steps.find((s) => s.op === "set" || s.op === "rotate");
      insert(after?.start ?? end, after ? "| transpose " + node.shift + " " : " | transpose " + node.shift);
    }
  }
  return apply(source, edits);
}
export function definition(project: Project, node: Part) {
  return write(node, (id) =>
    symbol(
      required(
        project.nodes.find((n) => n.id === id),
        "Missing phrase",
      ),
    ),
  );
}
// Capture a source-backed project without serializing the derived playback plan.
export function projectFile(project: Project) {
  return {
    ...project,
    nodes: project.nodes.map((n) => {
      if (n.source === undefined) return n;
      const { input, notes, shift, phase, length, ...meta } = n;
      return { ...meta, source: definition(project, n) };
    }),
  };
}
export function bindDerived(project: Project, n: Part) {
  if (project.nodes.some((x) => x.source !== undefined)) {
    const name = (n.input?.mode ?? "part") + project.nodes.length;
    const available = !project.nodes.some((other) => symbol(other) === name);
    const source = definition(project, n);
    n.source = available ? name + source.slice(n.id.length) : source;
  }
}
