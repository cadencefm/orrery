import { compileInstrument } from "./compiled/instrument.js";
import { activeParts, clamp, dynamics, form, instruments, key, local, mod, piece } from "./score.js";
import { sequences } from "./sequences.js";

const hits = new Map([
  [0, 36],
  [1, 50],
  [2, 42],
  [5, 53],
]);
export const drums = (i) => hits.has(i);
export const drumHit = (i, velocity = 0.76) => note(hits.get(i), velocity, 1);
export const note = (p, v = 0.76, len = 1.4) => ({ notes: [p], velocity: v, len });
export const modes = ["slice", "reverse", "weave", "stack", "chain", "meet", "link"];
export function blank() {
  return { name: "Untitled", bpm: 112, sections: [], nodes: [], serial: 0 };
}
export function section(d, name = "Section " + (d.sections.length + 1), bars = 2) {
  const s = { id: "s" + ++d.serial, name, bars, parts: [] };
  d.sections.push(s);
  return s;
}
export function make(d, s, voice = 9, length = 16, name) {
  const n = {
    id: "p" + ++d.serial,
    voice,
    length,
    name: name ?? instruments[voice].name + " " + (d.nodes.length + 1),
    notes: {},
    phase: 0,
    level: 0.76,
    mute: false,
  };
  d.nodes.push(n);
  s.parts.push(n.id);
  return n;
}
export function tidelines() {
  const d = blank(),
    t = piece(),
    original = new Map();
  d.name = "Tidelines";
  for (const v of form) {
    const s = section(d, v.name, v.bars);
    for (const i of activeParts(v)) {
      const id = v.patterns[i],
        p = t.patterns[id],
        source = original.get(id);
      const n = make(d, s, i, p.length, p.name);
      n.accents = Array.from({ length: s.bars * 16 }, (_, step) => dynamics(v, i, step));
      if (source) n.input = { a: source.id, mode: "link", start: 0, count: p.length };
      else {
        original.set(id, n);
        n.notes = structuredClone(p.notes);
      }
      Object.assign(n.notes, structuredClone(local(t, v, i)));
      n.phase = t.phases[key(v, i)] ?? 0;
      n.level = v.gains[i];
    }
  }
  return d;
}
export const find = (d, id) => d.nodes.find((n) => n.id === id);
export const home = (d, id) => d.sections.find((s) => s.id === id || s.parts.includes(id));
export const inputs = (n) => (n?.input ? [n.input.a, ...(n.input.b ? [n.input.b] : [])] : []);
export const childIds = (d, id) => d.nodes.filter((n) => inputs(n).includes(id)).map((n) => n.id);
export function cut(anchor, by, length) {
  const delta = clamp(by, 1 - length, length - 1);
  return { start: mod(anchor + Math.min(0, delta), length), count: 1 + Math.abs(delta) };
}
export function recipe(a, range, mode = "slice", b = null) {
  const input = { a: a.id, mode, start: range.start, count: range.count };
  if (b && ["weave", "stack", "chain", "meet"].includes(mode)) input.b = b.id;
  return input;
}
export function derive(d, s, input, voice, shift = 0) {
  const src = find(d, input.a);
  const n = make(
    d,
    s,
    voice ?? src.voice,
    input.count,
    input.mode === "link"
      ? src.name
      : input.mode[0].toUpperCase() + input.mode.slice(1) + " " + (d.nodes.length + 1),
  );
  if (src.instrument && voice === undefined) n.instrument = src.instrument;
  n.input = input;
  n.shift = shift;
  return n;
}
export function duplicate(d, s) {
  const v = section(d, s.name.slice(0, 65) + " II", s.bars);
  for (const id of s.parts) {
    const n = find(d, id),
      copy = derive(d, v, recipe(n, { start: 0, count: n.length }, "link"));
    copy.level = n.level;
    copy.entry = n.entry ?? 0;
    copy.mute = n.mute;
    if (n.accents) copy.accents = n.accents.slice();
  }
  return v;
}
export function remove(d, id) {
  const s = home(d, id);
  const victims = new Set(s.id === id ? s.parts : [id]);
  if (d.nodes.some((n) => !victims.has(n.id) && inputs(n).some((i) => victims.has(i)))) {
    throw Error("Still in use · detach the linked children first");
  }
  if (s.id === id) d.sections = d.sections.filter((q) => q !== s);
  else s.parts = s.parts.filter((p) => p !== id);
  d.nodes = d.nodes.filter((n) => !victims.has(n.id));
}
export function detach(n, resolved) {
  n.notes = Object.fromEntries(resolved.slots.flatMap((h, i) => (h ? [[i, structuredClone(h)]] : [])));
  delete n.input;
  delete n.shift;
  n.length = resolved.length;
  n.phase = 0;
}
const requireValue = (ok) => {
  if (!ok) throw Error("Invalid score or missing input");
};
const integer = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;
const validName = (v) => typeof v === "string" && v.length > 0 && v.length <= 80;
function validEvent(v) {
  return (
    v === null ||
    (Array.isArray(v?.notes) &&
      v.notes.length > 0 &&
      v.notes.length <= 8 &&
      v.notes.every((m) => integer(m, 0, 127)) &&
      (v.velocities === undefined ||
        (Array.isArray(v.velocities) &&
          v.velocities.length === v.notes.length &&
          v.velocities.every((w) => w === null || (Number.isFinite(w) && w > 0 && w <= 1)))) &&
      Number.isFinite(v.velocity) &&
      v.velocity > 0 &&
      v.velocity <= 1 &&
      Number.isFinite(v.len) &&
      v.len > 0 &&
      v.len <= 64)
  );
}
function combine(mode, x, y) {
  if (mode === "meet") return y ? x : null;
  if (mode === "weave") return x ?? y;
  if (mode === "stack") {
    if (!x || !y) return x ?? y;
    const notes = [...new Set([...x.notes, ...y.notes])].slice(0, 8);
    const velocities = notes.map(
      (p) => x.velocities?.[x.notes.indexOf(p)] ?? y.velocities?.[y.notes.indexOf(p)] ?? null,
    );
    return {
      notes,
      ...(velocities.some((v) => v !== null) ? { velocities } : {}),
      len: Math.max(x.len, y.len),
      velocity: Math.max(x.velocity, y.velocity),
    };
  }
  return x;
}
// Derivations borrow the audible ordering including rotations and local edits.
// A use hears its source independently of the source's mixer state.
export function resolve(n, table) {
  const spec = n.input,
    a = spec && table.get(spec.a),
    b = spec?.b && table.get(spec.b);
  let length = n.length;
  if (spec) {
    requireValue(
      a && modes.includes(spec.mode) && integer(spec.start, 0, 127) && integer(spec.count, 1, 128),
    );
    if (["stack", "weave", "chain", "meet"].includes(spec.mode)) requireValue(b);
    length = spec.mode === "link" ? a.length : spec.count + (spec.mode === "chain" ? b.length : 0);
  }
  requireValue(integer(length, 1, 128));
  const inherited = [],
    slots = [],
    origins = [];
  for (let j = 0; j < length; j++) {
    let value = null;
    const edges = [];
    if (spec) {
      if (spec.mode === "chain" && j >= spec.count) {
        value = b.slots[j - spec.count];
        edges.push({ id: spec.b, step: j - spec.count });
      } else {
        const idx =
          spec.mode === "link" ? j : spec.start + (spec.mode === "reverse" ? spec.count - 1 - j : j);
        edges.push({ id: spec.a, step: mod(idx, a.length) });
        if (b && spec.mode !== "chain" && (spec.mode !== "weave" || !a.slots[mod(idx, a.length)])) {
          edges.push({ id: spec.b, step: j % b.length });
        }
        value = combine(spec.mode, a.slots[mod(idx, a.length)], b?.slots[j % b.length]);
      }
      if (value && n.shift) value = { ...value, notes: value.notes.map((m) => clamp(m + n.shift, 0, 127)) };
    }
    inherited.push(value);
    origins.push(Object.hasOwn(n.notes, j) ? [] : edges);
    slots.push(Object.hasOwn(n.notes, j) ? n.notes[j] : value);
  }
  const rotate = (arr) => arr.map((_, i) => arr[mod(i - n.phase, length)]);
  return { n, length, slots: rotate(slots), inherited: rotate(inherited), origins: rotate(origins) };
}
// Visit time is measured in sixteenths. A pitch can be held across several
// ticks while the strike input cycles independently.
export function stepAt(item, tick) {
  const elapsed = tick + (item.n.entry ?? 0);
  return mod(elapsed / (item.patch?.stretch ?? 1), item.length);
}
export function strikeAt(item, tick) {
  const clock = item.patch?.clock;
  if (clock && !clock[mod(tick + (item.n.entry ?? 0), clock.length)]) return null;
  return item.slots[Math.floor(stepAt(item, tick))];
}
export function compile(d) {
  requireValue(
    validName(d.name) &&
      integer(d.bpm, 40, 200) &&
      integer(d.serial, 0, 1e9) &&
      Array.isArray(d.nodes) &&
      Array.isArray(d.sections) &&
      d.nodes.length <= 256 &&
      d.sections.length <= 64,
  );
  const table = new Map(),
    mix = {},
    used = new Set();
  for (const n of d.nodes) {
    if (n.accents) {
      requireValue(
        Array.isArray(n.accents) &&
          n.accents.length <= 512 &&
          n.accents.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
      );
    }
    requireValue(
      /^p\d+$/.test(n.id) &&
        !table.has(n.id) &&
        validName(n.name) &&
        integer(n.entry ?? 0, 0, 1000000000) &&
        integer(n.phase, -10000, 10000) &&
        integer(n.voice, 0, instruments.length - 1) &&
        integer(n.shift ?? 0, -36, 36) &&
        Number.isFinite(n.level) &&
        n.level >= 0 &&
        n.level <= 1.5 &&
        Object.keys(n.notes).every((k) => integer(+k, 0, 127) && validEvent(n.notes[k])),
    );
    const resolved = resolve(n, table);
    table.set(n.id, resolved);
    mix[n.id] = { ...instruments[n.voice], level: instruments[n.voice].level * n.level };
    if (n.instrument !== undefined) {
      const { patch, knobs } = compileInstrument(n.instrument, resolved.slots);
      resolved.patch = patch;
      resolved.knobs = knobs;
      Object.assign(mix[n.id], { patch, name: patch.name, send: patch.delay, room: patch.room });
    }
  }
  const bars = [],
    sections = [];
  for (const s of d.sections) {
    requireValue(
      /^s\d+$/.test(s.id) &&
        !used.has(s.id) &&
        validName(s.name) &&
        integer(s.bars, 1, 32) &&
        Array.isArray(s.parts),
    );
    used.add(s.id);
    const start = bars.length;
    for (let j = 0; j < s.bars; j++) bars.push([]);
    for (const id of s.parts) {
      const item = table.get(id);
      requireValue(item && !used.has(id));
      used.add(id);
      item.start = start;
      item.end = start + s.bars;
      item.s = s;
      for (let tick = 0; tick < s.bars * 16; tick++) {
        const step = Math.floor(stepAt(item, tick)),
          h = strikeAt(item, tick);
        const volume = item.n.accents?.[tick] ?? 1;
        if (h && volume) {
          bars[start + Math.floor(tick / 16)].push({
            ...h,
            i: id,
            step,
            t: (tick % 16) / 16,
            len: h.len / 16,
            velocity: h.velocity * volume,
            ...(h.velocities
              ? { velocities: h.velocities.map((v) => (v === null ? null : v * volume)) }
              : {}),
          });
        }
      }
    }
    sections.push({ ...s, start, end: start + s.bars });
  }
  requireValue(used.size === d.nodes.length + d.sections.length);
  for (const bar of bars) bar.sort((a, b) => a.t - b.t);
  if (!bars.length) bars.push([]);
  return { table, sections, bars, bpm: d.bpm, mix, ...sequences(d, sections) };
}
export function editSlot(item, step, value) {
  const k = mod(step - item.n.phase, item.length);
  if (value === undefined || (!item.n.input && value === null)) delete item.n.notes[k];
  else item.n.notes[k] = value;
}

