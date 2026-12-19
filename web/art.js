import { clamp, dist, mix, noteProjection, projection, TAU } from "./bend.js";
import { strength as hitStrength, velocityRadius, velocityUnits } from "./compiled/rhythm.js";
import { cycleFor, oscillator } from "./compiled/sound.js";
import { drums, inputs, stepAt, strikeAt } from "./garden.js";
import { instruments, mod, pitchName } from "./score.js";

const c = document.getElementById("sky").getContext("2d");
export const ink = "#edf3fa",
  soft = "#99afc9",
  gold = "#f0c78d",
  mint = "#86edd6";
const sans = '"Avenir Next", system-ui, sans-serif',
  mono = '"SF Mono",Menlo,monospace';

function alpha(a, f) {
  const old = c.globalAlpha;
  c.globalAlpha *= clamp(a);
  f();
  c.globalAlpha = old;
}
function stroke(color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function dot(x, y, r, color, w) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  if (w) stroke(color, w);
  else {
    c.fillStyle = color;
    c.fill();
  }
}
function glow(x, y, r, color, strength) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(0.27, color + "87");
  g.addColorStop(1, color + "00");
  alpha(strength, () => dot(x, y, r, g));
}
function type(label, x, y, col, size = 12, face = mono, weight = 500, spacing = 0, halo = false) {
  c.font = weight + " " + size + "px " + face;
  c.letterSpacing = spacing + "px";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = col;
  if (halo) {
    c.save();
    c.lineWidth = 7;
    c.strokeStyle = "#101929";
    c.strokeText(label, x, y);
    c.restore();
  }
  c.fillText(label, x, y);
}
function star(x, y, r, color, lit) {
  glow(x, y, r * 4, color, lit ? 0.78 : 0.31);
  dot(x, y, r, color);
  if (lit) dot(x, y, r * 0.57, "#fff9dd");
}

// Geometry for both orientations. t follows the music. z is the layer or pitch.
const xy = (p) => [p.x, p.y];
function line(a, b, color, w = 1) {
  c.beginPath();
  c.moveTo(...xy(a));
  c.lineTo(...xy(b));
  stroke(color, w);
}
function segment(g, from, to, z, move = true) {
  const n = 1 + Math.ceil(Math.abs(to - from) * (1 - g.amount) * 112);
  for (let j = 0; j <= n; j++) {
    const p = g.point(mix(from, to, j / n), z);
    if (move && !j) c.moveTo(...xy(p));
    else c.lineTo(...xy(p));
  }
}
function rail(g, z, col, w = 1, start = 0, end = 1) {
  c.beginPath();
  segment(g, start, end, z);
  stroke(col, w);
}
function band(g, lo, hi, z, depth, col, border) {
  c.beginPath();
  segment(g, lo, hi, z + depth / 2);
  segment(g, hi, lo, z - depth / 2, false);
  c.closePath();
  c.fillStyle = col;
  c.fill();
  if (border) stroke(border, 1);
}
function spoke(g, t, color, low = -1, high = 1, w = 1) {
  line(g.point(t, low), g.point(t, high), color, w);
}
function atText(g, t, z, title, color, size = 12) {
  const p = g.point(t, z);
  c.save();
  c.translate(p.x, p.y);
  const a = g.dir(t);
  c.rotate(a + (Math.cos(a) < 0 ? Math.PI : 0));
  type(title, 0, 0, color, size, mono, 560, 0.8);
  c.restore();
}
const timeDot = (g, t, z, r, col, live = false) => star(...xy(g.point(t, z)), r, col, live);
const stage = (g, from, to) => clamp((g.amount - from) / (to - from));
function hand(g, t, low = -1, high = 1, color = mint) {
  if (t < 0 || t > 1) return;
  const p = g.point(t, high);
  spoke(g, t, color + "e8", low, high, 1.75);
  glow(p.x, p.y, 15, color, 0.63);
  dot(p.x, p.y, 3.4, ink);
}
export function backdrop(w, h) {
  const ctx = document.getElementById("grain").getContext("2d");
  let seed = 661;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < (w * h) / 885; i++) {
    const x = rand() * w,
      y = rand() * h,
      z = rand() ** 7;
    ctx.fillStyle = "rgba(188,219,248," + (0.1 + 0.38 * z) + ")";
    ctx.beginPath();
    ctx.arc(x, y, 0.38 + z * 0.68, 0, TAU);
    ctx.fill();
    if (z > 0.96) {
      ctx.fillRect(x - 3, y - 0.27, 6, 0.54);
      ctx.fillRect(x - 0.27, y - 3, 0.54, 6);
    }
  }
}

export const hues = ["#f4b092", "#ceadff", "#8bd7ca", "#9dbcf4", "#f8c784", "#dd90b8"];
export const tint = (i) => hues[[0, 0, 0, 3, 3, 3, 1, 1, 1, 2, 2, 2][i]];
export const label = (x) => (x.length > 19 ? x.slice(0, 18) + "…" : x);
export const mid = (v) => ([9, 0, 1, 2, 6, 7, 8, 10, 11].includes(v) ? 60 : 36);
export const noteZ = (h, i, base, member = 0) =>
  drums(i)
    ? velocityRadius(hitStrength(h))
    : clamp(((h.notes[member] - base) * 1.72) / 24 - 0.86, -0.87, 0.87);
export const radial = (o, t, r) => ({ x: o.x + Math.sin(t * TAU) * r, y: o.y - Math.cos(t * TAU) * r });
export const direction = (o, p) => Math.atan2(p.x - o.x, o.y - p.y) / TAU;
export function dial(o) {
  const g = projection(
    {
      ...o,
      w:
        o.main && document.body.classList.contains("vertical")
          ? innerWidth * 0.88
          : Math.min(innerWidth * 0.49, o.r * 3.24),
      h: o.r * 1.38,
    },
    o.bend ?? 0,
  );
  if (!o.rotation) return g;
  return { ...g, point: (t, z) => g.point(t + o.rotation, z), dir: (t) => g.dir(t + o.rotation) };
}
const heat = (p) =>
  ["#80c3fb", "#a29ef5", "#c495ef", "#f1a8c9", "#faca91"][clamp(Math.floor((p - 51) / 7), 0, 4)];
