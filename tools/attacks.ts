import type { Frame, Score } from "../music/score.ts";

type Attack = {
  section: string;
  part: string;
  at: number;
  pitches: number[];
  velocity: number;
  velocities?: number[];
  gateTicks: number;
};
function members(frame: Frame) {
  if (frame.kind !== "record") throw Error("Expected a named layer");
  return frame.fields;
}
function scalar(frame: Frame | undefined): number {
  const value = frame?.state[0]?.value;
  if (frame?.state.length !== 1 || typeof value !== "number") throw Error("Expected one scalar");
  return value;
}

function* strike(pitch: Frame, pulse: Frame, accent: number): Generator<Omit<Attack, "section" | "part">> {
  const { strike, gateTicks, velocity } = members(pulse);
  if (!strike) throw Error("Missing strike input");
  if (!strike.triggers.length || !pitch.state.length || !accent) return;
  const sharedVelocity = velocity ? scalar(velocity) : undefined;
  const notes = pitch.state.map(({ value }) => {
    if (typeof value !== "object") throw Error("Expected a pitch");
    return value;
  });
  const level = sharedVelocity ?? notes[0]?.velocity;
  if (level === undefined) throw Error("Expected a velocity");
  const velocities = notes.map((note) => {
    const v = sharedVelocity ?? note.velocity;
    if (v === undefined) throw Error("Expected a velocity");
    return v * accent;
  });
  for (const event of strike.triggers)
    yield {
      at: event.at,
      pitches: notes.map((n) => n.note),
      velocity: level * accent,
      ...(velocities.some((v) => v !== level * accent) ? { velocities } : {}),
      gateTicks: scalar(gateTicks),
    };
}

// A clock can belong to a part or be shared across a layer of pitched voices.
// Each clock samples only the voices connected to it, including chords.
export function* attacks(score: Score): Generator<Attack> {
  let previous = -1;
  for (const { at } of score.triggers) {
    if (at === previous) continue;
    previous = at;
    for (const [section, passage] of Object.entries(members(score.at(at)))) {
      const fields = members(passage);
      if (fields.pulse && fields.voices) {
        for (const [part, pitch] of Object.entries(members(fields.voices))) {
          for (const hit of strike(pitch, fields.pulse, 1)) yield { section, part, ...hit };
        }
      } else {
        for (const [part, voice] of Object.entries(fields)) {
          const { pattern, accent } = members(voice);
          if (!pattern) throw Error("Missing pattern");
          const { pitch } = members(pattern);
          if (!pitch) throw Error("Missing pitch");
          for (const hit of strike(pitch, pattern, accent ? scalar(accent) : 1))
            yield { section, part, ...hit };
        }
      }
    }
  }
}