// A trace includes the time address at each edge, including empty steps that
// matter to a mask. Edits stop inheritance for that slot alone.
export function traceStep(model, id, step) {
  const marks = new Map();
  function mark(k, i) {
    if (!marks.has(k)) marks.set(k, new Set());
    marks.get(k).add(i);
  }
  mark(id, step);
  const nodes = [...model.table.values()];
  for (const item of nodes.slice().reverse()) {
    const steps = marks.get(item.n.id);
    if (steps) {
      for (const t of steps) for (const edge of item.origins[t] ?? []) mark(edge.id, edge.step);
    }
  }
  // Follow only descendants of the held step; siblings sharing a distant
  // ancestor are outside this edit's scope.
  const outputs = new Map([[id, new Set([step])]]);
  for (const item of nodes) {
    for (const [i, edges] of item.origins.entries()) {
      if (edges.some((e) => outputs.get(e.id)?.has(e.step))) {
        mark(item.n.id, i);
        if (!outputs.has(item.n.id)) outputs.set(item.n.id, new Set());
        outputs.get(item.n.id).add(i);
      }
    }
  }
  return marks;
}

// Keep the unborrowed source intact for downstream links. The section's
// entrance into a cycle is independent of that cycle's own phase.
export function pullBars(d, model, id, start, count) {
  const s = home(d, id);
  const end = start + count,
    total = s.bars;
  if (start < 0 || end > total || count < 1) throw Error("Choose bars inside the section");
  const index = d.sections.indexOf(s);
  const parent = model.parent.get(id);
  const children = [];
  const name = s.name;
  function excerpt(first, bars, label) {
    const out = section(d, label, bars);
    for (const pid of s.parts) {
      const a = model.table.get(pid),
        src = a.n;
      const entry = (src.entry ?? 0) + first * 16;
      const offset = mod(entry, a.length);
      const length = bars <= 8 ? bars * 16 : a.length;
      const n = a.patch
        ? derive(d, out, recipe(src, { start: 0, count: a.length }, "link"))
        : derive(d, out, recipe(src, { start: offset, count: length }));
      if (a.patch) n.entry = entry;
      n.name = src.name;
      n.mute = src.mute;
      n.level = src.level;
      if (src.accents) n.accents = src.accents.slice(first * 16, (first + bars) * 16);
    }
    return out;
  }
  const caption = count === 1 ? "Bar " + (start + 1) : "Bars " + (start + 1) + "–" + end;
  const full = count === total;
  const chosen = full ? s : excerpt(start, count, caption);
  if (start) children.push(s);
  children.push(chosen);
  if (end < total) children.push(start ? excerpt(end, total - end, "After") : s);
  if (!full) {
    s.bars = start || total - end;
    s.name = start ? "Before" : "After";
    if (!start) {
      for (const pid of s.parts) {
        const a = model.table.get(pid);
        const entry = (a.n.entry ?? 0) + end * 16;
        a.n.entry = a.patch ? entry : mod(entry, a.length);
        if (a.n.accents) a.n.accents = a.n.accents.slice(end * 16);
      }
    }
  } else s.name = caption;
  d.sections.splice(d.sections.length - (children.length - 1), children.length - 1);
  d.sections.splice(index, 1, ...children);
  const group = { id: "g" + ++d.serial, name, children: children.map((c) => c.id) };
  d.groups ??= [];
  d.groups.push(group);
  if (parent !== "root") {
    const list = d.groups.find((g) => g.id === parent).children;
    list[list.indexOf(id)] = group.id;
  }
  return { group: group.id, chosen: chosen.id };
}

// A repeat has its own visits and local overrides, including nested passages.
// Every leaf borrows from the corresponding original part.
export function reprise(d, span) {
  if (!span.children) return duplicate(d, home(d, span.id));
  const children = span.children.map((s) => reprise(d, s).id);
  const copy = { id: "g" + ++d.serial, name: span.name.slice(0, 70) + " II", children };
  d.groups ??= [];
  d.groups.push(copy);
  return copy;
}