function trace(g, slots, i, base, big, play, edits = {}, phase = 0, shadow = []) {
  const n = slots.length,
    steps = slots.flatMap((v, k) => (v ? [k] : [])),
    b = g.amount;
  const z = (h) => noteZ(h, i, base),
    r = g.box.r;
  const col = (h) => (drums(i) ? tint(i) : heat(h.notes[0]));
  if (big) {
    for (let j = 0; j < n; j++) {
      spoke(g, j / n, j % 4 ? "#afc6fe14" : "#c5dafe35");
      spoke(g, j / n, j % 4 ? soft : ink, j % 4 ? 0.95 : 0.89, 1);
      if (n < 21 || j % (n > 64 ? 8 : 4) === 0) {
        type(j + 1, ...xy(g.point(j / n, 1 + 14 / g.half)), j % 4 ? soft : ink, 10);
      }
    }
    if (!drums(i)) {
      for (let j = 0; j <= 24; j++) {
        const y = (j / 24) * 1.72 - 0.86;
        rail(g, y, j % 12 ? "#aabdec18" : "#b5c9ed5b", 0.75);
        if (j % 12 === 0) type(pitchName(base + j), ...xy(g.point(0.964, y)), soft, 10);
      }
    }
  }
  if (steps.length > 1) {
    for (const [j, k] of steps.entries()) {
      const to = steps[(j + 1) % steps.length],
        gap = mod(to - k, n);
      c.beginPath();
      for (let l = 0; l <= 18; l++) {
        const u = l / 18,
          t = (k + gap * u) / n;
        if (b > 0.01 && t > 1) break;
        const p = g.point(t, mix(z(slots[k]), z(slots[to]), 0.5 - 0.5 * Math.cos(Math.PI * u)));
        if (l) c.lineTo(p.x, p.y);
        else c.moveTo(p.x, p.y);
      }
      stroke(col(slots[k]) + (big ? "90" : "67"), big ? 1.6 : 1);
    }
  }
  for (let j = 0; j < n; j++) {
    const h = slots[j],
      t = j / n;
    if (drums(i)) dot(...xy(g.point(t, 0)), big ? 2 : 1, soft + "80");
    if (big && shadow[j] && Object.hasOwn(edits, mod(j - phase, n))) {
      const p = g.point(t, z(shadow[j]));
      if (!h || Math.abs(z(h) - z(shadow[j])) > 0.025) {
        if (h) line(p, g.point(t, z(h)), gold + "bd");
        dot(p.x, p.y, 5, "#0f1927");
        dot(p.x, p.y, 5, ink, 1.25);
      }
    }
    if (!h) continue;
    const y = z(h),
      v = drums(i) ? hitStrength(h) : (h.velocities?.[0] ?? h.velocity),
      d = big ? 3 + v * 5 : clamp(r * 0.05, 1.8, 4) * (0.5 + v * 0.7);
    if (drums(i)) spoke(g, t, col(h) + "b0", -0.86, y, 2);
    if (b > 0.2 && !drums(i)) band(g, t, Math.min(1, t + h.len / n), y, 0.055, col(h) + "af");
    if (big && !drums(i) && h.notes.length > 1) {
      const tones = h.notes.map((_, m) => noteZ(h, i, base, m));
      line(g.point(t, Math.min(...tones)), g.point(t, Math.max(...tones)), "#c9ceef99", 1.4);
      for (let m = 1; m < h.notes.length; m++) {
        const color = heat(h.notes[m]);
        if (b > 0.2) band(g, t, Math.min(1, t + h.len / n), tones[m], 0.055, color + "af");
        timeDot(
          g,
          t,
          tones[m],
          3 + (h.velocities?.[m] ?? h.velocity) * 5,
          color,
          play >= 0 && mod(play * n - j, n) < 0.84,
        );
      }
    }
    timeDot(g, t, y, d, col(h), play >= 0 && mod(play * n - j, n) < 0.84);
    if (Object.hasOwn(edits, mod(j - phase, n))) dot(...xy(g.point(t, y)), d + 2.7, gold, 1.5);
  }
}
function spanColor(model, s) {
  return s.children ? gold : hues[model.sections.indexOf(s) % hues.length];
}
export function partPhase(part, pos) {
  return pos >= part.start && pos < part.end ? stepAt(part, (pos - part.start) * 16) / part.length : -1;
}
export function draw(o, g, state, big = false) {
  const { x, y, r, id } = o;
  const { hover, model, playing, pos, selection, cursor, base } = state;
  const hot = hover?.id === id || state.just === id,
    amount = g.amount;
  const item = model.table.get(id),
    span = model.spans.get(id);
  const sec = span?.children ? null : span;
  const color = o.color ?? gold;
  const timing = item ?? span;
  const ticks = (pos - timing.start) * 16;
  const play = item
    ? partPhase(item, pos)
    : pos >= timing.start && pos < timing.end
      ? (pos - timing.start) / (timing.end - timing.start)
      : -1;
  const on = play >= 0 && playing;
  c.save();
  alpha(1 - stage(g, 0.02, 0.28), () => {
    glow(x, y, 1.52 * r, color, on ? 0.16 : hot ? 0.135 : 0.077);
    dot(x, y, r, "#0e1829");
  });
  band(g, 0, 1, 0, 2, "#121e31f5");
  rail(g, 1, color + (hot || on ? "fb" : "91"), hot ? 2 : 1.1);
  rail(g, -1, color + "66");
  let name = item?.n.name ?? span.name;
  let top = item ? model.mix[item.n.id].name : sec ? "Section" : id === "root" ? "Score" : "Passage",
    sub = item ? item.length + " steps" : span.bars + (span.bars === 1 ? " bar" : " bars");
  if (item) {
    const { n, length } = item;
    const low = base[id] ?? mid(n.voice);
    if (big) {
      const k = state.tracing ? state.held : (hover?.step ?? cursor);
      const h = item.slots[k];
      band(g, (k - 0.46) / length, (k + 0.46) / length, 0, 1.98, gold + "0a");
      rail(g, 1, gold, 2.5, (k - 0.47) / length, (k + 0.47) / length);
      if (hover?.step !== undefined) {
        const guess = hover.preview;
        name = h
          ? drums(n.voice)
            ? "Hit"
            : h.notes.map(pitchName).join(" ")
          : drums(n.voice)
            ? "Rest"
            : pitchName(guess.notes[0]);
        if (guess && !drums(n.voice)) {
          const z = noteZ(guess, n.voice, low, hover.member);
          rail(g, z, gold + "77", 1);
          dot(...xy(g.point(k / length, z)), 8.5, gold, 1.2);
        }
        top = "Step " + (k + 1);
        sub = h
          ? "vel " +
            (drums(n.voice)
              ? velocityUnits(h)
              : Math.round((h.velocities?.[hover.member] ?? h.velocity) * 127))
          : "Click to add";
      }
    }
    if (big && state.tracing && !selection) {
      const at = state.held,
        hit = item.slots[at];
      top = state.locked ? "Held · " + (at + 1) : "Step " + (at + 1);
      name = hit ? (drums(n.voice) ? "Hit" : hit.notes.map(pitchName).join(" ")) : "Rest";
      sub = n.name.slice(0, 16);
    }
    trace(g, item.slots, n.voice, low, big, on ? play : -1, n.input ? n.notes : {}, n.phase, item.inherited);
    if (big && state.member !== undefined && item.slots[cursor]) {
      const p = g.point(cursor / length, noteZ(item.slots[cursor], n.voice, low, state.member));
      glow(p.x, p.y, 23, gold, 0.55);
      dot(p.x, p.y, 12, gold, 1.8);
    }
    if (state.marks?.has(id)) {
      for (const j of state.marks.get(id)) {
        const h = item.slots[j];
        const p = g.point(j / item.length, h ? noteZ(h, n.voice, low) : 0);
        dot(p.x, p.y, big ? 12 : 7, mint, 1.6);
        glow(p.x, p.y, 20, mint, 0.4);
      }
    }
  } else if (sec) {
    const rows = big && state.layers?.length ? state.layers : sec.parts.map((id) => ({ id }));
    const count = rows.length;
    const collapsed = rows.some((entry) => entry.folder);
    for (let j = 0; j < sec.bars; j++) {
      spoke(g, j / sec.bars, ink + "36");
      if (big) type(j + 1, ...xy(g.point(j / sec.bars, 1 + 13 / g.half)), soft, 11);
    }
    rows.forEach((entry, i) => {
      const key = entry.id;
      const z = 1 - ((i + 0.5) * 2) / count;
      const over = big && (hover?.lane === key || hover?.id === key);
      if (collapsed) {
        const layers = (entry.members ?? [key]).map((id) => model.table.get(id));
        const clr = tint(layers[0].n.voice);
        if (over) {
          name = entry.name ?? layers[0].n.name;
          sub = layers.length + " voices";
          rail(g, z, clr + "25", (g.half / count) * 1.72);
        }
        rail(g, z, clr + "65", 1);
        const n = sec.bars * 16;
        const width = n > 64 ? 2 : 1;
        for (let j = 0; j < n; j += width) {
          let weight = 0;
          for (const part of layers) {
            if (part.n.mute) continue;
            for (let k = j; k < j + width; k++) {
              weight += (strikeAt(part, k)?.velocity ?? 0) * (part.n.accents?.[k] ?? 1);
            }
          }
          if (!weight) continue;
          const live = on && ticks >= j && ticks < j + width;
          const strength = Math.sqrt(weight / (layers.length * width));
          rail(
            g,
            z,
            clr + (live ? "ff" : strength > 0.48 ? "cd" : "89"),
            1 + strength * clamp((g.half / count) * 1.18, 4, 11),
            (j + width * 0.16) / n,
            (j + width * 0.84) / n,
          );
          if (live) timeDot(g, (j + 0.5 * width) / n, z, 4, clr, true);
        }
        return;
      }
      const part = model.table.get(key);
      const clr = big && state.layerName ? [tint(part.n.voice), gold, "#95bbf4"][i % 3] : tint(part.n.voice);
      rail(g, z, clr + "60", 1);
      alpha(part.n.mute ? 0.19 : 1, () => {
        for (let j = 0; j < sec.bars * 16; j++) {
          const h = strikeAt(part, j);
          if (!h || part.n.accents?.[j] === 0) continue;
          if (big) {
            timeDot(
              g,
              j / (sec.bars * 16),
              z,
              clamp(
                Math.min((r / count) * 0.14, ((r * (0.671 + 0.329 * z) * TAU) / (sec.bars * 16)) * 0.37),
                1.35,
                5,
              ) *
                (0.6 + h.velocity * 0.56),
              clr,
              on && ticks >= j && ticks < j + 0.87,
            );
          } else rail(g, z, clr + "cc", 1.5, j / (sec.bars * 16), (j + 0.7) / (sec.bars * 16));
        }
      });
      if (over) {
        rail(g, z, clr + "66", (g.half / count) * 1.75);
        name = part.n.name;
      }
    });
    if (big && state.layerName && !hover?.lane) {
      top = sec.name;
      name = state.layerName;
      sub = rows.length + " lanes";
    }
  } else {
    for (const s of span.children) {
      const a = (s.start - span.start) / span.bars,
        b = (s.end - span.start) / span.bars;
      const clr = spanColor(model, s),
        gap = Math.min(0.004, (b - a) * 0.06);
      const live = play >= a && play < b,
        lit = big && (hover?.id === s.id || state.just === s.id);
      band(g, a + gap, b - gap, 0.16, 1.59, clr + (lit ? "53" : live ? "44" : "25"), clr + "ab");
      rail(g, 0.97, lit ? gold : clr, live || lit ? 3 : 1, a + gap, b - gap);
      if (s.children) {
        for (const inner of s.children) {
          const start = (inner.start - span.start) / span.bars,
            end = (inner.end - span.start) / span.bars;
          rail(g, -0.81, spanColor(model, inner), big ? 3 : 1, start + gap / 2, end - gap / 2);
        }
      }
      if (big) {
        const width = (b - a) * mix(r * 4.4, g.box.w, amount);
        const size = clamp(width / (s.name.length * 0.7 + 1), 9, 15);
        const chars = Math.floor(width / (size * 0.7));
        const text = s.name.length <= chars ? s.name : chars > 3 ? s.name.slice(0, chars - 1) + "…" : "";
        atText(g, (a + b) / 2, 0.22, text, live || lit ? ink : clr, size);
        if (hover?.id === s.id) sub = s.name;
      }
      if (live && big && !hover) sub = s.name;
    }
  }
  if (big && selection) {
    const { count } = selection;
    const { unit } = state.axis;
    const [lo, hi] = state.axis.range(selection, amount);
    const ranges =
      hi > 1 && amount
        ? [
            [lo, 1],
            [0, hi - 1],
          ]
        : [[lo, hi]];
    for (const [l, h] of ranges) {
      band(g, l, h, 0, 1.98, gold + "2b");
      rail(g, 1, gold, 3, l, h);
      rail(g, -1, gold + "ac", 1.5, l, h);
      for (const t of [l, h]) {
        spoke(g, t, gold + "95");
        timeDot(g, t, 1, 4, gold, true);
      }
    }
    name = count + " " + unit + (count === 1 ? "" : "s");
    top = item ? "Fragment" : "Passage";
    sub = "Pull out";
  }
  if (on) hand(g, play);
  if (big) {
    alpha(1 - stage(g, 0, 0.33), () => {
      type(top.toUpperCase(), x, y - r * 0.134, color, clamp(r * 0.052, 9, 13), mono, 600, 1.2);
      type(label(name), x, y, ink, clamp((r * 0.87) / Math.max(7, name.length), 11, 26), sans, 570);
      type(sub, x, y + r * 0.125, soft, clamp(r * 0.05, 9, 12));
    });
    if (!document.body.classList.contains("choosing"))
      alpha(stage(g, 0.52, 0.97), () =>
        type(name + "  ·  " + sub, x, y - g.box.h / 2 - 38, ink, 14, sans, 550, 0, true),
      );
  } else if (!o.corner) {
    const chars = o.compact ? Math.max(3, Math.floor(o.compact / 7) - 1) : 19;
    type(
      name.length > chars ? name.slice(0, chars - 1) + "…" : name,
      x,
      y + r + 16,
      hot ? gold : ink,
      o.compact ? 11 : 13,
      sans,
      560,
    );
    if (!o.compact) type(o.caption ?? top, x, y + r + 33, color, 10, mono);
  }
  c.restore();
}
// Magnify the neighborhood of a single attack, including across the seam.
export function focusPhrase(g, state, width, height, motion) {
  const { amount: zoom, center, member } = motion;
  const { model, view, cursor, base, playing, pos } = state;
  const a = model.table.get(view),
    n = a.length,
    hit = motion.anchor;
  const low = base[view] ?? mid(a.n.voice);
  const small = width < 700;
  const compact = motion.compact;
  const radius = compact
    ? Math.min(width * 0.133, height * 0.087, 84)
    : Math.min(width * 0.065, height * 0.101, 99);
  const left = { x: width * (compact ? 0.225 : 0.132), y: compact ? 106 + radius : height * 0.438 };
  const right = { x: width - left.x, y: left.y };
  const top = compact ? Math.min(height - 234, left.y + 1.3 * radius + 77) : Math.max(114, height * 0.139);
  const bottom = height - 95;
  const x = width / 2,
    y = (top + bottom) * 0.5;
  const reach = Math.max(68, (bottom - top) / 2 - 32);
  const rhythm = drums(a.n.voice);
  const axisValue = (h, i) => (rhythm ? velocityUnits(h) : h.notes[i]);
  const selected = axisValue(hit, member);
  const widthSpan = width * (compact ? 0.47 : 0.269);
  const unit = clamp(widthSpan / 4.4, small ? 70 : 86, 107);
  const field = noteProjection(x, y, widthSpan, reach, unit, center, motion.curve);
  const extent = Math.ceil(field.edge(y + reach, widthSpan, Infinity));
  const displacement = (delta) => reach * Math.tanh((delta * Math.min(27, reach / 5)) / reach);
  // A fixed scale keeps neighboring accents still as the held hit moves.
  const velocityScale = Math.max(30, reach * 0.7) / 64;
  const railY = rhythm ? (v) => y - (v - 64) * velocityScale : (p) => y - displacement(p - motion.value);
  const phase = partPhase(a, pos);
  function path(from, to, project) {
    const count = Math.max(1, Math.ceil(Math.abs(to - from) * 6));
    c.beginPath();
    for (let i = 0; i <= count; i++) {
      const pt = project(mix(from, to, i / count));
      if (i === 0) c.moveTo(pt.x, pt.y);
      else c.lineTo(pt.x, pt.y);
    }
  }
  const reveal = clamp((zoom - 0.32) / 0.68);
  const opacity = (s, yy = y) => clamp((field.edge(yy) - Math.abs(s - center)) / 1.18);
  const points = [];
  const lanes = [];
  // Keep neighboring voices separated even at a unison or an extreme register.
  const order = rhythm
    ? [{ p: selected, m: 0 }]
    : hit.notes.map((p, m) => ({ p, m })).sort((l, r) => l.p - r.p);
  const held = order.findIndex((v) => v.m === member);
  lanes[member] = y;
  for (const dir of [-1, 1]) {
    const count = dir === 1 ? order.length - held - 1 : held;
    let last = 0;
    for (let i = 1; i <= count; i++) {
      const { m, p } = order[held + i * dir];
      const spacing = Math.min(46, (reach - 22) / count);
      const level = Math.min(
        reach - (count - i) * spacing,
        Math.max(Math.abs(displacement(p - selected)), last + spacing + (i === 1 ? 22 : 0)),
      );
      lanes[m] = y - dir * level;
      last = level;
    }
  }
  // Stretch the rails with the voicing. A pitch elsewhere in the phrase
  // stays level with the same pitch in a tightly spaced chord.
  const shifts = order.map(({ m, p }) => ({
    p,
    from: railY(p),
    to: mix(railY(p), lanes[m], motion.settled),
  }));
  function heightOf(p) {
    if (rhythm || p === selected) return railY(p);
    const j = shifts.findIndex((v) => v.p >= p);
    const left = shifts[j < 0 ? shifts.length - 1 : j - 1] ?? { from: y + reach, to: y + reach };
    const right = shifts[j] ?? { from: y - reach, to: y - reach };
    return mix(left.to, right.to, clamp((left.from - railY(p)) / Math.max(0.001, left.from - right.from)));
  }
  const heard = phase < 0 ? -1 : phase * n;
  const shifted = Math.round((center - heard) / n) * n + heard;
  const hero = { x, y };
  c.save();
  alpha(reveal, () => {
    for (const moon of [left, right]) {
      c.save();
      c.beginPath();
      c.setLineDash([1, 7]);
      c.moveTo(moon.x, moon.y);
      c.bezierCurveTo(moon.x, y, mix(moon.x, x, 0.54), y, x, y);
      stroke("#adcce43b");
      c.restore();
    }
  });
  const skyFade = clamp(zoom * 2.3);
  alpha(skyFade, () => {
    const feather = c.createLinearGradient(x - widthSpan, 0, x + widthSpan, 0);
    for (const [k, color] of [
      [0, "#b9cffa00"],
      [0.26, "#b9cffa22"],
      [0.5, "#b9cffa35"],
      [0.74, "#b9cffa22"],
      [1, "#b9cffa00"],
    ])
      feather.addColorStop(k, color);
    let lastLabel = Infinity;
    const labelAt = (yy) =>
      field.point(center - field.edge(yy, widthSpan - 14, rhythm ? bottom - 46 : Infinity), yy);
    const selectedLabel = labelAt(railY(selected));
    const ticks = rhythm
      ? [...new Set([1, 8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 104, 112, 120, 127, selected])].sort(
          (a, b) => a - b,
        )
      : Array.from({ length: 37 }, (_, i) => selected + i - 18).filter((p) => p >= 0 && p <= 127);
    for (const p of ticks) {
      const yy = heightOf(p);
      const strength = rhythm ? 1 : 1 - ((yy - y) / reach) ** 2;
      alpha(strength, () => {
        const ends = field.edge(yy);
        const z = noteZ(rhythm ? { velocity: p / 127 } : { notes: [p] }, a.n.voice, low);
        path(center - ends, center + ends, (j) => position(j, z, yy));
        stroke(feather, p === selected ? 1.8 : 0.8);
        const label = labelAt(yy);
        if (
          (rhythm ? p === selected || p === 1 || p === 127 || p % 16 === 0 : Math.abs(p - selected) <= 7) &&
          (p === selected ||
            (lastLabel - label.y > 15 && Math.abs(label.y - selectedLabel.y) > 15 && label.y < bottom - 40))
        ) {
          lastLabel = label.y;
          alpha(reveal, () =>
            type(
              rhythm ? String(p) : pitchName(p),
              label.x,
              label.y,
              p === selected ? gold : soft,
              11,
              mono,
              500,
              0,
              true,
            ),
          );
        }
      });
    }
    // Stop the spokes at the foot of the staff, above the action moons.
    c.save();
    c.beginPath();
    c.rect(0, 0, width, bottom - 28);
    c.clip();
    for (let j = Math.floor(center) - extent; j <= Math.ceil(center) + extent; j++) {
      alpha(opacity(j), () => {
        const col = mod(j, n) % 4 === 0;
        const from = position(j, 1, y - reach),
          to = position(j, -1, y + reach);
        line(from, to, j === cursor ? "#ffdea14a" : col ? "#a6c9fe24" : "#a6c9fe10");
        const label = field.point(j, top + 2);
        if (Math.abs(label.x - x) > 99 && Math.abs(label.x - x) < widthSpan + 12 && (!small || col))
          alpha(reveal, () => type(mod(j, n) + 1, label.x, label.y, soft, 11));
      });
    }
    if (playing && heard >= 0)
      alpha(reveal * opacity(shifted), () =>
        hand({ point: (_, z) => field.point(shifted, y - z * reach) }, 0),
      );
    c.restore();
  });
  const project = (step, m) => {
    const h = a.slots[mod(step, n)],
      p = axisValue(h, m);
    const startZ = noteZ(h, a.n.voice, low, m);
    const yy =
      step === cursor
        ? rhythm
          ? railY(motion.value)
          : mix(heightOf(p), lanes[m], motion.settled)
        : heightOf(p);
    const rank = order.findIndex((v) => v.m === m) - held;
    const tight =
      step === cursor && m !== member && (reach - 22) / (rank > 0 ? order.length - held - 1 : held) < 42;
    const stagger = tight && Math.abs(rank) % 2 === 0 ? 42 : 0;
    return { ...position(step, startZ, yy, stagger), startZ, yy, stagger };
  };
  function position(s, z, yy, stagger = 0) {
    const start = g.point(s / n, z),
      end = field.point(s, yy);
    return { x: mix(start.x, end.x + stagger, zoom), y: mix(start.y, end.y, zoom) };
  }
  // A rest has a position, but contributes neither a tail nor a melody point.
  for (let j = Math.floor(center) - extent; j <= Math.ceil(center) + extent; j++) {
    const step = mod(j, n);
    if (a.slots[step]) continue;
    const here = j === cursor;
    const p = position(
      j,
      noteZ(hit, a.n.voice, low, member),
      heightOf(here && rhythm ? motion.value : selected),
    );
    if (here || opacity(j, heightOf(selected)) > 0.3) points.push({ ...p, step, member: 0, here });
    if (!here) alpha(opacity(j, heightOf(selected)) * reveal, () => dot(p.x, p.y, 5, "#bfcee280", 1.3));
  }
  const events = [];
  const start = Math.floor(center) - extent,
    end = Math.ceil(center) + extent;
  for (let s = Math.min(0, start); s <= Math.max(n - 1, end); s++) {
    const h = a.slots[mod(s, n)];
    if (!h) continue;
    const strength = s === cursor ? 1 : clamp(extent - Math.abs(s - center));
    events.push({ s, h, strength });
  }
  c.save();
  if (zoom > 0.5) {
    const padding = (1 - zoom) * width;
    c.beginPath();
    c.rect(
      x - widthSpan - 10 - padding,
      top + 8 - padding,
      widthSpan * 2 + 20 + padding * 2,
      bottom - top - 25 + padding * 2,
    );
    c.clip();
  }
  const edges = c.createLinearGradient(x - widthSpan, 0, x + widthSpan, 0);
  edges.addColorStop(0, "#00000000");
  edges.addColorStop(0.22, rhythm ? "#ebb59d79" : "#b7ace8a6");
  edges.addColorStop(0.78, rhythm ? "#ebb59d79" : "#d6b6e2a6");
  edges.addColorStop(1, "#00000000");
  for (let k = 1; k < events.length; k++) {
    const prev = events[k - 1],
      next = events[k];
    if (!prev.strength && !next.strength) continue;
    const a = project(prev.s, 0),
      b = project(next.s, 0);
    const first = Math.max(prev.s, center - extent),
      last = Math.min(next.s, center + extent);
    if (first >= last) continue;
    alpha((prev.strength + next.strength) * 0.5 * skyFade, () => {
      path(first, last, (s) => {
        const f = 0.5 - 0.5 * Math.cos((Math.PI * (s - prev.s)) / (next.s - prev.s));
        return position(s, mix(a.startZ, b.startZ, f), mix(a.yy, b.yy, f));
      });
      stroke(edges, 1.6);
    });
  }
  for (const { s, h, strength } of events) {
    if (strength <= 0) continue;
    const here = s === cursor;
    alpha(strength, () => {
      const pts = rhythm ? [project(s, 0)] : h.notes.map((_, m) => project(s, m));
      if (pts.length > 1) {
        const sorted = pts.slice().sort((a, b) => a.yy - b.yy);
        alpha(opacity(s), () => line(sorted[0], sorted.at(-1), here ? "#b3b5e282" : "#b3b5e247", 1.4));
      }
      pts.forEach((pt, m) => {
        const col = here && m === member ? gold : rhythm ? tint(a.n.voice) : heat(h.notes[m]);
        const v = rhythm ? hitStrength(h) : (h.velocities?.[m] ?? h.velocity);
        const live = playing && heard >= 0 && mod(heard - s, n) < 0.85;
        const limit = center + field.edge(pt.yy);
        const fade = here ? 1 : opacity(s, pt.yy);
        if (fade === 0) return;
        c.save();
        c.globalAlpha *= fade;
        const end = Math.min(s + h.len, limit);
        if (rhythm) {
          const foot = position(s, -0.86, heightOf(0));
          const stem = c.createLinearGradient(foot.x, foot.y, pt.x, pt.y);
          stem.addColorStop(0, col + "16");
          stem.addColorStop(1, col + "b8");
          line(foot, pt, stem, here ? 4 : 2.5);
          dot(foot.x, foot.y, 2, col + "88");
        } else if (end > s && s >= center - field.edge(pt.yy)) {
          const last = position(end, pt.startZ, pt.yy, pt.stagger);
          const grad = c.createLinearGradient(pt.x, pt.y, last.x, last.y);
          grad.addColorStop(0, col + (here ? "96" : "5d"));
          grad.addColorStop(1, col + (s + h.len > limit ? "00" : here ? "44" : "28"));
          path(s, end, (t) => position(t, pt.startZ, pt.yy, pt.stagger));
          c.lineCap = "butt";
          stroke(grad, mix(g.half * 0.11, here ? 10 : 6, zoom));
          c.lineCap = "round";
        }
        const r = mix(3 + v * 5, here ? (m === member ? 31 : 15) : 5 + v * 5, zoom);
        star(pt.x, pt.y, r, col, live);
        if (here && m === member) dot(pt.x, pt.y, r + 4, gold, 1.4);
        c.restore();
        if (strength * fade > 0.3 || here) points.push({ ...pt, step: mod(s, n), member: m, here });
      });
    });
  }
  c.restore();
  alpha(reveal, () => {
    const mini = { ...left, id: view, r: radius, color: tint(a.n.voice), corner: true };
    draw(mini, dial(mini), { ...state, member: undefined });
    const p = dial(mini).point(cursor / n, noteZ(hit, a.n.voice, low, member));
    dot(p.x, p.y, 5.8, gold, 1.5);
  });
  c.restore();
  return { width, height, ...hero, radius, left, right, top, bottom, reveal, points, velocityScale };
}

