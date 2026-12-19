import {
  arrange,
  backdrop,
  beside,
  branchWire,
  connection,
  curl,
  dial,
  draw,
  drawBranch,
  drawMoon,
  focusPhrase,
  gold,
  hues,
  mid,
  mint,
  noteZ,
  partPhase,
  radial,
  targetRing,
  tint,
  welcome,
} from "./art.js";
import { player } from "./audio.js";
import { clamp, dist, mix } from "./bend.js";
import { descend, neighborhood, pathTo } from "./branches.js";
import { closeup } from "./compiled/closeup.js";
import { bindDerived, definition, editBinding, projectFile, readProject } from "./compiled/document.js";
import { sourceLens } from "./compiled/lens.js";
import { zoomPath } from "./compiled/navigation.js";
import { radiusVelocity, setStrength, strength, velocityUnits } from "./compiled/rhythm.js";
import { Session } from "./compiled/session.js";
import { changeControl, controlTip, paintSignals, satellites, verticalLayout } from "./compiled/signals.js";
import { pointers } from "./compiled/touch.js";
import { tune } from "./compiled/voicing.js";
import { confluence } from "./confluence.js";
import {
  blank,
  compile,
  cut,
  derive,
  detach,
  drumHit,
  drums,
  duplicate,
  editSlot,
  home,
  inputs,
  make,
  note,
  pullBars,
  recipe,
  remove,
  reprise,
  resolve,
  section,
  stepAt,
  strikeAt,
  tidelines,
  traceStep,
} from "./garden.js";
import { contextMoons, moonAt } from "./moons.js";
import { action, radialMenu } from "./orbit-menu.js";
import { instruments, mod, pitchName } from "./score.js";
import { forget, interval, moveSpan, ungroup, wrap } from "./sequences.js";

let controls = [],
  instrumentMode = false;
let moons = [],
  previousPart = null;

const $ = (id) => document.getElementById(id),
  sky = $("sky"),
  ctx = sky.getContext("2d");
const touchDevice = matchMedia("(any-pointer: coarse)").matches || navigator.maxTouchPoints > 0;
document.body.classList.toggle("touch", touchDevice);
const args = new URLSearchParams(location.search);
const [seed, lumen] = await Promise.all(
  ["Crossings", "Lumen"].map(async (name) => readProject(await (await fetch("./" + name + ".json")).json())),
);
const study = args.has("trace") || args.has("deep");
async function exampleFile(name) {
  return readProject(await (await fetch("./" + name + ".json")).json());
}
const example = args.has("rhythm")
  ? await exampleFile("Pocket")
  : args.has("voicing")
    ? await exampleFile("Voicings")
    : args.has("lumen")
      ? structuredClone(lumen)
      : args.has("crossings")
        ? structuredClone(seed)
        : args.has("tidelines")
          ? tidelines()
          : args.has("blank")
            ? null
            : confluence(seed);
let arranged = args.has("all"),
  cells = [];
const store = "open-score.orrery.sketch";
let session = new Session(!example);
let storageWarning = "";
function open() {
  if (example) return example;
  try {
    const saved = localStorage.getItem(store);
    if (!saved) return blank();
    const d = readProject(JSON.parse(saved));
    compile(d);
    return d;
  } catch {
    storageWarning = "Cannot recover this sketch · Save a JSON copy";
    return blank();
  }
}
const emptyPath = () => ({ left: [], right: [] });
let paths = emptyPath(),
  held = study ? 1 : null,
  trail = [],
  dwell = null,
  locked = false;
let data = open(),
  model = compile(data),
  view = args.has("deep")
    ? "p50"
    : study
      ? "p8"
      : args.has("crossings") || args.has("lumen") || args.has("voicing") || args.has("rhythm")
        ? "p2"
        : "root",
  pos = model.table.get(view)?.start ?? 0,
  loop = null,
  solo = null;
let W,
  H,
  frame,
  geo,
  nodes = [],
  hover,
  drag,
  cursor = 0,
  selection,
  slicing = false,
  orbit,
  choice,
  transition,
  travel;
let tracing = study,
  just = null;
let toast = "",
  timer,
  previewTimer;
const stack = [],
  base = {},
  pins = [],
  places = {},
  sizes = {},
  bends = {};
