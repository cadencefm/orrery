// The worklet, the offline renderer and the orbit sample the same compiled signals.
export type Cycle = { samples: Float32Array; correlation: number };
export type Tone = { wave: "sine" | "triangle" | "table"; cycles: Cycle[]; ratio: number; weights: number[] };
export type Envelope = { attack: number; decay: number };
export type Patch = {
  name: string;
  stretch: number;
  clock: boolean[];
  envelope: Envelope;
  tone: Tone;
  delay: number;
  room: number;
};
const tau = Math.PI * 2;
export const feedback = 0.44;
export const echoTime = (bpm: number) => 45 / bpm;
export const roomTime = 1.6;

export function amplitude(env: Envelope, t: number) {
  if (t < env.attack) return Math.sin(((t / env.attack) * Math.PI) / 2);
  const u = (t - env.attack) / env.decay;
  return u >= 1 ? 0 : Math.exp(-5 * u) * (1 - u * u);
}

// Select a table with no partial above 0.48 of the device rate. Tables are built
// once on the authoring side. A strike only takes a reference to its cycle.
export function cycleFor(tone: Tone, increment: number) {
  return tone.cycles[Math.min(tone.cycles.length, Math.floor(0.48 / increment)) - 1];
}
export function oscillator(tone: Tone, cycle: Cycle | undefined, step: number, phase: number) {
  if (tone.wave === "triangle") return 1 - 4 * Math.abs(phase - Math.floor(phase + 0.5));
  const pure = Math.sin(phase * tau);
  if (!cycle) return pure;
  const samples = cycle.samples;
  const x = (phase - Math.floor(phase)) * (samples.length - 1),
    i = Math.floor(x);
  const a = samples[i] ?? 0;
  const wet = a + ((samples[i + 1] ?? a) - a) * (x - i);
  const light = tone.weights[step] ?? 1;
  if (light === 1) return wet;
  if (light === 0) return pure;
  const dryGain = Math.cos((light * Math.PI) / 2),
    wetGain = Math.sin((light * Math.PI) / 2);
  return (
    (pure * dryGain + wet * wetGain) /
    Math.sqrt(Math.max(0.25, 1 + 2 * dryGain * wetGain * cycle.correlation))
  );
}

// Parallel damped combs. The two stereo pairs have different lengths and
// the same decay time. Allocate their storage only when the engine starts.
class Comb {
  private readonly buffer: Float32Array;
  private readonly gain: number;
  private at = 0;
  private low = 0;
  constructor(rate: number, seconds: number) {
    this.buffer = new Float32Array(Math.round(rate * seconds));
    this.gain = 0.001 ** (seconds / roomTime);
  }
  sample(input: number) {
    const out = this.buffer[this.at] ?? 0;
    this.low += 0.68 * (out - this.low);
    this.buffer[this.at] = input + this.low * this.gain;
    if (++this.at === this.buffer.length) this.at = 0;
    return out;
  }
}
export class Room {
  private readonly a: Comb;
  private readonly b: Comb;
  private readonly c: Comb;
  private readonly d: Comb;
  left = 0;
  right = 0;
  private tail = 0;
  private readonly frames: number;
  constructor(rate: number) {
    this.a = new Comb(rate, 0.0297);
    this.b = new Comb(rate, 0.0371);
    this.c = new Comb(rate, 0.0313);
    this.d = new Comb(rate, 0.0411);
    this.frames = Math.ceil(rate * roomTime * 2);
  }
  sample(input: number) {
    if (input !== 0) this.tail = this.frames;
    if (this.tail === 0) {
      this.left = 0;
      this.right = 0;
      return;
    }
    this.tail--;
    this.left = 0.38 * (this.a.sample(input) + this.b.sample(input));
    this.right = 0.38 * (this.c.sample(input) + this.d.sample(input));
  }
}