export function connection(main, node, g, state) {
  const { model, view } = state;
  const v = model.table.get(view)?.n,
    b = model.table.get(node.id)?.n;
  const linked = (v && inputs(v).includes(node.id)) || (b && inputs(b).includes(view));
  const src = linked && b?.input?.a === view ? b : linked && v?.input?.a === node.id ? v : null;
  const col = state.marks?.has(node.id) ? mint : linked ? gold : node.color;
  const use = model.spans.get(node.id),
    owner = model.spans.get(view);
  const child = model.parent.get(node.id) === view;
  const start = child ? ((use.start + use.end) * 0.5 - owner.start) / owner.bars : direction(main, node);
  const t = start;
  const handles = src && src === b && state.axis.handles(src.input, g.amount);
  if (handles) {
    const n = model.table.get(view).length;
    const [a, u] = handles;
    const strong = node.id === state.hover?.id || node.id === state.just;
    rail(g, 1 + 5 / g.half, gold + (strong ? "fd" : "ad"), strong ? 3.5 : 1.65, a, u);
    for (const q of [a, u]) {
      const p = g.point(q, 1 + 5 / g.half);
      dot(p.x, p.y, strong ? 5.5 : 3.6, "#121627");
      dot(p.x, p.y, strong ? 5.5 : 3.6, gold, 1.45);
    }
    if (!g.amount) ribbon(main, node, n, src.input, strong);
    else {
      const start = g.point((a + u) / 2, 1 + 5 / g.half);
      const end = radial(node, direction(node, start), node.r);
      c.beginPath();
      c.moveTo(...xy(start));
      const y = start.y - 52;
      const side = g.point(node.x < main.x ? 0 : 1, 1).x;
      c.bezierCurveTo(start.x, y, side, y, side, y + 10);
      c.quadraticCurveTo(end.x, y + 16, end.x, end.y);
      stroke(gold + (strong ? "ba" : "73"), 1.5);
    }
    return;
  }
  if (child && !g.amount && (use.children || owner.id !== "root")) {
    ribbon(
      main,
      node,
      owner.bars,
      { start: use.start - owner.start + 0.5, count: use.bars },
      state.hover?.id === node.id || state.just === node.id,
    );
    return;
  }
  const a =
    child || g.amount <= 0.2
      ? g.point(t, child && node.y > main.y && g.amount === 1 ? -1 : 1)
      : g.point(node.x < main.x ? 0 : 1, 0);
  const e = radial(node, direction(node, main), node.r);
  const m = radial(a, child ? g.dir(t) / TAU : t, Math.min(115, dist(a, e) * 0.5));
  if (child && g.amount === 1) m.y = a.y + (node.y > main.y ? 68 : -68);
  c.save();
  if (!linked && !child && view !== "root") c.setLineDash([3, 6]);
  c.beginPath();
  c.moveTo(a.x, a.y);
  if (child && g.amount === 1) {
    const side = g.point(node.x < main.x ? 0 : 1, 0).x;
    c.bezierCurveTo(m.x, m.y, side, m.y, side, m.y);
    c.quadraticCurveTo(e.x, m.y, e.x, e.y);
  } else c.bezierCurveTo(m.x, m.y, (e.x + a.x) / 2, e.y, e.x, e.y);
  stroke(col + (state.hover?.id === node.id ? "ec" : linked ? "ae" : "58"), linked ? 1.6 : 1.2);
  c.restore();
  star(a.x, a.y, 3, col, false);
  dot(e.x, e.y, 2, col);
}
// Bend the lifted strip itself. The pointer carries its center as the two
// ends find one another. Use the very same projection as the main editor.
export function curl(g, state, p, grab) {
  const { model, view, axis, selection, base } = state;
  const part = model.table.get(view),
    span = model.spans.get(view);
  const { start, count } = selection;
  const u = clamp(dist(p, grab) / 146),
    ease = u * u * (3 - 2 * u);
  const [lo, hi] = axis.range(selection, g.amount);
  const width = (hi - lo) * g.box.w;
  const box = { x: p.x, y: p.y, r: 61, w: mix(width, 192, ease), h: mix(g.box.h, 78, ease) };
  const dial = projection(box, g.amount * (1 - ease));
  const t0 = lo;
  const turn = mod(t0 + 0.5, 1) - 0.5;
  const shift = part ? -0.5 / count : 0;
  const point = (t, z) => {
    const q = g.point(t0 + t * (hi - lo), z);
    if (g.amount) {
      const pt = dial.point(t + ease * shift, z);
      const center = g.point((lo + hi) / 2, 0);
      return { x: pt.x + (center.x - grab.x) * (1 - ease), y: pt.y + (center.y - grab.y) * (1 - ease) };
    }
    const center = { x: p.x + (g.box.x - grab.x) * (1 - ease), y: p.y + (g.box.y - grab.y) * (1 - ease) };
    return radial(
      center,
      mix(turn, shift, ease) + t * mix(hi - lo, 1, ease),
      mix(dist(q, g.box), 61 * (0.671 + 0.329 * z), ease),
    );
  };
  const lifted = { point, amount: 0 };
  c.save();
  c.shadowBlur = 12;
  c.shadowColor = gold + "55";
  band(lifted, 0, 1, 0, 2, "#101b30ee");
  rail(lifted, 1, gold, 2.2);
  rail(lifted, -1, gold + "9a");
  c.shadowBlur = 0;
  if (part) {
    const low = base[view] ?? mid(part.n.voice);
    for (let j = 0; j < count; j++) {
      const h = part.slots[(start + j) % part.length];
      if (h)
        for (const [member, pitch] of h.notes.entries()) {
          star(
            ...xy(
              point((j + 0.5 * (1 - g.amount * (1 - ease))) / count, noteZ(h, part.n.voice, low, member)),
            ),
            4.2,
            drums(part.n.voice) ? tint(part.n.voice) : heat(pitch),
            true,
          );
        }
    }
  } else if (span.children) {
    for (const s of span.children.slice(start, start + count)) {
      const a = ((s.start - span.start) / span.bars - lo) / (hi - lo);
      const b = ((s.end - span.start) / span.bars - lo) / (hi - lo);
      const col = spanColor(model, s);
      band(lifted, a, b, 0, 1.84, col + "42", col + "aa");
    }
  } else {
    span.parts.forEach((id, i) => {
      const a = model.table.get(id),
        z = 1 - ((i + 0.5) * 2) / span.parts.length,
        color = tint(a.n.voice);
      rail(lifted, z, color + "50");
      for (let j = 0; j < count * 16; j++) {
        const k = start * 16 + j;
        if (strikeAt(a, k) && !a.n.mute && a.n.accents?.[k] !== 0) {
          dot(...xy(point(j / (count * 16), z)), 1.7, color);
        }
      }
    });
  }
  if (u > 0.88) type(String(count), p.x, p.y, gold, 14, mono, 600);
  c.restore();
}
export function targetRing(orbit, selected) {
  const { node, choices } = orbit;
  c.save();
  dot(node.x, node.y, orbit.radius, "#92b1cb66", 1);
  for (const b of choices) {
    const chosen = b === selected;
    glow(b.x, b.y, 48, b.color, chosen ? 0.6 : 0.16);
    dot(b.x, b.y, b.r, "#0d1827");
    dot(b.x, b.y, b.r, b.color + (chosen ? "45" : "13"));
    dot(b.x, b.y, b.r, b.color, chosen ? 2 : 1.1);
    type(b.name, b.x, b.y, chosen ? ink : b.color, 12, sans, 590);
  }
  c.restore();
}
export function welcome(W, H) {
  const small = W < 610,
    center = { x: W / 2, y: H * 0.5 },
    r = Math.min(W * (small ? 0.355 : 0.218), H * 0.253);
  glow(center.x, center.y, r * 1.57, lavender, 0.08);
  dot(center.x, center.y, r, soft + "31", 1);
  dot(center.x, center.y, r * 0.84, soft + "1a", 1);
  for (let j = 0; j < 64; j++) line(radial(center, j / 64, r * 0.95), radial(center, j / 64, r), soft + "3a");
  type("Orrery", center.x, center.y - 17, ink, small ? 30 : 44, sans, 560, -1.5);
  type(
    document.body.classList.contains("touch") ? "Tap to begin" : "Begin   ·   Q",
    center.x,
    center.y + 26,
    gold,
    14,
    sans,
  );
  const seed = radial(center, 0, r);
  glow(seed.x, seed.y, 70, gold, 0.2);
  dot(seed.x, seed.y, 39, "#171f2d");
  dot(seed.x, seed.y, 39, gold + "b5", 1.3);
  dot(seed.x, seed.y, 27, gold + "56", 1);
  type("+", seed.x, seed.y, ink, 21);
  type("Section", seed.x, seed.y - 56, gold, 16, sans, 560);
  return [
    { ...seed, r: 40, section: true },
    ...[9, 3, 0, 6].map((voice, i) => {
      const p = radial(center, (i + 0.5) / 4, r);
      const col = tint(voice);
      glow(p.x, p.y, 72, col, 0.16);
      dot(p.x, p.y, 45, "#0e1b2e");
      dot(p.x, p.y, 45, col + "b5", 1.3);
      for (let j = 0; j < 8; j++) {
        dot(...xy(radial(p, j / 8, [21, 28, 19, 22, 18, 27, 16, 20][(i + j) % 8])), 2.6, col);
      }
      type("+", p.x, p.y, ink, 21);
      type(
        instruments[voice].name,
        small ? p.x : p.x + (i < 2 ? 95 : -95),
        small ? p.y + 59 : p.y,
        col,
        small ? 13 : 16,
        sans,
        560,
      );
      return { ...p, voice, r: 51 };
    }),
  ];
}
const lavender = "#b9a0ff";