const audio = player(
  (p) => {
    pos = p;
    wake();
  },
  () => {},
  say,
);
const item = () => model.table.get(view);
const sec = () => home(data, view);
const group = () => data.groups?.find((g) => g.id === view);
const scope = (id = view) => model.spans.get(model.table.get(id)?.s.id ?? id);
const ancestor = () => (item() ? sec().id : (model.parent.get(view) ?? "root"));
const axis = () => interval(model, view);
const exists = (id) => id === "root" || !!home(data, id) || !!data.groups?.some((g) => g.id === id);
const title = (id) => model.table.get(id)?.n.name ?? model.spans.get(id)?.name ?? data.name;
const range = () => selection ?? { start: 0, count: item().length };
function bounds() {
  const s = loop && model.spans.get(loop);
  return s ? { start: s.start, end: s.end } : null;
}
function publish() {
  audio.publish(
    { bpm: data.bpm, nodes: data.nodes.map((n) => ({ id: n.id, mute: solo ? solo !== n.id : n.mute })) },
    model,
    bounds(),
  );
  pos = audio.pos;
  wake();
}
function storeNow() {
  if (!session.sketch || storageWarning) return;
  try {
    localStorage.setItem(store, JSON.stringify(projectFile(data)));
  } catch {
    storageWarning = "Autosave unavailable · Save a JSON copy";
  }
}
function update() {
  if (!exists(view)) {
    view = "root";
    tracing = false;
  }
  if (!exists(solo)) solo = null;
  if (!exists(previousPart)) previousPart = null;
  for (let i = pins.length - 1; i >= 0; i--) if (!exists(pins[i])) pins.splice(i, 1);
  model = compile(data);
  if (loop && !model.spans.has(loop)) loop = null;
  publish();
}
function record(previous, focus = view, continuing = false) {
  session.record(previous, focus, continuing);
  storeNow();
  sync();
}
function edit(fn) {
  const prev = structuredClone(data),
    focus = view;
  try {
    fn();
    update();
    record(prev, focus);
    return true;
  } catch (e) {
    data = prev;
    view = focus;
    update();
    sync();
    say(e.message);
    return false;
  }
}
function undo(redo = false) {
  const entry = session.travel(data, view, redo);
  if (!entry) return;
  arranged = false;
  source.reset();
  data = entry.data;
  view = entry.focus;
  tracing = false;
  clear();
  update();
  storeNow();
  sync();
}
function play() {
  if (audio.playing) audio.stop();
  else if (data.nodes.length) audio.play();
  else say("Start a part to play");
  wake();
}
function cueBar(bar) {
  const range = bounds();
  if (range && (bar < range.start || bar >= range.end)) {
    loop = null;
    audio.setLoop(null);
    sync();
  }
  audio.play(bar);
  wake();
}
function cue(id = view) {
  cueBar(scope(id)?.start ?? 0);
}
function listen(hit, id = view) {
  if (hit) audio.single({ ...hit, i: id, step: cursor, len: hit.len / 16 });
}
function audition(a = item()) {
  const events = [];
  for (let k = 0; k < a.length * (a.patch?.stretch ?? 1); k++) {
    const hit = strikeAt(a, k);
    if (hit) events.push({ ...hit, i: a.n.id, step: Math.floor(stepAt(a, k)), t: k / 16, len: hit.len / 16 });
  }
  audio.preview(events);
}
function say(s) {
  toast = s;
  clearTimeout(timer);
  timer = setTimeout(() => {
    toast = "";
    hints();
  }, 2500);
  hints();
}
function clear() {
  detail.close();
  lens = null;
  selection = orbit = choice = drag = hover = transition = travel = null;
  cursor = 0;
  paths = emptyPath();
  trail = [];
  held = null;
  locked = false;
  clearDwell();
  slicing = false;
  clearTimeout(previewTimer);
  wheel.close();
}
function go(id, back = false) {
  toast = "";
  if (!exists(id) || view === id) return;
  const old = [...nodes, ...moons.filter((o) => o.role !== "Sound")];
  if (!back) {
    stack.push({ id: view, tracing, held, cursor, locked, paths: structuredClone(paths), trail: [...trail] });
  }
  const wasLocked = locked;
  const landing =
    tracing && item()
      ? traceStep(model, view, held ?? cursor)
          .get(id)
          ?.values()
          .next().value
      : null;
  clear();
  if (item()) previousPart = view;
  view = id;
  if (!item()) tracing = false;
  if (tracing && item()) {
    held = cursor = landing ?? 0;
    locked = wasLocked && landing != null;
  }
  if (back) {
    locked = back.locked;
    tracing = back.tracing;
    paths = structuredClone(back.paths);
    held = back.held;
    cursor = back.cursor;
    trail = [...back.trail];
  }
  if (!matchMedia("(prefers-reduced-motion:reduce)").matches && old.length) {
    transition = { old, start: performance.now(), navigate: true };
  }
  sync();
  // A second zoom can arrive before the next animation frame. Hit-test
  // against the destination's lanes as soon as its breadcrumb changes.
  refreshGeometry();
}
function refreshGeometry() {
  nodes = layout();
  geo = dial(nodes[0]);
  controls = [];
}
function up() {
  if (arranged && !drag) {
    arranged = false;
    sync();
    return;
  }

  if (!drag && !selection && !slicing && trail.length) {
    collapse(trail.at(-1));
    return;
  }
  if (selection || slicing || drag) {
    toast = "";
    if (drag?.prev) {
      data = drag.prev;
      update();
    }
    clear();
    sync();
    return;
  }
  while (stack.length) {
    const previous = stack.pop();
    if (exists(previous.id) && previous.id !== view) {
      go(previous.id, previous);
      return;
    }
  }
  if (tracing) {
    trace();
    return;
  }
  if (view !== "root") {
    go(ancestor(), { paths: emptyPath(), held: null, tracing: false, cursor: 0, trail: [] });
  }
}
function pin(id) {
  if (!model.table.has(id)) return;
  const k = pins.indexOf(id);
  if (k >= 0) pins.splice(k, 1);
  else {
    if (pins.length === 3) pins.shift();
    pins.push(id);
  }
  say(title(id) + (k >= 0 ? " · Unpinned" : " · Pinned"));
  sync();
}
function roots() {
  return neighborhood(data, model, view, tracing, pins.slice(0, -1));
}
function branch(side, folder) {
  const path = paths[side];
  if (folder) {
    path.push(folder.id);
    trail.push(side);
  } else {
    path.pop();
    const i = trail.lastIndexOf(side);
    if (i >= 0) trail.splice(i, 1);
  }
  const old = nodes.slice();
  if (!drag && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
    transition = { old, start: performance.now(), branch: side, anchor: folder ?? old[0] };
  }
  hover = null;
  sync();
}
function collapse(side) {
  branch(side, null);
}
function scene() {
  const tree = roots();
  const sides = {};
  for (const side of ["left", "right"]) {
    const { list } = descend(tree[side], paths[side]);
    sides[side] = list.map((v) => ({ ...v, side }));
  }
  return sides;
}
function branchLabels() {
  const tree = roots();
  for (const side of ["left", "right"]) {
    const el = $(side);
    el.replaceChildren();
    if (arranged) continue;
    const { parents } = descend(tree[side], paths[side]);
    if (parents.length) {
      const p = parents.at(-1);
      button(el, "‹  " + p.name + "  ·  " + p.members.length, () => collapse(side));
    } else if (tracing && item() && tree[side].length) {
      const count = tree[side].reduce((n, t) => n + (t.members?.length ?? 1), 0);
      info(el, (side === "left" ? "Sources" : "Uses") + "  ·  " + count);
    }
  }
}
function clearDwell() {
  if (dwell) clearTimeout(dwell.timer);
  dwell = null;
}
function branchUnderPointer(p) {
  const folder = nodes.find((o) => o.folder && dist(o, p) < o.r + 9);
  if (folder?.id !== dwell?.id) {
    clearDwell();
    if (folder) {
      dwell = {
        id: folder.id,
        timer: setTimeout(() => {
          if (drag?.type === "pull") {
            drag.branchAt = drag.p;
            branch(folder.side, folder);
            clearDwell();
          }
        }, 410),
      };
    }
  }
  return folder;
}
function layout() {
  moons = contextMoons(model, view, pins.at(-1), previousPart, W, H);
  const portrait = document.body.classList.contains("vertical");
  const y = portrait ? H * 0.52 : H * 0.512,
    r = portrait
      ? Math.min(W * 0.375, (H - 240) * 0.29, 300)
      : Math.min(Math.max(58, (H - 194) * 0.411), W * 0.193, 335);
  const a = [{ id: view, x: W * 0.5, y, r, bend: bends[view] ?? 0, main: true }];
  if (
    item()?.patch &&
    source.active() &&
    instrumentMode &&
    !tracing &&
    !slicing &&
    !selection &&
    drag?.type !== "pull"
  )
    return [{ ...a[0], color: tint(item().n.voice) }];
  const { left, right } = scene();
  for (const [j, group] of [left, right].entries()) {
    const occupied = moons.filter((o) => o.x > W / 2 === !!j);
    const start = occupied.find((o) => o.y < H / 2),
      end = occupied.find((o) => o.y > H / 2);
    const top = start ? start.y + start.r + 14 : 105,
      bottom = end ? end.y - end.r - 16 : H - 51;
    const H0 = bottom - top;
    group.forEach((v, i) => {
      const k = view + "/" + v.id,
        t = (i + 0.5) / group.length;
      if (portrait) {
        const topY = (y - r + 52) / 2,
          bottomY = (y + r + H - 70) / 2;
        const rowY = j ? bottomY : topY;
        const pad = Math.min(78, W * 0.18);
        const width = (W - 2 * pad) / group.length;
        const maxRadius = Math.min(width * 0.39, Math.max(18, (H - y - r - 90) / 2), 42);
        a.push({
          ...v,
          x: places[k]?.mobile ? places[k].x * W : pad + width * (i + 0.5),
          y: places[k]?.mobile ? places[k].y * H : rowY,
          r: clamp(maxRadius * (sizes[k] ?? 1), 18, Math.min(width * 0.46, 45)),
          compact: width,
        });
        return;
      }
      const x =
        W *
        (v.folder
          ? j
            ? 0.801
            : 0.199
          : j
            ? 0.838 - 0.082 * Math.abs(t - 0.5)
            : 0.16 + 0.06 * Math.abs(t - 0.5));
      const radius = clamp(
        Math.min(W * 0.06, (H0 / group.length - (v.folder ? 8 : 35)) * 0.44) * (sizes[k] ?? 1),
        15,
        96,
      );
      a.push({
        ...v,
        x: places[k] && !places[k].mobile ? places[k].x * W : x,
        y: places[k] && !places[k].mobile ? places[k].y * H : top + t * H0 - (v.folder ? 0 : 15),
        r: radius,
      });
    });
  }
  for (const o of a) {
    const part = model.table.get(o.id);
    o.color = o.folder
      ? mint
      : part
        ? tint(part.n.voice)
        : o.id === "root" || model.spans.get(o.id)?.children
          ? gold
          : hues[model.sections.findIndex((s) => s.id === o.id) % 6];
  }
  return a;
}
function wake() {
  if (!frame) frame = requestAnimationFrame(paint);
}
function resize() {
  W = innerWidth;
  H = Math.max(180, innerHeight - source.offset() - $("touch-space").offsetHeight);
  document.body.classList.toggle("vertical", verticalLayout(W, H));
  const d = Math.min(2, devicePixelRatio);
  for (const el of [sky, $("grain")]) {
    el.width = W * d;
    el.height = H * d;
    el.style.width = W + "px";
    el.style.height = H + "px";
    el.getContext("2d").scale(d, d);
  }
  backdrop(W, H);
  wake();
  if (wheel.visible()) requestAnimationFrame(() => wheel.refresh());
}
function paint(t) {
  frame = 0;
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  $("pos").textContent = String(1 + Math.floor(pos)).padStart(2, "0") + "." + (1 + (Math.floor(pos * 4) % 4));
  $("symbol").setAttribute("d", audio.playing ? "M4 2H7V16H4ZM11 2H14V16H11Z" : "M4 2 L16 9 L4 16Z");
  if (!data.sections.length) {
    controls = [];
    document.body.classList.remove("pulling");
    moons = [];
    nodes = welcome(W, H);
    return;
  }
  if (source.active() && item())
    source.illuminate(audio.playing ? Math.floor(partPhase(item(), pos) * item().length) : -1);
  if (arranged) {
    cells = arrange({ model, pos, hover }, W, H);
    if (audio.playing) wake();
    return;
  }
  if (travel) {
    const k = clamp((t - travel.start) / (travel.duration ?? 650));
    bends[view] = mix(travel.from, travel.to, k * k * (3 - 2 * k));
    if (k === 1) travel = null;
  }
  nodes = layout();
  if (approach) approachLevel(approach, nodes, moons);
  if (transition) {
    let k = transition.manual ?? clamp((t - transition.start) / (transition.duration ?? 480));
    k = k * k * (3 - 2 * k);
    for (const n of nodes) {
      const from = transition.old.find((o) => o.id === n.id) ?? transition.anchor ?? transition.old[0];
      if (!from) continue;
      for (const prop of ["x", "y", "r"]) n[prop] = mix(from[prop], n[prop], k);
      n.bend = mix(from.bend ?? 0, n.bend ?? 0, k);
    }
    if (transition.navigate) {
      for (const moon of moons) {
        if (moon.role === "Sound") continue;
        const old =
          transition.old.find((o) => o.id === moon.id && o.corner) ??
          transition.old.find((o) => o.id === moon.id);
        if (!old) continue;
        for (const key of ["x", "y", "r", "bend"]) moon[key] = mix(old[key] ?? 0, moon[key] ?? 0, k);
        moon.fade = k;
      }
    }
    if (k === 1) transition = null;
  }
  const main = nodes[0];
  const zoom = focusMotion(t, main);
  geo = dial(main);
  const format = zoom
    ? "detail"
    : travel || (main.bend > 0 && main.bend < 1)
      ? "folding"
      : main.bend === 1
        ? "grid"
        : "orbit";
  const shape = zoom ? (zoom.curve === 1 ? "orbit" : zoom.curve === 0 ? "grid" : "bending") : format;
  if (sky.dataset.shape !== shape) sky.dataset.shape = shape;
  if (sky.dataset.format !== format) {
    sky.dataset.format = format;
    sky.setAttribute(
      "aria-label",
      zoom
        ? "Step focus. U switches between orbit and grid. Escape returns."
        : "Orrery " + format + ". Space plays, Enter cues the selected section. Escape returns.",
    );
  }
  const layerName = sec() && !item() ? descend(roots().right, paths.right).parents.at(-1)?.name : null;
  document.body.classList.toggle("pulling", drag?.type === "pull");
  const state = {
    layers: sec() && !item() ? nodes.filter((n) => n.side === "right") : null,
    held: held ?? cursor,
    locked,
    layerName,
    solo,
    view,
    just,
    tracing,
    marks: tracing && item() ? traceStep(model, view, held ?? cursor) : null,
    model,
    data,
    hover: detail.visible() ? null : hover,
    member: detail.visible() ? detail.voice() : undefined,
    selection,
    axis: axis(),
    playing: audio.playing,
    rate: audio.rate,
    pos,
    cursor,
    base,
  };
  const fade = zoom?.fade ?? 0;
  // Keep the incoming orbit readable as its satellites pass behind it.
  const clearance = (o) => (transition?.navigate ? clamp((dist(main, o) - main.r - o.r + 12) / 52) : 1);
  ctx.save();
  ctx.globalAlpha = 1 - fade;
  for (const o of nodes.slice(1)) {
    const primary =
      !tracing ||
      !item() ||
      inputs(item().n).includes(o.id) ||
      inputs(model.table.get(o.id)?.n).includes(view);
    if (o.folder) branchWire(main, o, geo, state, true);
    else if (primary) connection(main, o, geo, state);
    else {
      const hasPath = nodes.some(
        (x) =>
          x.side === o.side &&
          (o.side === "left"
            ? inputs(model.table.get(x.id)?.n).includes(o.id)
            : inputs(model.table.get(o.id)?.n).includes(x.id)),
      );
      if (!hasPath) branchWire(main, o, geo, state, true);
    }
    if (tracing && item() && !o.folder) {
      for (const source of inputs(model.table.get(o.id)?.n)) {
        const other = nodes.find((t) => t.id === source && !t.main && o.side === t.side);
        if (other) beside(other, o, state);
      }
    }
  }
  for (const o of nodes.slice(1)) {
    ctx.save();
    ctx.globalAlpha *= clearance(o);
    if (o.folder) drawBranch(o, state);
    else draw(o, dial(o), state);
    ctx.restore();
  }
  const focused = item();
  controls =
    focused?.patch &&
    nodes.length === 1 &&
    !selection &&
    !slicing &&
    !tracing &&
    !travel &&
    !transition &&
    drag?.type !== "pull"
      ? satellites(W, H, focused.knobs)
      : [];
  if (controls.length) {
    const tick = (pos - focused.start) * 16;
    const live = audio.playing && tick >= 0 && pos < focused.end;
    const k =
      drag?.type === "note" ? drag.step : live ? Math.floor(stepAt(focused, tick)) : (hover?.step ?? cursor);
    const pitch = focused.slots[k]?.notes[0] ?? 60;
    const ages = [];
    if (live && !focused.n.mute) {
      for (let i = Math.floor(tick); i >= 0 && i >= tick - 64; i--) {
        if (strikeAt(focused, i) && focused.n.accents?.[i] !== 0) ages.push(((tick - i) * 15) / data.bpm);
      }
    }
    paintSignals(
      ctx,
      controls,
      main,
      focused.patch,
      k,
      pitch,
      audio.rate,
      data.bpm,
      ages,
      drag?.control?.kind ?? hover?.control?.kind,
    );
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 1 - (zoom?.blend ?? 0);
  if (ctx.globalAlpha > 0) draw(main, geo, state, true);
  ctx.restore();
  if (zoom?.blend) {
    ctx.save();
    ctx.globalAlpha = zoom.blend;
    const field = focusPhrase(geo, state, W, H, zoom);
    if (detail.visible()) detail.place(field);
    ctx.restore();
  }
  ctx.save();
  for (const o of moons) {
    ctx.globalAlpha = (zoom?.compact ? 1 - fade : 1) * clearance(o);
    drawMoon(o, state);
  }
  ctx.restore();
  if (drag?.type === "pull") {
    if (!orbit) curl(geo, state, drag.p, drag.grab);
    else targetRing(orbit, choice);
  }
  if (audio.playing || travel || (transition && transition.manual === undefined)) wake();
}
function button(el, name, fn, cls = "") {
  const b = document.createElement("button");
  b.textContent = name;
  b.className = cls;
  b.onclick = () => {
    b.blur();
    try {
      fn();
    } catch (e) {
      say(e.message);
    }
  };
  el.append(b);
  return b;
}
function info(el, t) {
  const s = document.createElement("span");
  s.className = "info";
  s.textContent = t;
  el.append(s);
}
const wheel = radialMenu(
  $("orbit-menu"),
  say,
  () => ({
    w: W,
    h: H,
    planet: !arranged && data.sections.length ? geo?.box : undefined,
    neighbors: arranged ? [] : [...controls, ...nodes.slice(1), ...moons],
  }),
  wake,
);
const source = sourceLens({
  resize,
  go,
  select(step) {
    cursor = step;
    if (tracing) {
      held = step;
      locked = true;
    }
    hover = null;
    wake();
  },
  switchMode(instrument) {
    showDefinition(instrument);
  },
  change(text, continuing) {
    const previous = data;
    const candidate = structuredClone(data);
    if (instrumentMode) candidate.nodes.find((n) => n.id === view).instrument = text;
    else editBinding(candidate, view, text);
    const next = compile(candidate);
    data = candidate;
    model = next;
    cursor = mod(cursor, item().length);
    if (held !== null) held = mod(held, item().length);
    selection = null;
    paths = emptyPath();
    trail = [];
    publish();
    record(previous, view, continuing);
  },
});
function showDefinition(instrument, range) {
  if (!item() || source.unfinished()) return;
  instrumentMode = instrument;
  if (!source.active()) source.toggle();
  showSource();
  if (!touchDevice) $("phrase").focus({ preventScroll: true });
  if (range) source.locate(range);
  else source.reveal();
}
function showSource() {
  $("source-button").hidden = !data.nodes.length;
  const a = item();
  if (!a?.patch) instrumentMode = false;
  const expanded = source.active() && instrumentMode;
  if (document.body.classList.contains("instrument-source") !== expanded) {
    document.body.classList.toggle("instrument-source", expanded);
    resize();
  }
  wake();
  if (!source.active()) return;
  const neighbor = (id) => ({ id, label: title(id) });
  const span = scope();
  const links = a
    ? data.nodes.filter((n) => inputs(n).includes(view)).map((n) => neighbor(n.id))
    : model.sections
        .filter((s) => s.start >= span.start && s.end <= span.end)
        .flatMap((s) => s.parts.map(neighbor));
  source.show({
    id: view,
    title: title(view),
    text: instrumentMode ? a.n.instrument : a ? definition(data, a.n) : "",
    instrument: instrumentMode,
    canPatch: !!a?.patch,
    signal: a?.patch?.name ?? "",
    length: a?.length ?? 0,
    phase: a?.n.phase ?? 0,
    step: held ?? cursor,
    inputs: a ? inputs(a.n).map(neighbor) : [],
    uses: links,
  });
}
function toggleSource() {
  if (drag || !data.nodes.length || wheel.visible()) return;
  source.toggle();
  showSource();
  if (!touchDevice && source.active() && item() && !source.unfinished()) {
    $("phrase").focus({ preventScroll: true });
    source.reveal();
  }
}
$("source-button").onclick = toggleSource;

function doOnce(label, key, run, color, detail) {
  return action(
    label,
    key,
    () => {
      wheel.close();
      run();
    },
    color,
    detail,
  );
}
function adjust(label, key, run, color) {
  return action(
    label,
    key,
    () => {
      run();
      wheel.refresh();
    },
    color,
  );
}
function rename() {
  wheel.push(() => ({
    title: "Name",
    caption: "Rename",
    items: [],
    field: {
      value: title(view),
      save: (name) =>
        edit(() => {
          (item()?.n ?? sec() ?? group() ?? data).name = name;
        }),
    },
  }));
}
function voices(target = null) {
  wheel.push(() => ({
    caption: target ? "Change sound" : "New part",
    title: target ? title(target) : (sec()?.name ?? "Choose a sound"),
    items: instruments.map((v, i) =>
      doOnce(
        v.name,
        null,
        () => {
          if (target)
            edit(() => {
              const part = model.table.get(target).n;
              part.voice = i;
              delete part.instrument;
            });
          else newPart(i);
        },
        tint(i),
        v.name,
      ),
    ),
  }));
}
const defaultInstrument = `pluck(pitch, strike) = {
  tone = pitch | sine
  tone | gain (strike | envelope 4ms 650ms)
}
phrase | pluck [x] | delay 0.15 | reverb 0.12`;
function soundMenu(id) {
  wheel.push(() => {
    const a = model.table.get(id),
      n = a.n;
    return {
      caption: model.mix[n.id].name,
      title: n.name,
      items: [
        action("Change sound", "v", () => voices(id), tint(n.voice)),
        !drums(n.voice) &&
          doOnce(
            n.instrument ? "Instrument" : "Define sound",
            "i",
            () => {
              if (
                !n.instrument &&
                !edit(() => {
                  n.instrument = defaultInstrument;
                })
              )
                return;
              if (id !== view) go(id);
              showDefinition(true);
            },
            gold,
          ),
        doOnce("Hear", "h", () => audition(a), mint),
        adjust("Volume +", "=", () => edit(() => (n.level = clamp(n.level + 0.1, 0, 1.5))), gold),
        adjust(
          solo === id ? "Unsolo" : "Solo",
          "s",
          () => {
            solo = solo === id ? null : id;
            publish();
            sync();
          },
          solo === id ? mint : null,
        ),
        adjust(n.mute ? "Unmute" : "Mute", "m", () => edit(() => (n.mute = !n.mute)), n.mute ? gold : null),
        adjust("Volume −", "-", () => edit(() => (n.level = clamp(n.level - 0.1, 0, 1.5))), gold),
        doOnce("Play here", "p", () => cue(id), mint),
        id !== view && doOnce("Open part", "o", () => go(id)),
      ]
        .filter(Boolean)
        .map((a) => (a.name.startsWith("Volume") ? { ...a, detail: Math.round(n.level * 100) + "%" } : a)),
    };
  });
}
function removeView() {
  const id = view,
    to = ancestor();
  if (
    edit(() => {
      if (!item()) forget(data, model, id);
      remove(data, id);
      view = exists(to) ? to : "root";
    })
  ) {
    clear();
    sync();
  }
}
function more() {
  wheel.push(() => {
    const a = item(),
      n = a?.n;
    return {
      title: title(view),
      caption: "Edit",
      items: [
        action("Rename", "r", rename, gold),
        n && action("Link to…", "c", () => destinations(false), mint),
        n && adjust("Shift +1", "d", () => edit(() => (n.phase = mod(n.phase + 1, a.length)))),
        n?.input && adjust("Pitch +1", "w", () => edit(() => (n.shift = clamp((n.shift ?? 0) + 1, -36, 36)))),
        n?.input &&
          doOnce("Detach", "x", () => edit(() => detach(n, a)), gold, "Keep the notes, release the links"),
        n?.accents && doOnce("Clear dynamics", "y", () => edit(() => delete n.accents)),
        !n && adjust("Later", "d", () => reorder(1)),
        !group() && doOnce("Remove", "delete", removeView, "#ffa697"),
        !n && adjust("Earlier", "a", () => reorder(-1)),
        n?.input && adjust("Pitch −1", "s", () => edit(() => (n.shift = clamp((n.shift ?? 0) - 1, -36, 36)))),
        n && adjust("Shift −1", "a", () => edit(() => (n.phase = mod(n.phase - 1, a.length)))),
        n && doOnce(pins.includes(view) ? "Unpin" : "Pin", "p", () => pin(view), mint),
      ],
    };
  });
}
function files() {
  wheel.push(() => ({
    title: data.name,
    caption: "Project",
    items: [
      doOnce("New blank", "n", () => replace(blank(), true), gold),
      doOnce("Open JSON", "o", () => $("load").click()),
      doOnce("Save JSON", "s", saveProject, mint),
      doOnce("Export WAV", "w", wav, mint),
      doOnce("Tidelines", "t", () => replace(tidelines())),
      doOnce("Confluence", "c", () => replace(confluence(seed))),
      doOnce(
        "Lumen",
        "l",
        () => {
          replace(structuredClone(lumen), false, lumen.nodes[0].id);
        },
        gold,
      ),
      ...[
        ["Afterglow", "a", "Voicings"],
        ["Pocket", "p", "Pocket"],
      ].map(([title, key, file]) =>
        doOnce(
          title,
          key,
          async () => {
            try {
              const song = await exampleFile(file);
              replace(song, false, song.nodes[0].id);
            } catch (err) {
              say(err.message);
            }
          },
          mint,
        ),
      ),
      doOnce("Crossings", "x", () => replace(structuredClone(seed))),
    ],
  }));
}
function chooseTarget(n) {
  wheel.push(() => ({
    title: n.name,
    caption: "Combine",
    items: options(n).map((opt) =>
      doOnce(opt.name, opt.mode[0], () => link(opt.mode, n), opt.color, explains[opt.mode]),
    ),
  }));
}
function combine() {
  const candidates = data.sections.filter((s) => s.parts.some((id) => id !== view));
  if (!candidates.length) return say("Pull out a fragment or add a second part first");
  const parts = (s) =>
    wheel.push(() => ({
      title: s.name,
      caption: "Choose a part",
      items: s.parts
        .filter((id) => id !== view)
        .map((id) => {
          const n = model.table.get(id).n;
          return action(
            n.name,
            null,
            () => chooseTarget(n),
            tint(n.voice),
            n.name + " · " + model.mix[n.id].name,
          );
        }),
    }));
  if (candidates.length === 1) return parts(candidates[0]);
  wheel.push(() => ({
    title: "Combine with",
    caption: "Choose a section",
    items: candidates.map((s) => action(s.name, null, () => parts(s), s === sec() ? gold : null, s.name)),
  }));
}
function destinations(slice) {
  wheel.push(() => ({
    title: slice ? "Place fragment" : "Link this part",
    caption: "Destination",
    items: [
      doOnce("New section", "n", () => link(slice ? "slice" : "link", null, null), mint),
      ...data.sections.map((s) =>
        doOnce(
          s.name,
          null,
          () => link(slice ? "slice" : "link", null, s),
          s === sec() ? gold : null,
          s.name,
        ),
      ),
    ],
  }));
}
function actionPage() {
  const a = item(),
    n = a?.n;
  const unroll = doOnce(bends[view] ? "Curl" : "Unroll", "u", fold, gold);
  const slice = doOnce(slicing ? "End slice" : "Slice", "s", sliceMode, gold, "Sweep an interval, then pull");
  const addPart = action("＋ Part", "p", () => voices(), mint);
  const addSpan = doOnce("＋ Section", "a", () => addSection(), mint);
  const back = doOnce("‹ Back", "b", up);
  const changeName = action("Rename", "r", rename);
  const tools = action("More…", "m", more);
  const here = doOnce("Play here", "h", () => cue(), mint);
  if (arranged) {
    return {
      title: data.name,
      caption: "Arrange",
      items: [doOnce("Back to orbits", "b", up), addPart, action("Project", "f", files)],
    };
  }
  if (!data.sections.length) {
    return {
      title: "Begin",
      caption: "Open Score",
      items: [
        action("Instrument", "p", () => voices(), mint, "Choose a sound"),
        doOnce("Section", "a", () => addSection(), gold, "Begin with a section"),
        doOnce("Tidelines", "t", () => replace(tidelines()), "#bea5ff", "Explore Tidelines"),
      ],
    };
  }
  if (selection) {
    return {
      title: description(),
      caption: "Selection",
      items: [
        doOnce("Pull out", "p", () => (n ? link() : extract()), gold),
        n && doOnce("Reverse", "r", () => link("reverse"), "#ffad91"),
        n && doOnce("Octave ↑", "o", () => link("slice", null, sec(), 12)),
        n && action("Combine…", "c", combine, mint),
        n && action("To section…", "a", () => destinations(true)),
        doOnce("Cancel", "x", up),
        unroll,
      ],
    };
  }
  if (n) {
    const resizable = !["chain", "link"].includes(n.input?.mode);
    return {
      title: n.name,
      caption: a.length + " steps",
      fixed: true,
      items: [
        action(model.mix[n.id].name, "v", () => voices(view), tint(n.voice), "Change sound"),
        addPart,
        resizable && adjust("Step +", "=", () => changeLength(1)),
        action("Combine…", "c", combine, mint),
        doOnce(tracing ? "End trace" : "Trace", "t", trace, tracing ? gold : mint),
        n.input && doOnce("Inherit", "i", () => edit(() => editSlot(a, cursor, undefined))),
        unroll,
        tools,
        back,
        resizable && adjust("Step −", "-", () => changeLength(-1)),
        action("Listen…", "h", () => soundMenu(view), tint(n.voice), "Hear, mute, solo or mix"),
        slice,
      ],
    };
  }
  if (group()) {
    return {
      title: title(view),
      caption: "Passage",
      fixed: true,
      items: [
        addPart,
        addSpan,
        null,
        doOnce("Repeat linked", "r", repeatPassage, mint),
        here,
        unroll,
        tools,
        back,
        doOnce("Ungroup", "g", openPassage),
        slice,
      ],
    };
  }
  if (sec()) {
    return {
      title: sec().name,
      caption: sec().bars + (sec().bars === 1 ? " bar" : " bars"),
      items: [
        addPart,
        addSpan,
        adjust("Bar +", "=", () => edit(() => (sec().bars = clamp(sec().bars + 1, 1, 32)))),
        doOnce("Repeat linked", "r", () => addSection(true), mint),
        here,
        unroll,
        tools,
        back,
        adjust("Bar −", "-", () => edit(() => (sec().bars = clamp(sec().bars - 1, 1, 32)))),
        slice,
      ],
    };
  }
  return { title: data.name, caption: "Score", items: [addSpan, addPart, here, unroll, changeName, slice] };
}
function actions() {
  if (drag || travel || transition) return;
  wheel.push(actionPage);
}
function addSection(copy = false) {
  let id;
  if (
    edit(() => {
      id = (copy ? duplicate(data, sec()) : section(data)).id;
    })
  )
    go(id);
}
function newPart(i) {
  arranged = false;
  let id;
  if (
    edit(() => {
      const first = group() && model.sections.find((x) => x.start === scope().start);
      const s = sec() ?? (first ? home(data, first.id) : data.sections.at(-1)) ?? section(data);
      id = make(data, s, i).id;
    })
  ) {
    go(id);
    listen(drums(i) ? drumHit(i) : note(mid(i)));
  }
}
function changeLength(delta) {
  edit(() => {
    const a = item(),
      p = a.n;
    if (p.input?.mode === "link" || p.input?.mode === "chain") {
      throw Error("Detach to resize a linked copy or chain");
    }
    if (p.input) p.input.count = clamp(p.input.count + delta, 1, 128);
    else p.length = clamp(p.length + delta, 1, 128);
    cursor = mod(cursor, p.input?.count ?? p.length);
  });
}
function reorder(delta) {
  edit(() => moveSpan(data, model, view, delta));
}
function openPassage() {
  const parent = ancestor();
  if (
    edit(() => {
      ungroup(data, model, view);
      view = parent;
    })
  ) {
    clear();
    view = parent;
    sync();
  }
}
function repeatPassage() {
  let copy;
  if (edit(() => (copy = reprise(data, scope())))) go(copy.id);
}
function saveFile(blob, name) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4500);
}
function saveProject() {
  saveFile(new Blob([JSON.stringify(projectFile(data))], { type: "application/json" }), data.name + ".json");
  session.markSaved();
}
function replace(d, sketch = false, focus = "root") {
  const candidate = compile(d);
  if (source.unfinished()) return say("Finish the source or press Esc before opening another score");
  if (drag) return;
  function enter() {
    source.reset();
    if (source.active()) source.toggle();
    arranged = tracing = false;
    audio.stop();
    loop = solo = previousPart = just = null;
    stack.length = pins.length = 0;
    for (const table of [places, sizes, bends, base]) for (const key of Object.keys(table)) delete table[key];
    clear();
    session = new Session(sketch);
    if (sketch) history.replaceState(null, "", "?blank");
    storageWarning = "";
    view = focus;
    data = d;
    model = candidate;
    publish();
    audio.seek(0);
    storeNow();
    sync();
  }
  function accept() {
    if (sketch) {
      let saved;
      try {
        saved = localStorage.getItem(store);
      } catch {
        /* storeNow reports a disabled store */
      }
      if (saved && (!session.sketch || storageWarning || data.sections.length)) {
        wheel.push(() => ({
          title: "Replace saved sketch?",
          caption: "Browser storage",
          items: [
            doOnce("Cancel", "c", () => {}),
            doOnce(
              "Save sketch",
              "s",
              () => {
                saveFile(new Blob([saved], { type: "application/json" }), "Sketch.json");
                enter();
              },
              mint,
              "Download sketch and start again",
            ),
            doOnce("Replace", "r", enter, "#efae9d"),
          ],
        }));
        return;
      }
    }
    enter();
  }
  if (!session.dirty || (sketch && session.sketch && !storageWarning)) return accept();
  wheel.push(() => ({
    title: "Keep edits?",
    caption: data.name,
    items: [
      doOnce("Cancel", "c", () => {}),
      doOnce(
        "Save & open",
        "s",
        () => {
          saveProject();
          accept();
        },
        mint,
      ),
      doOnce("Open without saving", "o", accept, "#efae9d", "Continue without a JSON copy"),
    ],
  }));
}
function wav() {
  if (!data.nodes.length) return say("Add a sound first");
  say("Rendering…");
  audio.export((blob) => {
    if (blob) saveFile(blob, data.name + ".wav");
  });
}
$("load").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 4000000) throw Error("Project too large");
    replace(readProject(JSON.parse(await f.text())));
  } catch (err) {
    say(err.message);
  }
  e.target.value = "";
};

