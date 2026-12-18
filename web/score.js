// Tidelines • time is measured in sixteenths, zero based.
export const groupNames = ["Pulse", "Current", "Harmony", "Signals"];
export const pigments = ["#f1af8c", "#87c5f1", "#ad9afa", "#83d9bf"];
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const mod = (v, n) => ((v % n) + n) % n;
export const pitchName = (n) =>
  ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][mod(n, 12)] + (Math.floor(n / 12) - 1);
const voice = (name, sound, level, pan, tone, decay, edge, send) => ({
  name,
  sound,
  level,
  pan,
  tone,
  decay,
  edge,
  send,
});
export const instruments = [
  voice("Kick", 3, 0.72, 0.5, 0.45, 0.68, 0.54, 0.01),
  voice("Clap", 9, 0.58, 0.55, 0.69, 0.38, 0.4, 0.16),
  voice("Hi-hat", 5, 0.52, 0.37, 0.66, 0.27, 0.23, 0.12),
  voice("Sub bass", 8, 0.63, 0.5, 0.28, 0.74, 0.04, 0.02),
  voice("Acid", 2, 0.39, 0.55, 0.53, 0.46, 0.73, 0.24),
  voice("Woodblock", 4, 0.38, 0.28, 0.51, 0.24, 0.37, 0.27),
  voice("Strings", 1, 0.58, 0.52, 0.45, 0.85, 0.43, 0.3),
  voice("Electric piano", 10, 0.62, 0.34, 0.51, 0.62, 0.22, 0.24),
  voice("Reed", 6, 0.36, 0.69, 0.47, 0.48, 0.28, 0.32),
  voice("Glass", 0, 0.8, 0.47, 0.39, 0.64, 0.26, 0.43),
  voice("Marimba", 11, 0.56, 0.74, 0.46, 0.57, 0.37, 0.34),
  voice("Beacon", 7, 0.55, 0.25, 0.63, 0.94, 0.44, 0.52),
];
const measure = (name, length, list) => ({
  name,
  length,
  notes: Object.fromEntries(
    list.map(([i, p, v = 0.8, d = 1]) => [i, { notes: [p].flat(), velocity: v, len: d }]),
  ),
});
const drum = (name, n, base, hits) =>
  measure(
    name,
    n,
    hits.map((hit) => {
      const [i, v = 1, offset = 0] = [hit].flat();
      return [i, base + offset, v, 0.8];
    }),
  );
const root = [38, 34, 41, 36];
const voicing = [
  [53, 57, 60, 64],
  [53, 57, 62, 65],
  [52, 57, 60, 67],
  [52, 55, 57, 62],
];
const eachBar = (fn) =>
  root.flatMap((p, i) => fn(p, voicing[i], i).map(([t, ...rest]) => [16 * i + t, ...rest]));