function ribbon(main, b, n, spec, strong) {
  const a = { start: spec.start, length: spec.count, color: gold },
    p = { ...main, level: 1 };
  const point = radial,
    angle = direction,
    delta = (x, y) => mod(x - y + 0.5, 1) - 0.5,
    circle = dot,
    asXY = xy;
  const col = a.color;
  const mid = (a.start + (a.length - 1) * 0.5) / n;
  const theta = angle(p, b);
  const dirOffset = delta(theta, mid);
  const span = Math.min(0.065, (a.length / n) * 0.45);
  const t = mid + clamp(dirOffset, (-a.length / n) * 0.5 + span, (a.length / n) * 0.5 - span);
  // On the far side, follow the outside of the dial to a tangent.
  const bend = delta(theta, t),
    dir = Math.sign(bend);
  const radius = p.r + (p.level > 0.5 ? 31 : 10);
  const tangent = Math.acos(clamp(radius / dist(p, b))) / TAU;
  if (Math.abs(bend) > Math.max(0.09, tangent)) {
    const endT = t + bend - dir * tangent;
    const joint = point(p, endT, radius);
    const end = point(b, angle(b, joint), b.r);
    const start = point(p, t, p.r + 4);
    const lead = point(p, t, radius);
    const sweep = clamp(Math.abs(endT - t) * 0.65, 0, 0.036);
    c.beginPath();
    c.moveTo(...asXY(start));
    c.quadraticCurveTo(...asXY(lead), ...asXY(point(p, t + dir * sweep, radius)));
    c.arc(p.x, p.y, radius, (t + dir * sweep - 0.25) * TAU, (endT - 0.25) * TAU, dir < 0);
    c.lineTo(...asXY(end));
    stroke(col + "21", 6);
    stroke(col + (strong ? "cb" : "77"), 1.25);
    circle(end.x, end.y, 3, col);
    return;
  }
  const start = point(p, t, p.r + 5),
    end = point(b, angle(b, start), b.r);
  const d = dist(start, end);
  const ctrl = point(start, t, Math.min(d * 0.6, 140));
  const ctrl2 = point(end, angle(b, start), Math.min(90, d * 0.33));
  const width = Math.min(d * 0.3, p.r * TAU * span);
  c.save();
  function side(u, back) {
    const v = point(start, t + 0.25, u * width);
    const w = point(ctrl, t + 0.25, u * width * 0.34);
    if (!back) {
      c.moveTo(v.x, v.y);
      c.bezierCurveTo(w.x, w.y, ctrl2.x, ctrl2.y, end.x, end.y);
    } else c.bezierCurveTo(ctrl2.x, ctrl2.y, w.x, w.y, v.x, v.y);
  }
  c.beginPath();
  side(-1, false);
  side(1, true);
  c.closePath();
  c.fillStyle = col + (strong ? "23" : "10");
  c.fill();
  c.beginPath();
  side(0, false);
  stroke(col + (strong ? "c0" : "6a"), 1.25);
  for (const s of [-1, 1]) {
    c.beginPath();
    side(s, false);
    stroke(col + "40", 0.8);
  }
  circle(end.x, end.y, 3, col);
  c.restore();
}