function fold() {
  if (!view || travel || drag || !data.sections.length) return;
  const from = bends[view] ?? 0;
  hover = null;
  travel = { start: performance.now(), from, to: from > 0.5 ? 0 : 1 };
  sync();
}
function link(mode = "slice", target = null, destination = sec(), shift = 0, where = null) {
  const a = item().n;
  let id;
  if (
    edit(() => {
      const s = destination ?? section(data);
      const child = derive(data, s, recipe(a, range(), mode, target), target?.voice, shift);
      bindDerived(data, child);
      id = child.id;
    })
  ) {
    clear();
    just = id;
    const tree = roots();
    paths.right = pathTo(tree.right, id);
    trail = paths.right.map(() => "right");
    if (where) {
      const free = { x: clamp(where.x, 90, W - 90), y: clamp(where.y, 161, H - 178) };
      placeDrop(id, free);
    }
    if (destination !== sec() || mode === "link") go(id);
    else {
      if (where && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
        transition = { old: [...nodes, { id, ...where, r: 61 }], start: performance.now() };
      }
      sync();
      if (!audio.playing) audition(model.table.get(id));
      say("Created " + title(id) + " · click its circle to edit · drag the gold ends to trim");
    }
  }
}
function options(b) {
  const list = [
    ["Stack", "stack", mint, 0],
    ["Reverse", "reverse", "#ffad91", 1],
    ["Weave", "weave", gold, 3],
    ["Meet", "meet", "#9dcefe", 2],
    ["Chain", "chain", "#d4a9ff", 4],
  ];
  return list.flatMap(([name, mode, color, slot]) => {
    if (mode === "chain" && range().count + model.table.get(b.id).length > 128) return [];
    const n = { id: view, input: recipe(item().n, range(), mode, b), notes: {}, phase: 0, voice: b.voice };
    const preview = resolve(n, model.table);
    if (mode === "meet" && !preview.slots.some(Boolean)) return [];
    return [{ name, mode, color, slot, preview, target: b }];
  });
}
const explains = {
  stack: "Sound both together",
  weave: "Fill rests from the other cycle",
  chain: "Play the other cycle next",
  meet: "Keep only simultaneous attacks",
  reverse: "Reverse through the other voice",
};
function orbitFor(o) {
  const b = model.table.get(o.id).n;
  const radius = o.r + 52;
  const center =
    o.corner || W < 650
      ? { x: clamp(o.x, radius + 32, W - radius - 32), y: clamp(o.y, radius + 80, H - radius - 52) }
      : o;
  const choices = options(b).map((c) => ({
    ...c,
    ...radial(center, (c.slot - 1) / 4, c.slot ? radius : 0),
    r: c.slot ? 29 : o.r,
  }));
  return { node: { ...o, ...center }, radius, choices };
}
function clearChoice() {
  clearTimeout(previewTimer);
  orbit = choice = null;
}
function previewAt(opt) {
  if (choice === opt) return;
  choice = opt;
  clearTimeout(previewTimer);
  if (opt) {
    previewTimer = setTimeout(() => {
      const events = opt.preview.slots.flatMap((v, k) =>
        v ? [{ ...v, t: k / 16, i: opt.target.id, len: v.len / 16 }] : [],
      );
      audio.preview(events.filter((h) => h.t < 1));
    }, 270);
  }
}
function trace() {
  tracing = !tracing;
  paths = emptyPath();
  trail = [];
  locked = false;
  held = tracing ? cursor : null;
  hover = null;
  sync();
}
function sync() {
  showSource();
  $("undo").disabled = !session.canUndo;
  $("redo").disabled = !session.canRedo;
  $("loop").setAttribute("aria-pressed", !!loop);
  $("loop").title = loop ? "Stop looping " + title(loop) : "Loop current section or passage";
  $("loop").setAttribute("aria-label", loop ? $("loop").title : "Loop section");
  $("solo").hidden = !solo;
  $("solo").textContent = solo ? "Solo · " + title(solo) + " ×" : "";

  $("bpm").value = data.bpm;
  $("arrange").textContent = arranged ? "Return" : "Arrange";
  $("arrange").disabled = !data.sections.length;
  branchLabels();
  const bc = $("crumb");
  bc.replaceChildren();
  if (arranged) {
    hints();
    wake();
    return;
  }
  if (data.sections.length) {
    button(bc, "‹", up);
    button(bc, data.name, () => go("root"));
    const lineage = [];
    for (let id = scope()?.id; id && id !== "root"; id = model.parent.get(id)) {
      if (model.spans.get(id).children) lineage.unshift(id);
    }
    for (const id of lineage) {
      bc.append(" › ");
      button(bc, title(id), () => go(id));
    }
    if (sec()) {
      bc.append(" › ");
      button(bc, sec().name, () => go(sec().id));
    }
    if (item()) {
      bc.append(" › ");
      button(bc, item().n.name, rename);
    }
  }
  hints();
  wake();
}
function hints() {
  let t = !session.sketch
    ? "Click a sound to start · File saves a JSON copy"
    : "Click a sound to start · Your sketch saves in this browser";
  if (data.sections.length) t = "Click to enter   ·   Shift-click to cue   ·   Tab pins   ·   Space plays";
  if (item()) {
    t = drums(item().n.voice)
      ? "Hold a hit or V to focus · Drag for velocity · Right-click erase · Shift-drag to borrow"
      : "Play A–K  ·  Z/X octave  ·  Right-click erase  ·  Shift-drag to borrow  ·  Tab pins";
  }
  if (tracing && item()) {
    t = "Inputs on the left · descendants on the right · point at a step to trace · Trace to return";
  }
  if (hover?.preview && hover.step !== undefined && item()) {
    const step = hover.step;
    if (drums(item().n.voice))
      t = "Step " + (step + 1) + " · Hold or V to focus · Drag or scroll for velocity · Right-click erase";
    else if (item().slots[step]) {
      t =
        "Step " +
        (step + 1) +
        " · Hold a note or V for detail · Drag to tune · Wheel velocity · Shift-drag to borrow";
    }
  }
  if (hover?.edge) t = "Drag this handle to trim " + title(hover.edge.id);
  else if (hover?.id && hover.id !== view) {
    t = title(hover.id) + "  ·  Click to open  ·  Drag to move  ·  Tab to pin";
  }
  if (tracing && item()) {
    t =
      (locked ? "Held step " : "Step ") +
      ((held ?? cursor) + 1) +
      (locked ? " · Click to release" : " · Click to hold") +
      " · Click a cluster to open · Esc returns";
  }
  if (tracing && hover?.r && !hover.folder) {
    t = title(hover.id) + " · Click to follow    Shift-click to cue section";
  }
  if (hover?.folder) t = hover.name + " · " + hover.members.length + " parts · Click to open this branch";
  if (!item() && !arranged && data.sections.length && (!hover?.r || hover?.lane)) {
    t = "Click to enter   ·   Shift-drag across " + axis().unit + "s to pull out   ·   Space plays";
  }
  if (slicing) t = "Sweep across " + axis().unit + "s, then drag the lit interval into space";
  if (selection) {
    t =
      description() +
      (item()
        ? "   ·   Drag the gold interval into space or onto another part"
        : "   ·   Drag the gold interval into space to give it a ring of its own");
  }
  if (drag?.type === "select") {
    t = description() + "   ·   Pull into the sky or release to keep the selection";
  }
  if (drag?.type === "pull" && !item()) t = "Release in the sky   ·   Keep the music in place";
  if (drag?.type === "pull" && item()) {
    t = dwell
      ? "Hold to open this group"
      : choice
        ? choice.name + "  ·  " + explains[choice.mode] + "  ·  Release to keep"
        : "Release on empty sky for a linked cycle  ·  Approach another part to combine";
  }
  if (arranged) {
    t = hover?.cell ? title(hover.id) + " · Click to enter" : "Click a region to edit it  ·  Esc returns";
  }
  if (hover?.corner && !drag) {
    const o = hover;
    t =
      o.role === "Sound"
        ? "Click for sound, audition and mix"
        : o.bar !== undefined
          ? title(o.target) +
            "   ·   Bar " +
            (o.bar + 1) +
            "   ·   Click to enter   ·   Shift-click to play from here"
          : title(o.id) + "   ·   Click to open   ·   Shift-click to cue";
  }
  if (!data.sections.length) t = "Start with a section or a sound   ·   Q for all choices";
  if (hover?.hub) t = "Hold for actions   ·   Shift-click to listen";
  if (
    !arranged &&
    data.sections.length &&
    !drag &&
    !hover?.corner &&
    !hover?.hub &&
    !hover?.r &&
    !item() &&
    !selection &&
    !slicing
  ) {
    t = "Hold center or Q for actions  ·  Shift-drag across " + axis().unit + "s  ·  Space plays";
  }
  const control = drag?.control ?? hover?.control;
  if (control && item()?.patch) t = controlTip(control.kind, item().knobs);
  else if (controls.length && !hover && !drag)
    t = item()?.knobs?.rotation
      ? "Drag notes to tune · Turn the gold ring · Drag signals or click for source"
      : "Drag notes to tune · Drag signals or click for source";
  if (touchDevice) {
    if (drag?.type === "note") {
      const n = item()?.slots[drag.step];
      if (n)
        t =
          "Step " +
          (drag.step + 1) +
          " · " +
          (drums(item().n.voice) ? instruments[item().n.voice].name : n.notes.map(pitchName).join(" ")) +
          " · " +
          velocityUnits(n);
    } else if (!drag && !selection && !slicing) {
      t = !data.sections.length
        ? "Tap a sound or begin with a section"
        : arranged
          ? "Tap to enter · Hold to cue"
          : tracing
            ? "Tap a step to trace · Tap a circle to follow"
            : item()
              ? drums(item().n.voice)
                ? "Spread to zoom · Twist to curl or unroll · Hold a hit to edit"
                : "Spread to zoom · Twist to curl or unroll · Hold a note to edit"
              : "Tap to enter · Hold and sweep to slice";
    }
  }
  if (hover?.hub && touchDevice) t = "Hold the center, slide to an action and lift";
  if (detail.visible() && drums(item().n.voice))
    t = detail.isRest()
      ? "Tap to add a hit · Drag up for velocity · Turn the dial to place"
      : "Drag ↕ velocity · Turn the dial · Scroll or [ ] for steps · Tap to hear";
  else if (detail.visible())
    t = touchDevice
      ? detail.isRest()
        ? "Tap the hollow note to play · Drag to tune · Pinch to return"
        : "Drag ↕ pitch · ↔ velocity · Pinch to return · Twist to curl"
      : detail.isRest()
        ? "Rest · Click or Enter to place · A–K to play · Scroll or [ ] for steps · Esc returns"
        : "Drag ↕ pitch · ↔ velocity    ·    U changes shape    ·    Scroll or [ ] for steps    ·    Esc returns";
  $("hints").textContent = toast || storageWarning || t;
}
function hit(p) {
  if (arranged) {
    const cell = cells.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    return cell ? { cell, id: cell.id } : null;
  }
  const moon = moonAt(moons, model, p);
  if (moon) return moon;
  for (const control of controls)
    if (
      dist(control, p) < control.r + 5 ||
      (touchDevice &&
        Math.abs(p.x - control.x) < 42 &&
        p.y > control.y + control.r &&
        p.y < control.y + control.r + 32)
    )
      return { id: view, control };
  for (const o of nodes.slice().reverse()) {
    if (o.main) continue;
    if (!data.sections.length) {
      const tx = o.section ? o.x : o.x + (o.x > W / 2 ? 95 : -95);
      if (
        dist(o, p) <= o.r ||
        (Math.abs(p.x - tx) < 45 && Math.abs(p.y - (o.section ? o.y - 56 : o.y)) < 14)
      ) {
        return o;
      }
      continue;
    }
    if (o.folder) {
      const dx = (p.x - o.x) * (o.side === "right" ? 1 : -1);
      if (dist(o, p) < o.r + 7 || (dx >= o.r && dx < o.r + 150 && Math.abs(p.y - o.y) < 23)) return o;
      continue;
    }
    if (
      dist(o, p) <= o.r + 7 ||
      (o.id &&
        Math.abs(p.x - o.x) < (o.compact ? o.compact * 0.46 : 65) &&
        Math.abs(p.y - o.y - o.r - 20) < 23)
    ) {
      return o;
    }
  }
  if (!geo || !data.sections.length) return null;
  if (item() && !tracing && !selection && !slicing) {
    const { handles } = axis();
    for (const o of nodes.slice(1)) {
      const n = model.table.get(o.id)?.n,
        a = n?.input;
      if (a?.a !== view) continue;
      const ends = handles(a, geo.amount);
      if (!ends) continue;
      for (const [side, t] of ends.entries()) {
        if (dist(p, geo.point(t, 1 + 5 / geo.half)) < 11) return { id: view, edge: n, side, t };
      }
    }
  }
  if (item() && !selection && !slicing && !tracing) {
    const a = item();
    let best = touchDevice ? 15 : 10,
      near;
    a.slots.forEach((hit, step) => {
      if (!hit) return;
      const t = step / a.length;
      for (let member = 0; member < hit.notes.length; member++) {
        const z = noteZ(hit, a.n.voice, base[view] ?? mid(a.n.voice), member);
        const d = dist(p, geo.point(t, z));
        if (d < best) {
          near = { id: view, t, z, step, member, preview: hit };
          best = d;
        }
      }
    });
    if (near) return near;
  }
  const { t, z } = geo.invert(p),
    u = clamp(t, 0, 0.99999);
  if (!geo.amount && dist(p, geo.box) < geo.box.r * 0.33) return { id: view, hub: true };
  if (t < -0.008 || t > 1.008 || Math.abs(z) > 1.32) return null;
  if (item()) {
    return {
      id: view,
      t,
      z,
      preview: noteAt(z),
      step: axis().at(u, geo.amount),
    };
  }
  if (sec()) {
    const lanes = nodes.filter((n) => n.side === "right");
    const row = lanes[clamp(Math.floor(((1 - z) * lanes.length) / 2), 0, lanes.length - 1)];
    return row?.folder ? { ...row, lane: row.id } : { id: row?.id ?? view, lane: row?.id };
  }
  return { id: scope().children[axis().index(u)]?.id ?? view };
}
const point = (e) => ({ x: e.clientX, y: e.clientY });
function noteAt(z, old, member = 0) {
  const a = item(),
    i = a.n.voice;
  if (drums(i)) {
    const v = radiusVelocity(z);
    return old ? setStrength(old, v) : drumHit(i, v);
  }
  const pitch = clamp(Math.round((base[view] ?? mid(i)) + ((z + 0.86) * 24) / 1.72), 18, 106);
  return old
    ? { ...old, notes: old.notes.map((k) => clamp(pitch + k - old.notes[member], 12, 112)) }
    : note(pitch);
}
function setNote(i, n) {
  editSlot(item(), i, n);
  update();
  showSource();
}
function sliceMode() {
  tracing = false;
  slicing = !slicing;
  sync();
}
function description() {
  const { unit } = axis();
  return selection.count + " " + unit + (selection.count === 1 ? "" : "s");
}
function selected(step) {
  return selection && mod(step - selection.start, axis().length) < selection.count;
}
function outside(p, margin) {
  const b = geo.box;
  return geo.amount
    ? Math.abs(p.x - b.x) > b.w / 2 + margin || Math.abs(p.y - b.y) > b.h / 2 + margin
    : dist(p, b) > b.r + margin;
}
function placeDrop(id, p) {
  const targets = layout().slice(1),
    r = targets.find((n) => n.id === id)?.r ?? 80;
  const b = geo.box;
  if (dist(p, b) < b.r + r + 45 || p.y < 100 + r || p.y > H - 145 - r) return;
  if (Math.abs(p.x - b.x) < b.w / 2 + r + 32 && Math.abs(p.y - b.y) < b.h / 2 + r + 86) return;
  if ([...targets, ...moons].some((n) => n.id !== id && dist(n, p) < n.r + r + 42)) return;
  places[view + "/" + id] = { x: p.x / W, y: p.y / H };
}
function extract(where) {
  const { start, count } = selection;
  const old = nodes.slice(),
    parent = view;
  let owner = view,
    id;
  if (
    !edit(() => {
      if (sec()) {
        const result = pullBars(data, model, view, start, count);
        owner = result.group;
        id = result.chosen;
        view = owner;
      } else id = wrap(data, model, view, start, count);
    })
  )
    return;
  clear();
  view = owner;
  just = id;
  if (parent !== owner) {
    bends[owner] = bends[parent] ?? 0;
    old[0] = { ...old[0], id: owner };
  }
  const tree = roots();
  const side = tree.right.some((o) => o.id === id || o.members?.includes(id)) ? "right" : "left";
  paths[side] = pathTo(tree[side], id);
  trail = paths[side].map(() => side);
  if (where) {
    const free = { x: clamp(where.x, 90, W - 90), y: clamp(where.y, 161, H - 178) };
    placeDrop(id, free);
    old.push({ id, ...where, r: 61 });
  }
  if (!matchMedia("(prefers-reduced-motion:reduce)").matches) transition = { old, start: performance.now() };
  sync();
  say(title(id) + "   ·   Click its ring to enter   ·   The timing stays the same");
}
function begin(g) {
  drag = g;
  hints();
  wake();
}
function contactHit(e) {
  return hit(point(e));
}
function changeVelocity(step, delta) {
  const h = item().slots[step];
  if (h)
    edit(() =>
      editSlot(
        item(),
        step,
        drums(item().n.voice)
          ? setStrength(h, strength(h) + delta)
          : { ...h, velocity: clamp(h.velocity + delta, 0.04, 1) },
      ),
    );
}
function resizePart(id, factor) {
  const k = view + "/" + id;
  sizes[k] = clamp((sizes[k] ?? 1) * factor, 0.4, 1.9);
  wake();
}
function holdContact(e) {
  const h = contactHit(e);
  if (!h || h.hub || h.folder || h.control || selection || slicing) return actions();
  if (h.step !== undefined && item()) {
    if (drums(item().n.voice)) return actions();
    cursor = h.step;
    showSource();
    wake();
    const change = (delta) => {
      const n = item().slots[cursor];
      if (n)
        edit(() => editSlot(item(), cursor, { ...n, notes: n.notes.map((p) => clamp(p + delta, 0, 127)) }));
      listen(item().slots[cursor]);
    };
    wheel.push(() => {
      const a = item(),
        n = a.slots[cursor];
      return {
        title: n ? n.notes.map(pitchName).join(" ") : "Rest",
        caption: "Step " + (cursor + 1) + (n ? " · " + Math.round(n.velocity * 127) : ""),
        items: [
          n && adjust("Pitch +", "w", () => change(1), mint),
          n && adjust("Louder", "d", () => changeVelocity(cursor, 0.06)),
          n && doOnce("Erase", "delete", () => edit(() => editSlot(a, cursor, null)), "#ffa697"),
          n && adjust("Pitch −", "s", () => change(-1), mint),
          n && adjust("Softer", "a", () => changeVelocity(cursor, -0.06)),
          a.n.input && doOnce("Inherit", "i", () => edit(() => editSlot(a, cursor, undefined))),
          !n && doOnce("Add note", "n", () => edit(() => editSlot(a, cursor, h.preview)), mint),
          doOnce(
            "Slice",
            "x",
            () => {
              selection = { start: cursor, count: 1 };
              sync();
            },
            gold,
          ),
        ],
      };
    });
    return;
  }
  if (h.cell || h.lane || h.corner || h.r || h.id !== view) {
    const id = h.id;
    const part = model.table.has(id);
    wheel.push(() => ({
      title: title(id),
      caption: "Navigate",
      items: [
        doOnce(
          "Open",
          "o",
          () => {
            arranged = false;
            go(id);
            sync();
          },
          mint,
        ),
        doOnce(
          "Play here",
          "h",
          () => {
            if (h.bar === undefined) return cue(id);
            cueBar(h.bar);
          },
          gold,
        ),
        part && doOnce(pins.includes(id) ? "Unpin" : "Pin", "p", () => pin(id)),
        part && !h.corner && adjust("Larger", "=", () => resizePart(id, 1.2)),
        part && !h.corner && adjust("Smaller", "-", () => resizePart(id, 1 / 1.2)),
      ],
    }));
    return;
  }
  actions();
}
function pointerDown(e, sweep) {
  if (source.unfinished()) return;
  $("phrase").blur();
  if (drag || transition || travel || lens) return;

  toast = "";
  const p = point(e),
    h = hit(p),
    shift = e.shiftKey || (sweep && h && !h.r && !h.corner && !h.hub && !h.control);
  if (!data.sections.length) {
    if (h?.voice !== undefined) newPart(h.voice);
    else if (h?.section) addSection();
    else actions();
    return;
  }
  if (h?.control && item()?.patch) {
    const a = item();
    begin({
      type: "signal",
      control: h.control,
      p,
      prev: structuredClone(data),
      text: a.n.instrument,
      knobs: a.knobs,
      patch: a.patch,
    });
    return;
  }
  if (h?.cell) {
    if (shift) return cue(h.id);
    arranged = false;
    if (view === h.id) {
      hover = null;
      sync();
    } else go(h.id);
    return;
  }
  if (h?.corner) {
    if (h.role === "Sound") return soundMenu(h.id);
    if (e.button === 2) return pin(h.id);
    if (shift) {
      if (h.bar === undefined) return cue(h.id);
      cueBar(h.bar);
      return;
    }
    if (h.id === view) return actions();
    go(h.target ?? h.id);
    return;
  }
  if (!h && e.button === 2) return actions();
  if (h?.hub && !shift) return e.button === 2 ? actions() : undefined;
  if (!h) {
    if (trail.length && !selection) {
      collapse(trail.at(-1));
      return;
    }
    clear();
    tracing = false;
    sync();
    return;
  }
  if (!arranged && (!h.r || h.lane) && !h.hub && e.button === 0 && (selection || slicing || shift)) {
    const { length, index } = axis();
    const t = clamp(geo.invert(p).t);
    const step = h.step ?? index(t);
    if (selected(step) && !shift) {
      begin({ type: "pull", grab: p, p });
    } else if (slicing || shift) {
      hover = null;
      selection = cut(step, 0, length);
      begin({ type: "select", anchor: step, last: t, turn: 0, grab: p, rim: p, origin: t });
    } else {
      selection = null;
      sync();
    }
    return;
  }
  if (h.folder) {
    branch(h.side, h);
    return;
  }
  if (h.id !== view) {
    if (shift && !selection && !slicing && e.button === 0) {
      cue(h.id);
      return;
    }
    if (e.button === 2) {
      pin(h.id);
      return;
    }
    if (h.r) begin({ type: "node", p, h });
    else go(h.id);
    return;
  }
  if (tracing && h.step !== undefined && !selection && !slicing && !shift && e.button === 0) {
    locked = !locked || held !== h.step;
    held = cursor = h.step;
    showSource();
    hover = null;
    hints();
    wake();
    return;
  }
  if (h.edge && !shift) {
    just = h.edge.id;
    begin({
      type: "trim",
      edge: h.edge,
      side: h.side,
      original: { ...h.edge.input },
      last: geo.invert(p).t,
      turn: 0,
      prev: structuredClone(data),
    });
    return;
  }
  if (!item() || h.hub) {
    if (item()) audition();
    else cue();
    return;
  }
  const a = item();
  if (
    !shift &&
    !selection &&
    !slicing &&
    e.button === 0 &&
    h.member === undefined &&
    a.n.input &&
    a.inherited[h.step] &&
    Object.hasOwn(a.n.notes, mod(h.step - a.n.phase, a.length))
  ) {
    const at = (n) => noteZ(n, a.n.voice, base[view] ?? mid(a.n.voice));
    const gap = Math.abs(h.z - at(a.inherited[h.step]));
    if (gap * geo.half < 8 && (!a.slots[h.step] || gap < Math.abs(h.z - at(a.slots[h.step])))) {
      edit(() => editSlot(a, h.step, undefined));
      return;
    }
  }
  if (e.button === 2) {
    edit(() => editSlot(a, h.step, null));
    return;
  }
  cursor = h.step;
  const old = a.slots[cursor];
  if (e.altKey) {
    edit(() => editSlot(a, cursor, undefined));
    return;
  }
  const n = old ?? noteAt(h.z);
  begin({
    type: "note",
    p,
    old,
    touch: e.pointerType === "touch",
    prev: structuredClone(data),
    pitch: n.notes[0],
    member: h.member,
    step: cursor,
  });
  if (!old) setNote(cursor, n);
  listen(n);
}
function move(p) {
  const d = drag;
  if (d.type === "detail") return detail.move(p);
  if (d.type === "signal") {
    if (d.changed || dist(p, d.p) > 3) {
      const text = changeControl(d.control, d.knobs, d.patch, d.text, d.p, p);
      if (item().n.instrument !== text) {
        const part = item().n;
        const previous = part.instrument;
        part.instrument = text;
        try {
          update();
          d.changed = true;
          showSource();
        } catch (err) {
          part.instrument = previous;
          update();
          say(err.message);
        }
      }
    }
  } else if (d.type === "trim") {
    const t = geo.invert(p).t,
      n = item().length,
      a = d.original;
    d.turn += geo.amount ? t - d.last : mod(t - d.last + 0.5, 1) - 0.5;
    d.last = t;
    const max = a.mode === "chain" ? Math.min(n, 128 - model.table.get(a.b).length) : n;
    const limit = geo.amount ? Math.min(max, d.side ? n - a.start : a.start + a.count) : max;
    const count = clamp(a.count + (d.side ? 1 : -1) * Math.round(d.turn * n), 1, limit);
    d.edge.input = { ...a, count, start: mod(a.start + (d.side ? 0 : a.count - count), n) };
    update();
  } else if (d.type === "node") {
    if (dist(d.p, p) > 5) {
      d.moved = true;
      places[view + "/" + d.h.id] = {
        mobile: !!d.h.compact,
        x: clamp(d.h.x + p.x - d.p.x, d.h.r + 10, W - d.h.r - 10) / W,
        y: clamp(d.h.y + p.y - d.p.y, d.h.r + 78, H - d.h.r - 133) / H,
      };
    }
  } else if (d.type === "select") {
    if (outside(p, 24) && dist(p, d.grab) > 34) {
      drag = { type: "pull", grab: d.rim, p };
      slicing = false;
      move(p);
      hints();
      return;
    }
    if (!outside(p, 0)) d.rim = p;
    const { length, at, sweep } = axis();
    const t = clamp(geo.invert(p).t);
    if (!geo.amount) {
      d.turn += mod(t - d.last + 0.5, 1) - 0.5;
      d.last = t;
      const delta = sweep(d.anchor, d.origin, d.turn);
      selection = cut(d.anchor, delta, length);
    } else {
      const k = at(t, geo.amount);
      selection = cut(d.anchor, k - d.anchor, length);
    }
  } else if (d.type === "pull") {
    d.p = p;
    if (!item()) {
      wake();
      return;
    }
    if (branchUnderPointer(p)) {
      clearChoice();
      wake();
      return;
    }
    const nearby = [...nodes, ...moons]
      .filter((o) => !o.main && o.role !== "Sound" && o.id !== view && model.table.has(o.id))
      .sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (
      orbit &&
      (dist(orbit.node, p) > orbit.radius + 43 ||
        (nearby?.id !== orbit.node.id && nearby && dist(nearby, p) < nearby.r))
    )
      clearChoice();
    if (!orbit && nearby && dist(nearby, p) < nearby.r + 75) orbit = orbitFor(nearby);
    previewAt(orbit?.choices.find((b) => dist(b, p) < b.r + 6));
  } else if (d.type === "note" && dist(d.p, p) > 3) {
    const z = geo.invert(p).z;
    const voice = item().n.voice;
    const adjusted =
      (d.touch || d.member !== undefined) && d.old
        ? noteZ(d.old, voice, base[view] ?? mid(voice), d.member) + z - geo.invert(d.p).z
        : z;
    const n = noteAt(adjusted, d.old, d.member);
    if (n.notes[0] !== d.pitch || drums(item().n.voice)) {
      d.changed = true;
      d.pitch = n.notes[0];
      setNote(d.step, n);
      if (!drums(item().n.voice)) listen(n);
    }
  }
  hints();
  wake();
}
function pointerMove(e) {
  if (drag) move(point(e));
  else {
    if (lens) return;
    hover = hit(point(e));
    if (tracing && !locked && hover?.step !== undefined) held = cursor = hover.step;
    sky.style.cursor =
      !data.sections.length || hover?.corner || hover?.hub || hover?.folder
        ? "pointer"
        : hover?.control || hover?.r
          ? "grab"
          : hover?.step !== undefined
            ? "crosshair"
            : hover
              ? "pointer"
              : "default";
    hints();
    wake();
  }
}
function pointerUp(e) {
  if (!drag) return;
  move(point(e));
  const d = drag;
  drag = null;
  if (d.type === "detail") return detail.finish();
  if (d.type === "node" && !d.moved) go(d.h.id);
  if (d.type === "select") slicing = false;
  if (d.type === "trim") record(d.prev);
  if (d.type === "signal") {
    if (d.changed) {
      if (d.text !== item().n.instrument) record(d.prev);
    } else {
      const key = { wave: "rotation", envelope: "decay", delay: "delay", reverb: "reverb" }[d.control.kind];
      showDefinition(true, d.knobs[key]);
    }
    return;
  }
  if (d.type === "pull") {
    clearDwell();
    if (
      item() &&
      ((d.branchAt && dist(d.p, d.branchAt) < 8) || nodes.some((n) => n.folder && dist(n, d.p) < n.r + 8))
    ) {
      clearChoice();
      sync();
      return;
    }
    const picked = choice;
    clearChoice();
    if (picked) link(picked.mode, picked.target);
    else if (outside(d.p, 10) && dist(d.grab, d.p) > 10) {
      if (item()) link("slice", null, sec(), 0, d.p);
      else extract(d.p);
    }
  }
  if (d.type === "note" && (!d.old || d.changed)) record(d.prev);
  sync();
}
sky.onwheel = (e) => {
  if (e.ctrlKey) return;
  if (source.unfinished() || drag || lens || navigating) return;
  const h = hit(point(e));
  if (!h) return;
  e.preventDefault();
  if (h.folder || h.corner) return;
  if (h.id !== view && h.r) {
    resizePart(h.id, Math.exp(-e.deltaY * 0.001));
    return;
  }
  if (item() && h.step !== undefined) {
    const value = item().slots[h.step];
    if (value?.notes.length > 1 && h.member !== undefined && !drums(item().n.voice)) {
      const next = tune(value, h.member, 0, -6 * Math.sign(e.deltaY));
      edit(() => editSlot(item(), h.step, next));
    } else changeVelocity(h.step, -0.05 * Math.sign(e.deltaY));
  }
};
sky.oncontextmenu = (e) => e.preventDefault();
let beforeDetail;
let lens;
const compactFocus = () => W < 700 || H > W * 1.05;
const easeFocus = (k) => k * k * (3 - 2 * k);
function focusMotion(t, main) {
  if (!lens) return;
  if (
    lens.id !== view ||
    !item() ||
    cursor >= item().length ||
    selection ||
    tracing ||
    travel ||
    transition
  ) {
    lens = null;
    return;
  }
  const opening = detail.visible();
  const span = matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : main.bend ? 420 : 720;
  const duration = span * (opening ? 1 - lens.from : lens.from * 0.8);
  const k = duration ? clamp((t - lens.time) / duration) : 1;
  const progress = lens.manualZoom ?? mix(lens.from, opening ? 1 : 0, k);
  lens.progress = progress;
  if (!opening && k === 1) {
    if (lens.restoreCursor !== undefined) {
      cursor = lens.restoreCursor;
      showSource();
    }
    lens = null;
    return;
  }
  const start = main.bend ? 0 : 0.32;
  const sweep = span ? easeFocus(clamp((t - lens.slide) / lens.slideTime)) : 1;
  const center = mix(lens.center, cursor, sweep);
  lens.displayed = center;
  const anchor = detail.anchor();
  const target = drums(item().n.voice)
    ? velocityUnits(anchor)
    : (anchor.notes[detail.voice()] ?? anchor.notes[0]);
  if (lens.target !== target) {
    lens.valueFrom = lens.value ?? target;
    lens.target = target;
    lens.pan = t;
  }
  const pan =
    span && !(drums(item().n.voice) && detail.active()) ? easeFocus(clamp((t - lens.pan) / 175)) : 1;
  lens.value = mix(lens.valueFrom, target, pan);
  if (pan < 1) wake();
  if ((k < 1 && lens.manualZoom === undefined) || sweep < 1) wake();
  const a = item();
  const fraction = cursor / a.length;
  const z = noteZ(anchor, a.n.voice, base[view] ?? mid(a.n.voice), detail.voice());
  const turn = easeFocus(clamp(progress / 0.48));
  // Carry the held spoke to noon by the shorter path. The part itself
  // keeps its phase, so the overview and the sound do not turn with us.
  const origin = dial(main).point(fraction, z);
  if (!main.bend) main.rotation = (fraction > 0.5 ? 1 - fraction : -fraction) * turn;
  const projected = dial(main).point(fraction, z);
  main.x += mix(origin.x, main.x, turn) - projected.x;
  main.y += mix(origin.y, main.y, turn) - projected.y;
  const curl = span ? clamp((t - lens.foldTime) / 430) : 1;
  if (curl < 1) wake();
  lens.curve = lens.manualCurve ?? mix(lens.previousCurve, lens.goal, easeFocus(curl));
  // Return to the projection we came from, even after toggling in detail.
  const curve = mix(main.bend ? 0 : 1, lens.curve, easeFocus(clamp((progress - start) / (1 - start))));
  return {
    amount: easeFocus(clamp((progress - start - 0.06) / (1 - start - 0.06))),
    blend: easeFocus(clamp((progress - start) / (main.bend ? 0.105 : 0.25))),
    fade: easeFocus(clamp(progress / 0.38)),
    compact: compactFocus(),
    member: detail.voice(),
    anchor,
    curve,
    value: lens.value,
    settled: Math.min(pan, sweep),
    center,
  };
}
function advance(steps) {
  inspect(mod(cursor + steps, item().length), 0, false, undefined, steps);
}
const pianoKeys = "awsedftgyh;jk";
function keyNote(key) {
  const offset = pianoKeys.indexOf(key);
  if (offset >= 0)
    return drums(item().n.voice)
      ? drumHit(item().n.voice)
      : note((base[view] ?? mid(item().n.voice)) + offset);
}

