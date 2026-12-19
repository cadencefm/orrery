// A listening study. These role names have meaning here, never inside Layer.
import { type Expression, PPQ } from "../music/expression.ts";

const step = PPQ / 4;
type Slot = import("../language/phrase.ts").Hit | null;
type Part = { name: string; slots: Slot[]; phase: number; accents?: number[] | undefined };
type Section = { name: string; bars: number; parts: Part[] };

function sequence(items: Expression[]): Expression {
  if (!items.length) throw Error("Missing phrase");
  return items.length === 1 && items[0] ? items[0] : { sequence: items };
}
function record(entries: [string, Expression][]): Expression {
  const layer = Object.fromEntries(entries);
  if (entries.length !== Object.keys(layer).length) throw Error("Ambiguous voice or section name");
  return { layer };
}
// Hold one control until it changes.
function control(values: number[]): Expression {
  const runs: Expression[] = [];
  for (let i = 0; i < values.length; ) {
    const value = values[i];
    if (value === undefined) throw Error("Missing control value");
    let end = i + 1;
    while (end < values.length && values[end] === value) end++;
    runs.push({ extent: (end - i) * step, value });
    i = end;
  }
  return sequence(runs);
}

// After an attack a pitch can be absent in the next cell, or still be
// available to another clock. The two readings agree on the original rhythm.
type PitchPolicy = "gaps" | "hold";
function phrase(slots: Slot[], policy: PitchPolicy): Expression {
  const pitches: Expression[] = [],
    strikes: Expression[] = [],
    lengths: number[] = [];
  const hits = slots.flatMap((hit, index) => (hit ? [{ hit, index }] : []));
  const lead = (hits[0]?.index ?? slots.length) * step;
  if (lead) {
    pitches.push({ rest: lead });
    strikes.push({ rest: lead });
  }
  let ticks = step;
  for (const [i, { hit, index }] of hits.entries()) {
    const next = hits[i + 1]?.index ?? slots.length;
    const interval = (next - index) * step;
    strikes.push({ extent: interval, trigger: true });
    const extent = policy === "hold" ? interval : step;
    const chord = hit.notes.map((note, i) => ({
      extent,
      value: { note, velocity: hit.velocities?.[i] ?? hit.velocity },
    }));
    pitches.push(chord.length === 1 && chord[0] ? chord[0] : { layer: chord });
    if (extent < interval) pitches.push({ rest: interval - extent });
  }
  for (const hit of slots) {
    if (hit) ticks = Math.round(hit.len * step);
    lengths.push(ticks);
  }
  return { layer: { pitch: sequence(pitches), strike: sequence(strikes), gateTicks: control(lengths) } };
}

function partExpression(part: Part, size: number, policy: PitchPolicy): Expression {
  const { slots, phase } = part;
  const length = slots.length;
  const whole = Math.floor(size / length),
    tail = size % length;
  const chunks: Expression[] = [];
  if (whole) {
    // Resolved slots are already turned. Restore their local order first.
    const shift = ((phase % length) + length) % length;
    const written = slots.slice(shift).concat(slots.slice(0, shift));
    const pattern = phrase(written, policy);
    const cycle = phase ? { rotate: phase * step, of: pattern } : pattern;
    chunks.push(whole === 1 ? cycle : { repeat: whole, of: cycle });
  }
  if (tail) chunks.push(phrase(slots.slice(0, tail), policy));
  const pattern = sequence(chunks);
  const accent = part.accents;
  return { layer: accent ? { pattern, accent: control(accent) } : { pattern } };
}

export function transcribe(sections: Section[], policy: PitchPolicy = "gaps"): Expression {
  return {
    sequence: sections.map((s) =>
      record([[s.name, record(s.parts.map((p) => [p.name, partExpression(p, s.bars * 16, policy)]))]]),
    ),
  };
}