export function arrange(state, w, h) {
  const { model, pos, hover } = state;
  const left = w * 0.154,
    top = 127,
    dx = (w - left - 42) / model.bars.length;
  const laneKey = (part) => (part.patch ? part.patch.name : part.n.voice);
  const voices = Array.from(new Set([...model.table.values()].map(laneKey))).sort((a, b) =>
    typeof a === "number" && typeof b === "number"
      ? a - b
      : typeof a === "number"
        ? -1
        : typeof b === "number"
          ? 1
          : a.localeCompare(b),
  );
  const laneCount = voices.map((i) =>
    Math.max(...model.sections.map((s) => s.parts.filter((id) => laneKey(model.table.get(id)) === i).length)),
  );
  const count = laneCount.reduce((a, b) => a + b, 0) || 1;
  const row = (h - top - 125) / count;
  const lanes = new Map(),
    cells = [];
  let lane = 0;
  for (const [j, i] of voices.entries()) {
    for (let k = 0; k < laneCount[j]; k++) {
      const y = top + row * (lane + 0.5);
      type(
        (typeof i === "number" ? instruments[i].name : i) + (laneCount[j] > 1 ? " " + (k + 1) : ""),
        left * 0.51,
        y,
        typeof i === "number" ? tint(i) : mint,
        clamp(row * 0.5, 9, 14),
        sans,
        590,
      );
      line({ x: left, y }, { x: w - 42, y }, tint(i) + "36");
      for (const s of model.sections) {
        const id = s.parts.filter((key) => laneKey(model.table.get(key)) === i)[k];
        if (!id) continue;
        lanes.set(id, lane);
        cells.push({ id, x: left + s.start * dx, y: y - row / 2, w: s.bars * dx, h: row });
      }
      lane++;
    }
  }
  for (const [j, s] of model.sections.entries()) {
    const x = left + s.start * dx,
      width = dx * s.bars,
      col = hues[j % hues.length];
    c.fillStyle = col + (pos >= s.start && pos < s.end ? "27" : "12");
    c.fillRect(x, top - 38, width, row * count + 38);
    line({ x, y: top - 38 }, { x, y: top + row * count }, col + "aa");
    cells.push({ id: s.id, x, y: top - 38, w: width, h: 38 });
    type(width > 75 ? label(s.name) : "S" + (j + 1), x + width / 2, top - 20, col, 12, sans, 550);
  }
  for (const [j, bar] of model.bars.entries()) {
    for (const e of bar) {
      const x = left + (j + e.t) * dx,
        y = top + (lanes.get(e.i) + 0.5) * row;
      const n = model.table.get(e.i).n;
      alpha(n.mute ? 0.2 : 0.5 + e.velocity * 0.45, () => {
        c.fillStyle = tint(n.voice);
        c.fillRect(
          x,
          y - (((e.notes[0] % 12) - 6) * row) / 24,
          clamp(e.len * dx, 1, dx * 1.2),
          clamp(row * 0.13, 2, 9),
        );
      });
    }
  }
  if (hover?.cell) {
    const a = hover.cell;
    c.strokeStyle = gold;
    c.strokeRect(a.x, a.y, a.w, a.h);
  }
  const x = left + pos * dx;
  line({ x, y: top - 38 }, { x, y: top + row * count }, mint, 1.5);
  star(x, top - 38, 4, mint, true);
  return cells;
}