function soundDetail(h) {
  // A continuous sweep should not accumulate a choir of previous pitches.
  audio.single({ ...h, i: view, step: cursor, len: h.len / 16, detail: true });
}
const detail = closeup($("closeup"), {
  fold() {
    lens.previousCurve = lens.curve;
    lens.goal = 1 - lens.goal;
    lens.foldTime = performance.now();
    wake();
    return lens.goal === 1;
  },
  advance,
  keyNote,
  openSky: (p) => !navigating && !drag && !wheel.visible() && (compactFocus() || !moonAt(moons, model, p)),
  focus: inspect,
  outside(e) {
    const corner = !compactFocus() && moonAt(moons, model, point(e));
    detail.close();
    if (corner) {
      lens = null;
      pointerDown(e, false);
    }
  },
  wake,
  preview(h) {
    if (!beforeDetail) {
      beforeDetail = structuredClone(data);
    }
    setNote(cursor, h);
    soundDetail(h);
  },
  hear(h) {
    soundDetail(h);
    wake();
  },
  commit(h) {
    if (beforeDetail) {
      const previous = beforeDetail;
      beforeDetail = null;
      record(previous);
    } else edit(() => editSlot(item(), cursor, h));
  },
  restore() {
    if (beforeDetail) {
      data = beforeDetail;
      beforeDetail = null;
      update();
      showSource();
      if (item().slots[cursor]) soundDetail(item().slots[cursor]);
    }
  },
  dismiss() {
    if (lens) {
      lens.from = lens.progress;
      lens.time = performance.now();
    }
    hover = null;
    hints();
    wake();
  },
});
function inspect(step, member = 0, quiet = false, suggestion, steps) {
  const a = item(),
    h = a?.slots[step];
  if (
    !a ||
    step < 0 ||
    step >= a.length ||
    selection ||
    slicing ||
    arranged ||
    tracing ||
    transition ||
    travel
  )
    return;
  $("phrase").blur();
  hover = null;
  toast = "";
  const now = performance.now();
  const lastPitch = detail.visible() ? detail.anchor().notes[detail.voice()] : undefined;
  const rhythm = drums(a.n.voice);
  const anchor =
    h ??
    suggestion ??
    (rhythm
      ? drumHit(a.n.voice, detail.visible() ? strength(detail.anchor()) : undefined)
      : note(lastPitch ?? base[view] ?? mid(a.n.voice)));
  if (!h || rhythm) member = 0;
  if (detail.visible() && lens) {
    const delta = steps ?? mod(step - cursor + a.length * 0.5, a.length) - a.length * 0.5;
    lens.center = step + clamp((lens.displayed ?? cursor) - cursor - delta, -3, 3);
    lens.displayed = lens.center;
    lens.slideTime = steps === undefined ? 320 : 155;
    lens.slide = now;
  } else {
    const curve = bends[view] ? 0 : 1;
    lens = {
      time: now,
      from: 0,
      progress: 0,
      id: view,
      center: step,
      slideTime: 320,
      slide: now,
      curve,
      previousCurve: curve,
      goal: curve,
      foldTime: now,
    };
  }
  cursor = step;
  detail.open(
    anchor,
    member,
    step,
    a.n.name,
    lens.goal === 1,
    !h,
    rhythm ? instruments[a.n.voice].name : undefined,
  );
  if (h && !quiet) soundDetail(h);
  showSource();
  hints();
  wake();
}
document.addEventListener(
  "pointerdown",
  (e) => {
    if (navigating && e.target !== sky && !$("closeup").contains(e.target)) cancelPointers();
    if (!detail.visible() || $("closeup").contains(e.target)) return;
    if (detail.active()) {
      if (e.target !== sky || !drag) {
        if (drag) cancelPointers();
        else detail.close();
      }
      return;
    }
    if (!$("play").contains(e.target)) detail.close();
  },
  true,
);
// View gestures own only the projection. Neither the phrase nor its clock
// changes when the hand turns, retracts, or lets go.
let navigating = false;
function closestNote(p) {
  const a = item(),
    basePitch = base[view] ?? mid(a.n.voice);
  const cell = hit(p);
  if (cell?.step !== undefined && (drums(a.n.voice) || !a.slots[cell.step]))
    return { step: cell.step, member: 0, suggestion: cell.preview };
  let closest;
  a.slots.forEach((h, step) => {
    h?.notes.forEach((_, member) => {
      const q = geo.point(step / a.length, noteZ(h, a.n.voice, basePitch, member));
      const distance = dist(q, p);
      if (!closest || distance < closest.distance) closest = { step, member, distance };
    });
  });
  return closest ?? { step: cursor, member: 0 };
}
// Zoom follows containment. Borrowed phrases still belong to their own section.
function childAt(p) {
  const h = p ? hit(p) : hover;
  if (h?.folder) return h;
  const children = scope().children;
  if (children) {
    const child =
      children.find((s) => s.id === h?.id) ??
      children.find((s) => s.start <= pos && pos < s.end) ??
      children[0];
    return child?.id;
  }
  const parts = sec().parts;
  return [h?.lane, h?.id, previousPart].find((id) => parts.includes(id)) ?? parts[0];
}
let approach;
function approachLevel({ next, amount, inward }, objects, corners) {
  const main = objects[0];
  const target =
    objects.slice(1).find((n) => n.id === next) ?? corners.find((n) => n.id === next && n.role !== "Sound");
  if (target) {
    const { x, y, r } = main;
    main.x += (x - target.x) * amount * 0.16;
    main.y += (y - target.y) * amount * 0.16;
    target.x = mix(target.x, x, amount * 0.36);
    target.y = mix(target.y, y, amount * 0.36);
    target.r = mix(target.r, r, amount * 0.27);
  }
  main.r *= 1 - amount * (inward ? 0.24 : 0.42);
}