const patterns = {
  anchor: drum("Footfall", 16, 36, [0, [4, 0.88], 8, [12, 0.91]]),
  skip: drum("Broken step", 32, 36, [0, [6, 0.8], 10, 16, 19, [24, 0.93], 26, [31, 0.55]]),
  knock: drum("Undertow", 32, 36, [0, [8, 0.63], [16, 0.94]]),
  hands: drum("Backwash", 32, 50, [
    [4, 0.85],
    [12, 1],
    [15, 0.24],
    [20, 0.9],
    [27, 0.32],
    [28, 0.96],
  ]),
  brush: drum("Brush", 16, 50, [
    [7, 0.22],
    [12, 0.54],
  ]),
  shimmer: drum("Shallows", 16, 42, [
    [1, 0.22],
    [2, 0.75],
    [3, 0.28],
    [6, 0.92],
    [7, 0.28],
    [9, 0.32],
    [10, 0.78],
    [11, 0.22],
    [14, 0.89],
    [15, 0.32],
  ]),
  steps: drum("Skipping stones", 16, 42, [
    [2, 0.67],
    [6, 0.8],
    [10, 0.67],
    [13, 0.2],
    [14, 0.74],
  ]),
  ground: measure(
    "Keel",
    64,
    eachBar((p) => [
      [0, p, 0.96, 3.6],
      [6, p, 0.74, 1.7],
      [8, p, 0.78, 2.8],
      [11, p + 12, 0.56, 1],
      [14, p + 7, 0.67, 1.8],
    ]),
  ),
  low: measure(
    "Still current",
    64,
    eachBar((p) => [
      [0, p, 0.87, 9],
      [12, p + 12, 0.62, 2.5],
    ]),
  ),
  line: measure(
    "Undercut",
    64,
    eachBar((p, c, i) => [
      [2, p + 12, 0.78, 1.25],
      [5, c[1], 0.43, 0.8],
      [7, p + 12, 0.88, 1],
      [10, c[2], 0.48, 1],
      [13, c[i % 3], 0.67, 0.9],
      [15, p + 12, 0.41, 0.75],
    ]),
  ),
  hull: drum("Five gulls", 12, 53, [
    [0, 0.56],
    [3, 0.29, 5],
    [5, 0.75],
    [8, 0.42, -2],
    [10, 0.32, 7],
  ]),
  tide: measure(
    "Estuary",
    64,
    eachBar((_p, c, i) => [[0, c, 0.67 + (i % 2) * 0.06, 14.5]]),
  ),
  bloom: measure(
    "Lanterns",
    64,
    eachBar((p, c) => [
      [0, [p + 12, ...c.slice(1)], 0.87, 5.5],
      [7, c.slice(1), 0.53, 3.5],
      [10, c[3] + 12, 0.47, 2],
      [14, c[2], 0.52, 1.75],
    ]),
  ),
  keys: measure(
    "Ripple",
    64,
    eachBar((_p, c) => [
      [2, c.slice(0, 3), 0.75, 2.5],
      [6, c, 0.65, 3],
      [11, c.slice(1), 0.63, 2.2],
    ]),
  ),
  strand: measure("Long horizon", 64, [
    [0, 69, 0.5, 10],
    [12, 65, 0.48, 7],
    [22, 62, 0.57, 8],
    [32, 64, 0.52, 5],
    [38, 65, 0.56, 10],
    [50, 67, 0.59, 8],
    [60, 64, 0.42, 4],
  ]),
  call: measure("Distant light", 32, [
    [2, 69, 0.75, 3],
    [6, 72, 0.59, 1],
    [10, 76, 0.87, 4],
    [17, 74, 0.83, 4],
    [23, 69, 0.63, 2],
    [28, 65, 0.7, 4],
  ]),
  flare: measure("Fireflies", 32, [
    [0, 74, 0.95, 2.7],
    [3, 77, 0.76, 1.8],
    [6, 81, 0.92, 3.3],
    [10, 79, 0.63, 1.8],
    [12, 76, 0.78, 3],
    [16, 74, 0.89, 3],
    [19, 72, 0.64, 1],
    [22, 69, 0.8, 2.8],
    [26, 72, 0.63, 1.4],
    [28, 74, 0.92, 3.7],
  ]),
  answer: measure("Answer", 32, [
    [5, 62, 0.67, 1],
    [8, 65, 0.76, 1.4],
    [14, 69, 0.63, 2],
    [18, 65, 0.67, 1],
    [24, 60, 0.59, 2],
    [31, 57, 0.45, 1],
  ]),
  flash: measure("North light", 15, [
    [0, 81, 0.49, 3],
    [7, 84, 0.34, 2],
    [12, 79, 0.22, 1],
  ]),
};
const sources = [
  ["knock", "brush", "steps", "low", "line", "hull", "tide", "bloom", "strand", "call", "answer", "flash"],
  ["skip", "hands", "steps", "ground", "line", "hull", "tide", "bloom", "strand", "call", "answer", "flash"],
  [
    "anchor",
    "hands",
    "shimmer",
    "ground",
    "line",
    "hull",
    "tide",
    "keys",
    "strand",
    "flare",
    "answer",
    "flash",
  ],
  ["knock", "brush", "steps", "low", "line", "hull", "tide", "bloom", "strand", "call", "answer", "flash"],
];
export const form = [
  ["First light", 4, 0, "#92c9eb", [0, 0, 0, 0.6, 0, 0.44, 1, 1, 0, 0, 0, 0.8]],
  ["Channel I", 8, 1, "#7dcfc0", [1, 0.78, 0.85, 1, 0, 0.68, 0.6, 0.85, 0, 1, 0, 0]],
  ["Crest I", 8, 2, "#efc48e", [1, 1, 0.88, 1, 0.84, 0.88, 0.94, 1, 0, 1, 1, 0.75]],
  ["Channel II", 8, 1, "#7dcfc0", [1, 0.91, 0.9, 1, 0.8, 0.75, 0, 0.64, 1, 1, 0.72, 0]],
  ["Crest II", 8, 2, "#efc48e", [1, 1, 1, 1, 0.96, 0.86, 0.9, 0.83, 0.7, 1, 0.9, 0.64]],
  ["Stillwater", 4, 3, "#baa6fd", [0, 0, 0, 0.73, 0, 0, 1, 0.89, 1, 0.66, 0.87, 0.9]],
  ["Crest III", 8, 2, "#efc48e", [1, 1, 1, 1, 0.8, 0.79, 0.99, 0.96, 0.85, 1, 1, 1]],
  ["Afterlight", 4, 0, "#94a8d9", [0, 0, 0, 0.6, 0, 0.52, 0.83, 1, 0.66, 0.72, 0.72, 0.44]],
].map(([name, bars, family, color, gains], i) => ({
  name,
  bars,
  color,
  gains,
  patterns: sources[family],
  i,
}));
let start = 0;
for (const s of form) {
  s.start = start;
  start += s.bars;
  s.end = start;
}
export const count = start;
export const uses = (i, key) => form.filter((s) => s.gains[i] && s.patterns[i] === key);
export const activeParts = (s) => s.gains.flatMap((v, i) => (v ? [i] : []));
export const groups = (s) => [...new Set(activeParts(s).map((i) => Math.floor(i / 3)))];
export const sectionAt = (bar) => form.find((s) => bar >= s.start && bar < s.end) ?? form[0];
export const key = (s, i) => s.i + "." + i;
export const local = (data, s, i) => data.changes[key(s, i)] ?? {};
export const patch = (data, s, i) => data.patterns[s.patterns[i]];
export function material(data, s, i, source = false) {
  const p = patch(data, s, i);
  const notes = { ...p.notes };
  if (!source) {
    for (const [step, note] of Object.entries(local(data, s, i))) {
      if (note) notes[step] = note;
      else delete notes[step];
    }
  }
  return { ...p, notes };
}
export function write(data, s, i, step, event, source = false) {
  if (source) {
    const notes = patch(data, s, i).notes;
    if (event) notes[step] = event;
    else delete notes[step];
  } else {
    const id = key(s, i);
    data.changes[id] ??= {};
    const changes = data.changes[id];
    if (event === undefined) delete changes[step];
    else changes[step] = event;
  }
}
export function piece() {
  const data = {
    patterns: structuredClone(patterns),
    changes: {},
    phases: {},
    bpm: 112,
    mix: structuredClone(instruments),
  };
  const add = (s, i, step, p, velocity = 0.8, len = 2) =>
    write(data, form[s], i, step, p === null ? null : { notes: [p].flat(), velocity, len });
  add(3, 9, 23, 77, 0.79);
  add(3, 9, 28, 76, 0.9, 3);
  add(3, 0, 21, 36, 0.67);
  add(4, 9, 26, 77, 0.78, 1.5);
  add(4, 9, 28, 81, 0.94, 3.8);
  add(4, 4, 15, 62, 0.69, 1);
  add(4, 1, 30, 50, 0.31, 0.65);
  add(4, 1, 31, 50, 0.54, 0.7);
  add(5, 9, 10, null);
  add(5, 9, 17, 81, 0.75, 8);
  add(6, 9, 12, 84, 0.93, 3);
  add(6, 9, 22, 81);
  add(6, 9, 26, 79);
  add(6, 9, 28, 86, 0.95, 3);
  add(6, 0, 15, 36, 0.69);
  add(6, 2, 12, 42, 0.45);
  add(6, 5, 8, null);
  add(7, 9, 28, 62, 0.7, 6);
  data.phases[key(form[3], 5)] = 2;
  data.phases[key(form[6], 10)] = 1;
  return data;
}
export function stepAt(data, s, i, t) {
  return mod(t - (data.phases[key(s, i)] ?? 0), patch(data, s, i).length);
}
export function dynamics(s, i, t) {
  const left = s.bars * 16 - t;
  if (s.i === 0) return 0.43 + (0.55 * t) / 64;
  if (s.i === 7) return Math.min(1, left / 38) * 0.87;
  if (s.i === 5) return 0.81;
  if (s.i === 1 && t < 32 && [1, 2, 5].includes(i)) return 0;
  if (s.i === 3 && t < 16 && [0, 1, 4].includes(i)) return 0;
  if (s.i === 6 && t < 8 && i < 6) return 0;
  if (s.i === 4 && t >= 64 && t < 80 && [0, 2, 4].includes(i)) return 0;
  if (left <= 4 && [0, 3, 4, 7].includes(i)) return 0;
  return 1;
}
export function compile(data) {
  const bars = Array.from({ length: count }, () => []);
  const perSection = form.map((s) => {
    const parts = {};
    for (const i of activeParts(s)) {
      const p = material(data, s, i),
        ev = [];
      parts[i] = ev;
      for (let tick = 0; tick < s.bars * 16; tick++) {
        const step = stepAt(data, s, i, tick),
          n = p.notes[step];
        if (!n) continue;
        const velocity = n.velocity * s.gains[i] * dynamics(s, i, tick);
        if (!velocity) continue;
        const hit = { i, step, tick, t: (tick % 16) / 16, notes: n.notes, len: n.len / 16, velocity };
        bars[s.start + Math.floor(tick / 16)].push(hit);
        ev.push(hit);
      }
    }
    return parts;
  });
  for (const bar of bars) bar.sort((a, b) => a.t - b.t);
  return { perSection, bars, mix: data.mix, bpm: data.bpm };
}