// Each small moon is one level further into a branch. Its lights show actual
// attacks. A mint outline means the held step reaches that particular use.
export function drawBranch(o, state) {
  const { x, y, r, children, members } = o,
    hot = state.hover?.id === o.id;
  const affected = members.filter((id) => state.marks?.has(id));
  const active = affected.length > 0;
  const color = hot
    ? gold
    : active
      ? mint
      : state.tracing
        ? "#91a8c4"
        : tint(state.model.table.get(members[0])?.n.voice ?? 0);
  const count = children.length;
  c.save();
  glow(x, y, r * 1.65, color, hot ? 0.24 : 0.1);
  dot(x, y, r * 0.78, "#0a1524");
  dot(x, y, r * 0.77, color + "77", 1);
  dot(x, y, r * 0.44, color + "47", 1);
  for (let k = 0; k < count; k++) {
    const ch = children[k];
    const [u, v] = xy(radial(o, (k + 0.1) / count, r * 0.77)),
      rr = r * 0.304;
    const ids = ch.members ?? [ch.id];
    const lit = ids.some((id) => state.marks?.has(id));
    const part = state.model.table.get(ch.id);
    const col = lit ? mint : part ? tint(part.n.voice) : hues[k % 6];
    if (lit) glow(u, v, rr * 2.1, col, 0.31);
    dot(u, v, rr, "#101d2c");
    dot(u, v, rr, col + (lit ? "f8" : "a1"), lit ? 1.65 : 1);
    const p = { x: u, y: v };
    if (part) {
      const phase = stepAt(part, (state.pos - part.start) * 16) / part.length;
      const on = state.playing && state.pos >= part.start && state.pos < part.end;
      const marks = state.marks?.get(ch.id);
      for (let j = 0; j < part.length; j++) {
        if (!part.slots[j] && !marks?.has(j)) continue;
        const m = marks?.has(j);
        dot(...xy(radial(p, j / part.length, rr * 0.64)), m ? 2.3 : 1.05, m ? ink : col + "ca");
      }
      if (on) line(p, radial(p, phase, rr), mint, 1.2);
    } else {
      const n = Math.min(7, ids.length);
      for (let j = 0; j < n; j++) dot(...xy(radial(p, j / n, rr * 0.58)), 1.7, col);
    }
  }
  type(String(members.length), x, y, color, clamp(r * 0.41, 11, 23), mono, 560);
  const side = o.side === "right" ? 1 : -1;
  const dx = x + side * (r + 16);
  c.textAlign = side > 0 ? "left" : "right";
  c.textBaseline = "middle";
  c.letterSpacing = "0px";
  c.font = "560 14px " + sans;
  c.fillStyle = hot ? gold : ink;
  c.fillText(label(o.name), dx, y - 8, Math.max(67, Math.min(dx, innerWidth - dx) - 7));
  c.font = "11px " + mono;
  c.fillStyle = active ? mint : soft;
  const sub = state.marks
    ? affected.length + " of " + members.length + " linked"
    : members.length + " parts  ›";
  c.fillText(sub, dx, y + 11, Math.max(67, Math.min(dx, innerWidth - dx) - 7));
  c.restore();
}
export function branchWire(main, o, g, state, indirect = false) {
  const col = o.members?.some((id) => state.marks?.has(id)) || state.marks?.has(o.id) ? mint : "#899dbb";
  const t = direction(main, o);
  const side = o.x > main.x ? 1 : -1;
  const start =
    g.amount > 0.25
      ? g.point(side === 1 ? 1 : 0, clamp((main.y - o.y) / main.r, -0.88, 0.88))
      : g.point(t, 1);
  const end = radial(o, direction(o, main), o.r * (o.folder ? 0.8 : 1));
  const d = dist(start, end);
  c.save();
  c.beginPath();
  c.moveTo(...xy(start));
  c.bezierCurveTo(start.x + side * d * 0.36, start.y, end.x - side * d * 0.35, end.y, end.x, end.y);
  if (indirect) c.setLineDash([2, 5]);
  stroke(col + (col === mint ? "a4" : "68"), 1.15);
  c.restore();
  dot(...xy(start), 2.4, col);
}

