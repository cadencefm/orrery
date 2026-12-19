import type { Hit } from "./phrase.ts";

// Compare pitch classes, retaining the actual register and source index of every voice.
// Prefer seventh readings over equivalent sixths, irrespective of bass or writing order.
const shapes: [string, number[], string][] = [
  ["major seventh", [0, 4, 7, 11], "1 3 5 7"],
  ["minor seventh", [0, 3, 7, 10], "1 ♭3 5 ♭7"],
  ["dominant seventh", [0, 4, 7, 10], "1 3 5 ♭7"],
  ["half diminished", [0, 3, 6, 10], "1 ♭3 ♭5 ♭7"],
  ["diminished seventh", [0, 3, 6, 9], "1 ♭3 ♭5 ♭♭7"],
  ["minor major seventh", [0, 3, 7, 11], "1 ♭3 5 7"],
  ["major", [0, 4, 7], "1 3 5"],
  ["minor", [0, 3, 7], "1 ♭3 5"],
  ["diminished", [0, 3, 6], "1 ♭3 ♭5"],
  ["augmented", [0, 4, 8], "1 3 ♯5"],
  ["suspended second", [0, 2, 7], "1 2 5"],
  ["suspended fourth", [0, 5, 7], "1 4 5"],
  ["added ninth", [0, 4, 7, 2], "1 3 5 9"],
  ["minor added ninth", [0, 3, 7, 2], "1 ♭3 5 9"],
  ["major sixth", [0, 4, 7, 9], "1 3 5 6"],
  ["minor sixth", [0, 3, 7, 9], "1 ♭3 5 6"],
];
export const degrees = "1 ♭2 2 ♭3 3 4 ♭5 5 ♭6 6 ♭7 7".split(" ");
const distance = (n: number, root: number) => (n - root + 12) % 12;
export function harmony(notes: number[], preferred?: number) {
  const ordered = notes.map((pitch, index) => ({ pitch, index })).sort((a, b) => a.pitch - b.pitch);
  const classes = [...new Set(ordered.map((n) => n.pitch % 12))];
  const bass = classes[0] ?? 0;
  const readings = shapes.flatMap(([quality, pattern, labels]) =>
    pattern.length !== classes.length
      ? []
      : classes
          .filter((root) => classes.every((n) => pattern.includes(distance(n, root))))
          .map((root) => ({
            root,
            quality,
            pattern,
            labels: labels.split(" "),
            inversion: ["Root position", "First inversion", "Second inversion", "Third inversion"][
              pattern.indexOf(distance(bass, root))
            ],
          })),
  );
  const reading = readings.find((r) => r.root === preferred) ?? readings[0];
  const root = reading?.root ?? bass;
  const voices = ordered.map((v) => {
    const interval = distance(v.pitch, root);
    const degree = reading ? reading.labels[reading.pattern.indexOf(interval)] : degrees[interval];
    return { ...v, interval, degree };
  });
  return { voices, reading, readings, root };
}

export function level(h: Hit, index: number) {
  return h.velocities?.[index] ?? h.velocity;
}
export function tune(hit: Hit, index: number, semitones: number, units: number): Hit {
  const pitch = hit.notes[index];
  if (pitch === undefined) throw Error("Choose a voice in this chord");
  const old = level(hit, index);
  const value = Math.min(127, Math.max(1, Math.round(old * 127) + units));
  const velocity =
    !units || value === Math.round(old * 127)
      ? old
      : value === Math.round(hit.velocity * 127)
        ? hit.velocity
        : Number((value / 127).toFixed(4));
  const notes = hit.notes.with(index, Math.min(127, Math.max(0, pitch + semitones)));
  if (notes.length === 1) return { notes, velocity, len: hit.len };
  if (old === velocity) return { ...hit, notes };
  const velocities = notes.map((_, j) =>
    j === index ? (velocity === hit.velocity ? null : velocity) : (hit.velocities?.[j] ?? null),
  );
  return {
    notes,
    len: hit.len,
    velocity: hit.velocity,
    ...(velocities.some((v) => v !== null) ? { velocities } : {}),
  };
}

export function addVoice(hit: Hit, index: number, pitchClass?: number) {
  const start = hit.notes[index] ?? 60;
  if (hit.notes.length >= 8) throw Error("At most eight pitches in a chord");
  const steps = [4, 3, 7, 5, 10, 12, 2, 9, 1];
  const distance = ((pitchClass ?? 0) - (start % 12) + 12) % 12;
  const offsets = pitchClass === undefined ? [...steps, ...steps.map((s) => -s)] : [distance, distance - 12];
  const pitch = offsets
    .map((delta) => start + delta)
    .find((n) => n <= 127 && n >= 0 && !hit.notes.includes(n));
  if (pitch === undefined) throw Error("No free voice");
  return {
    ...hit,
    notes: [...hit.notes, pitch],
    ...(hit.velocities ? { velocities: [...hit.velocities, null] } : {}),
  };
}

export function removeVoice(hit: Hit, index: number): Hit | null {
  const notes = hit.notes.toSpliced(index, 1);
  if (!notes.length) return null;
  const velocities = hit.velocities?.toSpliced(index, 1);
  if (notes.length === 1) return { notes, len: hit.len, velocity: velocities?.[0] ?? hit.velocity };
  return {
    notes,
    len: hit.len,
    velocity: hit.velocity,
    ...(velocities?.some((v) => v !== null) ? { velocities } : {}),
  };
}