function hierarchyTarget(p, inward) {
  const folder = !inward && trail.length ? trail.at(-1) : null;
  const target = inward ? childAt(p) : ancestor();
  if (!folder && (!target || target === view)) return;
  return { folder, target, next: target?.folder ? target.id : target, inward, crossAt: 0.5 };
}
function enterLevel({ target, folder }) {
  if (folder) return collapse(folder);
  if (target.folder) return branch(target.side, target);
  go(target, stack.at(-1)?.id === target ? stack.pop() : false);
}

function zoomGesture(p) {
  const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
  navigating = true;
  hover = null;
  detail.releaseWheel();

  function refresh() {
    transition = null;
    refreshGeometry();
  }
  function capture() {
    return {
      view,
      cursor,
      previousPart,
      paths: structuredClone(paths),
      trail: [...trail],
      history: [...stack],
      focus: detail.visible() ? { show: detail.remember(), lens: { ...lens } } : null,
    };
  }
  function restore(stop) {
    clear();
    view = stop.view;
    cursor = stop.cursor;
    previousPart = stop.previousPart;
    paths = structuredClone(stop.paths);
    trail = [...stop.trail];
    stack.splice(0, stack.length, ...stop.history);
    if (stop.focus) {
      lens = { ...stop.focus.lens, from: 1, progress: 1, manualZoom: 1 };
      stop.focus.show(item().n.name, !!lens.goal);
    }
    refresh();
    sync();
  }
  const path = zoomPath({
    capture,
    restore,
    plan(inward) {
      refresh();
      if (detail.visible()) return inward ? undefined : { note: true, inward, crossAt: 1 };
      if (item() && inward) {
        return { note: true, inward, crossAt: 0, target: closestNote(p), cursor };
      }
      const edge = hierarchyTarget(p, inward);
      if (!edge) return;
      // Both halves meet at the same pose, regardless of skipped input frames.
      const objects = nodes.map((n) => ({ ...n })),
        corners = moons.filter((o) => o.role !== "Sound").map((o) => ({ ...o }));
      approachLevel({ ...edge, amount: 1 }, objects, corners);
      return { ...edge, midpoint: [...objects, ...corners] };
    },
    enter(edge) {
      if (edge.note) {
        if (edge.inward) {
          const target = edge.target;
          inspect(target.step, target.member, true, target.suggestion);
          lens.manualZoom = 1;
        } else {
          detail.close();
          lens = null;
        }
      } else enterLevel(edge);
      refresh();
    },
    preview(edge, progress) {
      if (edge.note) {
        lens.manualZoom = edge.inward ? progress : 1 - progress;
        lens.restoreCursor = edge.cursor;
      } else if (!reduced) {
        if (progress < 0.5) approach = { ...edge, amount: progress * 2 };
        else transition = { old: edge.midpoint, navigate: true, manual: 2 * progress - 1 };
      }
    },
    settle(cancelled) {
      navigating = false;
      const halfway = approach || transition;
      approach = transition = null;
      if (lens) {
        const amount = cancelled ? 1 : lens.manualZoom;
        lens.manualZoom = undefined;
        lens.progress = amount;
        if (amount < 0.5) {
          lens.settling = true;
          detail.close();
          if (reduced || !amount) {
            cursor = lens.restoreCursor ?? cursor;
            lens = null;
          }
        } else {
          lens.restoreCursor = undefined;
          lens.from = reduced ? 1 : amount;
          lens.time = performance.now();
        }
      } else if (!cancelled && halfway && !reduced) {
        transition = {
          old: [...nodes, ...moons],
          start: performance.now(),
          duration: 145,
          navigate: true,
          settling: true,
        };
      }
      sync();
    },
  });
  return {
    move(delta) {
      approach = transition = null;
      if (lens) lens.manualZoom = 1;
      path.move(delta);
      wake();
    },
    end: path.end,
  };
}

