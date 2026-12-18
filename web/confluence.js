import { compile, derive, make, note, recipe, section } from "./garden.js";

// Seven movements built on the two short phrases in Crossings.
export function confluence(seed) {
  const d = structuredClone(seed);
  d.name = "Confluence";
  const [glass, reverse, bass, meet, strings, weave] = d.nodes;
  d.sections[0].name = "Crossings";
  d.sections[1].name = "Shallows";
  const add = (s, name, i, len, events, level = 0.68) => {
    const a = make(d, s, i, len, name);
    a.level = level;
    for (const [k, p, v = 0.77, dur = 1.8] of events) a.notes[k] = { ...note(60, v, dur), notes: [p].flat() };
    return a;
  };
  function use(
    s,
    name,
    a,
    {
      mode = "link",
      other,
      voice = a.voice,
      shift = 0,
      level = 0.56,
      start = 0,
      count = a.length,
      phase = 0,
      changes = {},
    } = {},
  ) {
    const b = derive(d, s, recipe(a, { start, count }, mode, other), voice, shift);
    b.name = name;
    b.phase = phase;
    b.level = level;
    b.notes = changes;
    b.length = compile(d).table.get(b.id).length;
    return b;
  }
  const drums = (s, name, i, len, steps, level) =>
    add(
      s,
      name,
      i,
      len,
      steps.map(([t, v]) => [t, [36, 50, 42][i], v, 0.58]),
      level,
    );
  const c = section(d, "Flood", 4);
  const beat = drums(
    c,
    "Broken tide",
    0,
    32,
    [
      [0, 1],
      [6, 0.82],
      [10, 0.83],
      [16, 0.96],
      [19, 0.76],
      [24, 0.92],
      [26, 0.81],
      [31, 0.47],
    ],
    0.72,
  );
  const claps = drums(
    c,
    "Backwash",
    1,
    32,
    [
      [4, 0.81],
      [11, 0.25],
      [12, 0.9],
      [20, 0.79],
      [28, 0.84],
      [30, 0.36],
    ],
    0.58,
  );
  const hats = drums(
    c,
    "Mist",
    2,
    16,
    [
      [2, 0.72],
      [5, 0.28],
      [6, 0.76],
      [9, 0.29],
      [10, 0.7],
      [13, 0.3],
      [14, 0.8],
      [15, 0.21],
    ],
    0.46,
  );
  const under = use(c, "Silt", bass, { level: 0.71, changes: { 6: note(43, 0.7, 2.1), 14: note(34) } });
  const spark = use(c, "Phosphor", weave, {
    voice: 9,
    phase: 2,
    level: 0.52,
    changes: { 6: null, 14: note(75, 0.9, 3) },
  });
  const steps = use(c, "Slip", reverse, {
    mode: "slice",
    start: 6,
    count: 5,
    voice: 5,
    phase: 1,
    level: 0.25,
    shift: -12,
  });
  const pad = add(
    c,
    "Wide water",
    6,
    64,
    [
      [0, [51, 55, 58, 62], 0.67, 13],
      [16, [50, 53, 57, 60], 0.62, 14],
      [32, [48, 53, 57, 63], 0.7, 14],
      [48, [50, 55, 58, 62], 0.63, 14],
    ],
    0.58,
  );

  const f = section(d, "Riptide", 8);
  const kick = use(f, "Floor", beat, {
    level: 0.78,
    changes: { 4: note(36), 12: note(36), 20: note(36), 28: note(36) },
  });
  use(f, "Clap", claps, { level: 0.58 });
  const bright = use(f, "Bright mist", hats, { level: 0.51, changes: { 3: note(42, 0.25) } });
  const surge = use(f, "Surge", under, {
    mode: "chain",
    other: bass,
    level: 0.72,
    changes: { 17: note(36, 0.44, 1) },
  });
  const acid = use(f, "Sawgrass", weave, {
    mode: "meet",
    other: glass,
    voice: 4,
    shift: -12,
    phase: 2,
    level: 0.51,
  });
  const ring = use(f, "Steam", spark, { mode: "stack", other: strings, voice: 7, level: 0.64, phase: 2 });
  const top = use(f, "Scattered", weave, {
    mode: "reverse",
    start: 11,
    count: 12,
    voice: 11,
    shift: 12,
    level: 0.38,
  });
  use(f, "Shoal", steps, { level: 0.35 });
  const keys = use(f, "Undertow", pad, { level: 0.49 });
  const lead = use(f, "Crown", glass, {
    mode: "chain",
    other: spark,
    voice: 9,
    level: 0.69,
    changes: { 13: note(77, 0.79, 3), 15: null, 29: note(79, 0.8, 3) },
  });
  const answer = use(f, "Foam", reverse, { mode: "slice", count: 7, voice: 10, level: 0.37, phase: 4 });
  const horn = add(
    f,
    "Slow breath",
    8,
    64,
    [
      [0, 60, 0.43, 9],
      [12, 62, 0.4, 5],
      [19, 65, 0.52, 7],
      [32, 69, 0.47, 11],
      [47, 67, 0.4, 10],
      [60, 62, 0.39, 3],
    ],
    0.45,
  );
  for (const n of [top, horn, bright, acid, lead, ring]) {
    n.accents = Array.from({ length: 128 }, (_, t) =>
      t < 32 && [top, horn].includes(n) ? 0 : t > 119 ? 0.2 : 1,
    );
  }

  const l = section(d, "Slack", 4);
  const reflection = use(l, "Reflection", ring, { mode: "reverse", voice: 7, phase: 4, level: 0.43 });
  use(l, "Bells", top, { phase: 4, level: 0.41 });
  use(l, "Still", keys, { level: 0.81 });
  const swell = use(l, "Slow swell", horn, { shift: -5, level: 0.47 });
  use(l, "Islands", weave, { mode: "meet", other: meet, voice: 10, shift: 12, level: 0.51 });

  const m = section(d, "Whitewater", 8);
  use(m, "Undercurrent", surge, { phase: 1, level: 0.72 });
  use(m, "Skips", kick, { level: 0.77, changes: { 15: note(36, 0.35), 19: null } });
  use(m, "Rain", claps, { level: 0.62, changes: { 27: note(50, 0.36), 31: note(50, 0.28) } });
  use(m, "Air", bright, { level: 0.56 });
  use(m, "Spray", answer, { phase: 1, level: 0.39 });
  const duet = use(m, "Duet", reflection, { mode: "chain", other: weave, voice: 7, level: 0.64 });
  const flare = use(m, "Afterimage", lead, {
    mode: "weave",
    other: answer,
    voice: 9,
    level: 0.68,
    changes: { 13: note(81), 15: note(79), 28: note(84, 0.89, 3.6), 29: null, 30: null, 31: null },
  });
  use(m, "Chorus", pad, { level: 0.6 });
  use(m, "Pulse", acid, { mode: "weave", other: bass, voice: 4, phase: 1, level: 0.49 });
  use(m, "Shoal II", steps, { shift: -5, level: 0.31 });
  use(m, "Spume", top, { phase: 4, level: 0.35 });
  use(m, "Breath", swell, { shift: 5, level: 0.44 });
  for (const id of m.parts) {
    const n = d.nodes.find((n) => n.id === id);
    n.accents = Array.from({ length: 128 }, (_, t) =>
      t < 8 && n.voice <= 5
        ? 0
        : t >= 64 && t < 80 && [0, 1, 3].includes(n.voice)
          ? 0
          : t >= 120 && n.voice !== 9
            ? 0.14
            : 1,
    );
  }
  const e = section(d, "Drift", 4);
  use(e, "Driftwood", duet, { mode: "meet", other: weave, voice: 7, level: 0.58 });
  use(e, "Last light", flare, { mode: "slice", start: 23, count: 12, voice: 11, level: 0.4 });
  use(e, "Glass returns", glass, { level: 0.51 });
  use(e, "After the tide", pad, { level: 0.63 });
  for (const id of e.parts) {
    d.nodes.find((n) => n.id === id).accents = Array.from({ length: 64 }, (_, t) =>
      Math.min(1, (64 - t) / 34),
    );
  }
  return d;
}