// Same-side relatives are connected along the outside of their column,
// leaving the centers and their labels clear.
export function beside(a, b, state) {
  const left = a.side === "left";
  const k = left ? -1 : 1;
  const x =
    (left ? Math.min(a.x - a.r, b.x - b.r) : Math.max(a.x + a.r, b.x + b.r)) +
    k * clamp(Math.abs(a.y - b.y) * 0.27, 26, 104);
  const ax = a.x + k * a.r,
    bx = b.x + k * b.r;
  const active = state.marks.has(a.id) && state.marks.has(b.id);
  c.save();
  c.beginPath();
  c.moveTo(ax, a.y);
  c.bezierCurveTo(x, a.y, x, b.y, bx, b.y);
  stroke(active ? mint + "be" : gold + "61", 1.25);
  dot(bx, b.y, 3, active ? mint : gold);
  const mx = 0.125 * (ax + bx) + 0.75 * x,
    my = (a.y + b.y) / 2;
  c.translate(mx, my);
  c.rotate(b.y > a.y ? 0 : Math.PI);
  c.beginPath();
  c.moveTo(-3, -3);
  c.lineTo(0, 2);
  c.lineTo(3, -3);
  stroke(active ? mint : gold + "aa", 1.1);
  c.restore();
}

export function drawMoon(o, state) {
  const { x, y, r, role, id } = o;
  const { model, hover, pos, playing, view } = state;
  const focus = model.table.get(view)?.s.id ?? view;
  const span = model.spans.get(id),
    part = model.table.get(id);
  const hot = hover?.role === role;
  const tone = part ? tint(part.n.voice) : spanColor(model, span);
  const g = dial(o);
  const voice = part && model.mix[part.n.id];
  const sound = role === "Sound";
  const name = sound ? voice.name : (part?.n.name ?? span?.name);
  c.save();
  glow(x, y, r * 1.65, tone, hot ? 0.25 : 0.1);
  if (sound) {
    const n = part.n;
    const beat = Math.floor((pos - part.start) * 16);
    const live =
      playing &&
      pos >= part.start &&
      pos < part.end &&
      !n.mute &&
      strikeAt(part, beat) &&
      n.accents?.[beat] !== 0;
    dot(x, y, r, "#0f192b");
    dot(x, y, r, tone + "62", 1);
    dot(x, y, r * 0.81, tone + "38", 1);
    rail(g, 0.77, n.mute ? soft : tone, 2.1, 0, n.level / 1.5);
    if (live) glow(x, y, r, tone, 0.34);
    if (part.patch) {
      const step = Math.floor(stepAt(part, live ? beat : 0)),
        tone = part.patch.tone;
      const note = part.slots[step]?.notes[0] ?? 60;
      const cycle = cycleFor(tone, (tone.ratio * 440 * 2 ** ((note - 69) / 12)) / state.rate);
      c.beginPath();
      for (let j = 0; j <= 96; j++) {
        const t = j / 96;
        c.lineTo(x + (t - 0.5) * r * 1.35, y - r * 0.28 * oscillator(tone, cycle, step, t));
      }
      stroke(n.mute ? soft : mint, 1.6);
    } else
      for (let strand = -1; strand <= 1; strand++) {
        c.beginPath();
        for (let j = 0; j <= 72; j++) {
          const t = j / 72;
          const fall = drums(n.voice) ? (1 - t) ** 2 : Math.sin(t * Math.PI);
          const wave = Math.sin(t * TAU * (drums(n.voice) ? 5 : 2) + strand * 0.65);
          const px = x + (t - 0.5) * r * 1.35,
            py = y + wave * fall * r * (live ? 0.4 : 0.3);
          if (!j) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        stroke(n.mute ? soft : strand ? tone + "62" : tone, strand ? 0.85 : 1.8);
      }
  } else {
    draw({ ...o, color: tone }, g, state);
    if (span?.children && !o.bend) {
      const held = model.spans.get(focus);
      if (held && held !== span) {
        rail(
          g,
          1 + 4 / g.half,
          gold,
          2.4,
          (held.start - span.start) / span.bars,
          (held.end - span.start) / span.bars,
        );
      }
    }
    if (hot && hover.bar !== undefined && span) {
      rail(
        g,
        1 + 4 / g.half,
        ink,
        3,
        (hover.bar - span.start) / span.bars,
        (hover.bar - span.start + 1) / span.bars,
      );
    }
  }
  if (hot) dot(x, y, r + 7, tone + "aa", 1);
  c.globalAlpha *= clamp(((o.fade ?? 1) - 0.65) / 0.35);
  if (innerWidth < 650 || innerHeight < 540) {
    type(role, x, y + r + 12, tone, 10, mono);
    c.restore();
    return;
  }
  const side = x < innerWidth / 2 ? 1 : -1;
  const tx = x + side * (r + 15);
  c.textAlign = side > 0 ? "left" : "right";
  const width = Math.min(152, innerWidth * 0.245 - r * 2 - 26);
  const lineText = (str, dy, font, col) => {
    c.font = font;
    c.fillStyle = col;
    c.letterSpacing = "0px";
    c.textBaseline = "middle";
    let v = str;
    while (v.length > 2 && c.measureText(v).width > width) v = v.slice(0, -2) + "…";
    if (width > 40) c.fillText(v, tx, y + dy);
  };
  lineText(role.toUpperCase(), -11, "10px " + mono, tone);
  lineText(name, 5, "570 14px " + sans, hot ? gold : ink);
  if (role === "Score" || role === "Section") {
    const now = model.sections.find((s) => s.start <= pos && pos < s.end);
    const value =
      role === "Score"
        ? now?.name
        : pos >= span.start && pos < span.end
          ? "Bar " + (Math.floor(pos - span.start) + 1) + " / " + span.bars
          : span.bars + " bars";
    if (value) {
      lineText(
        (playing && (role === "Score" || now?.id === id) ? "▶ " : "") + value,
        22,
        "10px " + mono,
        playing ? mint : soft,
      );
    }
  }
  if (sound) {
    lineText(
      part.n.mute ? "Muted" : state.solo === id ? "Solo" : Math.round(part.n.level * 100) + "%  ›",
      22,
      "10px " + mono,
      soft,
    );
  }
  c.restore();
}
