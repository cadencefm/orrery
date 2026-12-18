import { clamp, dist, TAU } from "./bend.js";
import { mod } from "./score.js";

// Corners keep their roles. A passage occupies the section corner until
// the musician enters a specific part. A held part can outlive that visit.
export function contextMoons(model, view, held, previous, w, h) {
  const part = model.table.get(view);
  const score = model.spans.get("root");
  if (!score.bars) return [];
  const here = part?.s.id ?? view;
  const parent = model.parent.get(here);
  const scope = part ? here : parent !== "root" ? parent : null;
  const keep = model.table.has(held) ? held : !part && model.table.has(previous) ? previous : null;
  const sound = part?.n.id ?? keep;
  const r = clamp(Math.min(w * 0.049, h * 0.063), 26, 68);
  const x = r + clamp(w * 0.026, 14, 45);
  const top = 86 + r,
    bottom = h - 65 - r;
  const list = [];
  function add(role, id, x, y) {
    if (id) list.push({ role, id, x, y, r, corner: true });
  }
  if (view !== "root") add("Score", "root", x, top);
  if (scope) add(part ? "Section" : "Passage", scope, w - x, top);
  if (keep) add(keep === held ? "Pinned" : "Return", keep, x, bottom);
  if (sound) add("Sound", sound, w - x, bottom);
  return list;
}
export function moonAt(list, model, p) {
  for (const o of list) {
    const d = dist(p, o);
    if (d > o.r + 8) continue;
    const t = mod(Math.atan2(p.x - o.x, o.y - p.y) / TAU, 1);
    const span = model.spans.get(o.id);
    if (span && d > o.r * 0.4) {
      const bar = span.start + Math.floor(t * span.bars);
      const child = span.children?.find((s) => s.start <= bar && bar < s.end);
      return { ...o, target: child?.id ?? o.id, bar };
    }
    return o;
  }
}
