// Score events occupy the entire time of their children. Section order determines
// playback. These brackets group consecutive events without scheduling them twice.
export function sequences(d, sections) {
  const spans = new Map(sections.map((s) => [s.id, s]));
  const parent = new Map();
  const groups = d.groups ?? [];
  if (!Array.isArray(groups) || groups.length > 128) throw Error("Too many passages");
  for (const g of groups) {
    if (
      !/^g\d+$/.test(g.id) ||
      spans.has(g.id) ||
      typeof g.name !== "string" ||
      !g.name.trim() ||
      g.name.length > 80 ||
      !Array.isArray(g.children) ||
      !g.children.length
    ) {
      throw Error("Invalid passage");
    }
    spans.set(g.id, { id: g.id, name: g.name, children: [] });
    for (const id of g.children) {
      if (parent.has(id)) throw Error("Each visit needs its own place in the score");
      parent.set(id, g.id);
    }
  }
  function settle(id, path = new Set()) {
    const span = spans.get(id);
    if (!span || path.has(id)) throw Error("Broken passage");
    if (span.start !== undefined) return span;
    path.add(id);
    const members = groups.find((g) => g.id === id).children;
    span.children = members.map((child) => settle(child, path));
    path.delete(id);
    span.start = span.children[0].start;
    let end = span.start;
    for (const child of span.children) {
      if (child.start !== end) throw Error("Keep a passage together");
      end = child.end;
    }
    span.end = end;
    span.bars = end - span.start;
    return span;
  }
  for (const g of groups) settle(g.id);
  const children = [...spans.values()].filter((s) => !parent.has(s.id)).sort((a, b) => a.start - b.start);
  for (const s of children) parent.set(s.id, "root");
  const bars = sections.at(-1)?.end ?? 0;
  spans.set("root", { id: "root", name: d.name, children, start: 0, end: bars, bars });
  return { spans, parent };
}

function substitute(d, parent, id, ids) {
  if (parent === "root") return;
  const list = d.groups.find((g) => g.id === parent).children;
  list.splice(list.indexOf(id), 1, ...ids);
}

export function wrap(d, model, owner, first, count) {
  const span = model.spans.get(owner);
  const chosen = span.children.slice(first, first + count);
  if (!chosen.length || chosen.length !== count) throw Error("Choose consecutive sections");
  if (chosen.length === 1 && chosen[0].children) return chosen[0].id;
  d.groups ??= [];
  const groups = d.groups;
  const id = "g" + ++d.serial;
  if (owner !== "root") groups.find((g) => g.id === owner).children.splice(first, count, id);
  groups.push({ id, name: "Passage " + (groups.length + 1), children: chosen.map((c) => c.id) });
  return id;
}

export function ungroup(d, model, id) {
  const g = d.groups.find((g) => g.id === id);
  substitute(d, model.parent.get(id), id, g.children);
  d.groups = d.groups.filter((x) => x !== g);
}

export function forget(d, model, id) {
  const parent = model.parent.get(id);
  if (parent === "root") return;
  if (model.spans.get(parent).children.length === 1) {
    d.groups = d.groups.filter((g) => g.id !== parent);
    forget(d, model, parent);
  } else substitute(d, parent, id, []);
}

export function moveSpan(d, model, id, delta) {
  const owner = model.parent.get(id);
  const siblings = model.spans.get(owner).children;
  const from = siblings.findIndex((c) => c.id === id),
    to = from + delta;
  if (!siblings[to]) return;
  const first = siblings[Math.min(from, to)],
    second = siblings[Math.max(from, to)];
  const leaves = (span) => model.sections.filter((s) => s.start >= span.start && s.end <= span.end);
  const at = model.sections.findIndex((s) => s.start === first.start);
  const n = leaves(first).length,
    m = leaves(second).length;
  const left = d.sections.splice(at, n);
  d.sections.splice(at + m, 0, ...left);
  if (owner !== "root") {
    const list = d.groups.find((g) => g.id === owner).children;
    list.splice(to, 0, list.splice(from, 1)[0]);
  }
}

// Time is measured in children on a score, in bars on a section and in steps
// on a part. Only a looping phrase can borrow across the downbeat.
export function interval(model, id) {
  const part = model.table.get(id);
  const span = model.spans.get(id);
  const children = span?.children;
  const length = part?.length ?? children?.length ?? span.bars;
  const unit = part ? "step" : children ? "section" : "bar";
  const edge = (i) =>
    children ? (i >= length ? 1 : (children[i].start - span.start) / span.bars) : i / length;
  function index(t) {
    if (!children) return Math.max(0, Math.min(length - 1, Math.floor(t * length)));
    const i = children.findIndex((_, i) => t < edge(i + 1));
    return i < 0 ? length - 1 : i;
  }
  function range({ start, count }, amount) {
    const shift = part ? ((amount - 1) * 0.5) / length : 0;
    return [edge(start) + shift, edge(start + count) + shift];
  }
  function handles(input, amount) {
    if (!part || !input || input.mode === "link" || input.count > length) return null;
    if (amount !== 0 && (amount !== 1 || input.start + input.count > length)) return null;
    return range(input, amount);
  }
  // Orbit sectors straddle each onset. Straightened cells start at their onset.
  function at(t, amount) {
    if (!part || amount) return index(t);
    const k = Math.round(t * length);
    return ((k % length) + length) % length;
  }
  function sweep(anchor, origin, turn) {
    if (!part) return index(origin + turn) - anchor;
    return Math.round((origin + turn) * length) - Math.round(origin * length);
  }
  return { length, unit, edge, index, range, handles, at, sweep };
}