function navigationGesture(kind, p) {
  if (kind === "zoom") return zoomGesture(p);
  const focused = detail.visible(),
    id = view;
  const originalShape = focused ? lens.goal : 1 - (bends[id] ?? 0);
  let value = originalShape;
  navigating = true;
  hover = null;
  detail.releaseWheel();
  return {
    move(delta) {
      if (view !== id || (focused && !lens)) return;
      value = clamp(originalShape + delta);
      if (focused) lens.manualCurve = value;
      else bends[id] = 1 - value;
      wake();
    },
    end(cancelled) {
      navigating = false;
      if (view !== id) return;
      const instant = cancelled || matchMedia("(prefers-reduced-motion:reduce)").matches;
      const goal = cancelled ? originalShape : Math.round(value);
      if (focused && lens) {
        lens.manualCurve = undefined;
        lens.previousCurve = instant ? goal : value;
        lens.foldTime = performance.now();
        lens.goal = goal;
        detail.shape(!!goal);
      } else if (!focused) {
        if (instant || value === goal) bends[id] = 1 - goal;
        else travel = { start: performance.now(), from: 1 - value, to: 1 - goal, duration: 220 };
      }
      wake();
    },
  };
}
// A new contact takes precedence over the last fraction of a released pinch.
function interruptSettling() {
  if (transition?.settling) {
    transition = null;
    refreshGeometry();
    wake();
  }
  if (lens?.settling && !detail.visible()) {
    cursor = lens.restoreCursor ?? cursor;
    lens = null;
    refreshGeometry();
    showSource();
    wake();
  }
}
const cancelPointers = pointers(sky, $("closeup"), {
  canNavigate() {
    interruptSettling();
    return (
      data.sections.length > 0 &&
      !!geo &&
      !arranged &&
      !slicing &&
      !selection &&
      !tracing &&
      !travel &&
      !transition &&
      !drag &&
      !wheel.visible() &&
      !source.unfinished() &&
      (!lens || detail.visible()) &&
      !detail.active()
    );
  },
  releaseNote() {
    if (drag?.type === "detail") drag = null;
    detail.cancel();
  },
  navigate: navigationGesture,
  onNote(e) {
    if (e.button !== 0 || e.shiftKey || e.altKey || !item() || selection || slicing || tracing) return false;
    const h = contactHit(e);
    return (
      h?.step !== undefined && (h.member !== undefined || !item().slots[h.step] || drums(item().n.voice))
    );
  },
  inspect(e) {
    const h = contactHit(e);
    inspect(h.step, h.member, false, h.preview);
    detail.begin(point(e));
    begin({ type: "detail" });
  },
  hub: (e) =>
    (e.type === "pointermove" || e.button === 0) &&
    !e.shiftKey &&
    !lens &&
    !drag &&
    !transition &&
    !travel &&
    !!contactHit(e)?.hub,
  openWheel() {
    $("phrase").blur();
    hover = null;
    actions();
    wake();
    return wheel.begin();
  },
  steer: wheel.aim,
  choose: wheel.release,
  dismiss: wheel.close,
  ready() {
    interruptSettling();
    return !lens && !source.unfinished() && !transition && !travel && !drag && !wheel.visible();
  },
  start: pointerDown,
  move: pointerMove,
  finish: pointerUp,
  cancel: () => {
    if (drag?.type === "detail") {
      drag = null;
      detail.close();
    } else if (drag) up();
  },
  play,
  fold: (open) => {
    if (!arranged && !drag && !!bends[view] !== open) fold();
  },
  hold: holdContact,
  hint: (e) => {
    if (!e) {
      hover = null;
      hints();
      wake();
      return;
    }
    hover = contactHit(e);
    $("hints").textContent =
      hover?.step !== undefined
        ? "Lift for note actions · Sweep to slice"
        : hover?.lane || (hover && !hover.r && !hover.corner && !hover.hub && !hover.control)
          ? "Sweep to slice · Lift for actions"
          : "Lift for actions";
    wake();
  },
});
sky.onpointerleave = () => {
  hover = null;
  hints();
  wake();
};
function input(hit) {
  const a = item();
  edit(() => editSlot(a, cursor, hit));
  if (hit) listen(hit);
  cursor = (cursor + 1) % a.length;
  showSource();
  wake();
}
globalThis.onkeydown = (e) => {
  if (
    e.target.tagName === "INPUT" ||
    (e.repeat && !(detail.visible() && e.key.startsWith("Arrow"))) ||
    e.isComposing
  )
    return;
  if (navigating) {
    if (e.key === "Escape") cancelPointers();
    return;
  }
  if (e.key === "Escape" && (drag || wheel.steering())) {
    cancelPointers();
    return;
  }
  if (detail.key(e)) {
    e.preventDefault();
    return;
  }
  if (source.unfinished()) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      play();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      source.reset();
    }
    return;
  }
  if (drag) return;
  if (e.key === "`" && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    if (wheel.visible()) wheel.close();
    toggleSource();
    return;
  }
  if (e.key === "Escape" && source.active() && !wheel.visible() && !selection && !slicing) {
    e.preventDefault();
    toggleSource();
    sky.focus();
    return;
  }
  if (e.target === $("phrase")) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      play();
    }
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
  }
  const k = e.key.toLowerCase();
  if (wheel.visible() && (e.ctrlKey || e.metaKey || e.altKey)) return;
  if (wheel.key(k, e)) {
    e.preventDefault();
    return;
  }
  if (k === "q" && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    actions();
    return;
  }
  if (e.metaKey || e.ctrlKey) {
    if (k === "z") {
      e.preventDefault();
      undo(e.shiftKey);
    }
    return;
  }
  if (k === "escape") {
    up();
    return;
  }
  if (k === " ") {
    e.preventDefault();
    play();
    return;
  }
  if (k === "tab") {
    e.preventDefault();
    if (!arranged && !hover?.folder) pin(model.table.has(hover?.id) ? hover.id : view);
    return;
  }
  if (k === "enter") {
    cue(hover?.id && !hover.folder ? hover.id : view);
    return;
  }
  if (arranged) return;
  if (
    (k === "-" || k === "=" || k === "+") &&
    !transition &&
    !travel &&
    !selection &&
    !slicing &&
    !tracing &&
    data.sections.length
  ) {
    const inward = k !== "-";
    if (item() && inward) {
      inspect(hover?.step ?? cursor, hover?.member ?? 0, false, hover?.preview);
    } else {
      const target = hierarchyTarget(null, inward);
      if (target) enterLevel(target);
    }
    return;
  }
  if (k === "l") {
    $("loop").click();
    return;
  }
  if (k === "t" && item() && !selection && !slicing && e.shiftKey) {
    trace();
    return;
  }
  if (k === "u") {
    fold();
    return;
  }
  if (!item()) return;
  if (k === "v") {
    inspect(hover?.step ?? cursor, hover?.member ?? 0, false, hover?.preview);
    return;
  }
  if (k === "i" && item().n.input) {
    edit(() => editSlot(item(), hover?.step ?? cursor, undefined));
    return;
  }
  if (k === "arrowright" || k === "arrowleft") {
    cursor = mod((tracing ? (held ?? cursor) : cursor) + (k === "arrowright" ? 1 : -1), item().length);
    if (tracing) {
      held = cursor;
      locked = true;
      hover = null;
      hints();
    }
    showSource();
    wake();
    return;
  }
  const i = item().n.voice;
  if (!drums(i) && (k === "z" || k === "x")) {
    base[view] = clamp((base[view] ?? mid(i)) + (k === "z" ? -12 : 12), 24, 84);
    wake();
    return;
  }
  if (k === "." || k === "backspace") {
    if (k === "backspace") cursor = mod(cursor - 1, item().length);
    input(null);
    if (k === "backspace") cursor = mod(cursor - 1, item().length);
    return;
  }
  const played = keyNote(k);
  if (played) input(played);
};
$("actions").onclick = () => actions();
$("file").onclick = files;
$("play").onclick = play;
$("undo").onclick = () => undo();
$("redo").onclick = () => undo(true);
$("arrange").onclick = () => {
  arranged = !arranged;
  clear();
  sync();
};

$("solo").onclick = () => {
  solo = null;
  publish();
  sync();
};
$("loop").onclick = () => {
  loop = !loop && view !== "root" ? scope().id : null;
  audio.setLoop(bounds());
  sync();
};
$("bpm").onchange = (e) => edit(() => (data.bpm = clamp(Math.round(+e.target.value), 40, 200)));
$("bpm").onkeydown = (e) => {
  if (e.key === "Enter") e.target.blur();
};
globalThis.onresize = () => {
  cancelPointers();
  detail.close();
  resize();
};
resize();
publish();
if (item()) audio.seek(item().start);
sync();
