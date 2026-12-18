import { inputs } from "./garden.js";
import { groupNames, instruments } from "./score.js";

// A folder is a projection of real uses. It never enters the song data.
function folder(key, name, children) {
  const members = children.flatMap((child) => child.members ?? [child.id]);
  return { id: "@" + key, folder: true, name, children, members };
}
function groupBy(entries, key) {
  const buckets = new Map();
  for (const entry of entries) {
    const value = key(entry);
    if (!buckets.has(value)) buckets.set(value, []);
    buckets.get(value).push(entry);
  }
  return buckets;
}
function divide(items, prefix, kind) {
  if (items.length <= 5) return items;
  // Partition the extent when there are more sections than can fit.
  const blocks = [];
  const width = Math.ceil(items.length / Math.min(4, Math.ceil(items.length / 4)));
  for (let i = 0; i < items.length; i += width) {
    const batch = items.slice(i, i + width),
      key = prefix + i;
    blocks.push(
      batch.length === 1
        ? batch[0]
        : folder(key, kind + " " + (i + 1) + "–" + (i + batch.length), divide(batch, key + "-", kind)),
    );
  }
  return blocks;
}
function ensemble(items, model, prefix) {
  if (items.length <= 5) return items;
  const groups = groupBy(items, (e) => Math.floor(model.table.get(e.id).n.voice / 3));
  if (groups.size === 1) return divide(items, prefix, "Parts");
  return [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([g, batch]) =>
      batch.length === 1
        ? batch[0]
        : folder(prefix + g, groupNames[g], divide(batch, prefix + g + "-", "Parts")),
    );
}
function parts(items, model, side) {
  if (items.length <= 5) return items;
  const sections = groupBy(items, (e) => model.table.get(e.id).s.id);
  if (sections.size === 1) return ensemble(items, model, side);
  const entries = [];
  for (const s of model.sections) {
    const group = sections.get(s.id);
    if (!group) continue;
    const id = side + s.id;
    entries.push(group.length === 1 ? group[0] : folder(id, s.name, ensemble(group, model, id + ":")));
  }
  return divide(entries, side + "span", "Sections");
}

export function relatives(data, view) {
  const node = data.nodes.find((n) => n.id === view);
  const before = new Set(inputs(node)),
    after = new Set();
  for (let i = data.nodes.length - 1; i >= 0; i--) {
    const n = data.nodes[i];
    if (before.has(n.id)) {
      for (const id of inputs(n)) before.add(id);
    }
  }
  for (const n of data.nodes) if (inputs(n).some((id) => id === view || after.has(id))) after.add(n.id);
  return { before, after };
}
export function neighborhood(data, model, view, tracing, pins = []) {
  const main = model.table.get(view);
  const left = [],
    right = [],
    seen = new Set([view]);
  function add(list, id, caption) {
    if (seen.has(id)) return;
    seen.add(id);
    list.push({ id, caption });
  }
  function use(list, id) {
    const { s, n } = model.table.get(id);
    const instrument = instruments[n.voice].name;
    add(list, id, (main && s.id !== main.s.id ? s.name.slice(0, 11) + " · " : "") + instrument);
  }
  if (main && tracing) {
    const { before, after } = relatives(data, view);
    for (const id of before) use(left, id);
    for (const id of after) use(right, id);
    return { left: parts(left, model, "in"), right: parts(right, model, "out") };
  }
  if (model.spans.get(view)?.children) {
    const sections = model.spans.get(view).children.map((s) => ({
      id: s.id,
      caption:
        s.bars +
        (s.bars === 1 ? " bar" : " bars") +
        (s.children ? " · Passage" : " · " + s.parts.length + " parts"),
    }));
    if (view !== "root") {
      return { left, right: divide(sections, "visits", "Sections") };
    }
    const half = Math.ceil(sections.length / 2);
    return {
      right: divide(sections.slice(0, half), "early", "Sections"),
      left: divide(sections.slice(half), "late", "Sections").reverse(),
    };
  }
  for (const id of pins) {
    if (model.table.has(id) && model.table.get(id).s.id !== view) add(left, id, "◆ Pinned");
  }
  const section = main?.s ?? model.spans.get(view);
  if (main) {
    for (const id of inputs(main.n)) use(left, id);
    for (const n of data.nodes.slice().reverse()) {
      if (inputs(n).includes(view)) {
        const owner = model.table.get(n.id).s;
        add(
          right,
          n.id,
          "↳ " + n.input.mode + " · " + (owner === section ? instruments[n.voice].name : owner.name),
        );
      }
    }
  }
  for (const id of section.parts) use(right, id);
  return { left: divide(left, "context", "Context"), right: parts(right, model, "local") };
}

export function descend(tree, path) {
  let list = tree;
  const parents = [];
  for (const id of path) {
    const branch = list.find((n) => n.folder && n.id === id);
    if (!branch) break;
    parents.push(branch);
    list = branch.children;
  }
  return { list, parents };
}
export function pathTo(tree, id) {
  const path = [];
  while (true) {
    const branch = tree.find((n) => n.members?.includes(id));
    if (!branch) return path;
    path.push(branch.id);
    tree = branch.children;
  }
}
