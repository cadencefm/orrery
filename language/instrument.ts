import { type Hit, lex, type Token } from "./phrase.ts";
import type { Cycle, Envelope, Patch, Tone } from "./sound.ts";

type Op =
  | "contour"
  | "rotate"
  | "sine"
  | "triangle"
  | "wave"
  | "blend"
  | "envelope"
  | "gain"
  | "stretch"
  | "delay"
  | "reverb"
  | "transpose";
const arity: Record<Op, number> = {
  contour: 1,
  rotate: 2,
  sine: 1,
  triangle: 1,
  wave: 2,
  blend: 3,
  envelope: 3,
  gain: 2,
  stretch: 2,
  delay: 2,
  reverb: 2,
  transpose: 2,
};
type Expr =
  | { kind: "ref"; id: Token }
  | { kind: "number"; token: Token; unit: string }
  | { kind: "clock"; cells: boolean[] }
  | { kind: "apply"; fn: Token; args: Expr[] };
type Binding = { name: Token; value: Expr };
type Program = {
  inputs: Binding[];
  name: Token;
  pitch: Token;
  strike: Token;
  locals: Binding[];
  result: Expr;
  output: Expr;
};
function requireThat(ok: unknown, why: string): asserts ok {
  if (!ok) throw Error(why);
}
function parse(text: string): Program {
  const tokens = lex(text).filter((t) => !t.text.startsWith("//"));
  let pos = 0;
  const at = (n = 0) => tokens[pos + n]?.text;
  function take(expected?: string) {
    const t = tokens[pos++];
    requireThat(
      t && (!expected || t.text === expected),
      "Expected " + (expected ?? "an expression") + " near " + (t?.text ?? "the end"),
    );
    return t;
  }
  function id() {
    const t = take();
    requireThat(/^[a-z]\w*$/.test(t.text), "Expected a name near " + t.text);
    return t;
  }
  function bindings() {
    const out: Binding[] = [];
    while (at(1) === "=") {
      const name = id();
      take("=");
      out.push({ name, value: expr() });
    }
    return out;
  }
  function atom(): Expr {
    if (at() === "[") {
      take();
      const cells = [];
      while (at() !== "]") {
        const t = take().text;
        if (t === "|") continue;
        requireThat(t === "x" || t === ".", "A clock takes x or .");
        cells.push(t === "x");
      }
      take("]");
      requireThat(cells.length && cells.length <= 128, "Use 1–128 clock cells");
      return { kind: "clock", cells };
    }
    if (at() === "(") {
      take();
      const x = expr();
      take(")");
      return x;
    }
    if (Number.isFinite(Number(at()))) {
      const token = take(),
        unit = at() === "ms" || at() === "s" ? take().text : "";
      return { kind: "number", token, unit };
    }
    const fn = id();
    if (at() !== "(") return { kind: "ref", id: fn };
    take();
    const args = [expr()];
    while (at() === ",") {
      take();
      args.push(expr());
    }
    take(")");
    return { kind: "apply", fn, args };
  }
  function expr(): Expr {
    let value = atom();
    while (at() === "|") {
      take();
      const fn = id(),
        args: Expr[] = [value];
      const n = Object.hasOwn(arity, fn.text) ? arity[fn.text as Op] : 2;
      while (args.length < n) args.push(atom());
      value = { kind: "apply", fn, args };
    }
    return value;
  }
  const inputs = bindings(),
    name = id();
  requireThat(!Object.hasOwn(arity, name.text), "Choose a different instrument name");
  take("(");
  const pitch = id();
  take(",");
  const strike = id();
  take(")");
  take("=");
  take("{");
  const locals = bindings(),
    result = expr();
  take("}");
  const output = expr();
  requireThat(!at(), "Expected a single output");
  return { inputs, name, pitch, strike, locals, result, output };
}

type Signal =
  | { kind: "phrase"; stretch: number }
  | { kind: "pitch"; ratio: number }
  | { kind: "strike" }
  | { kind: "clock"; cells: boolean[] }
  | { kind: "scalar"; value: number; token: Token; unit: string }
  | { kind: "curve"; values: number[]; rotation?: Token }
  | {
      kind: "oscillator";
      wave: Tone["wave"];
      ratio: number;
      shape?: number[];
      curve?: number[];
      rotation?: Token;
    }
  | { kind: "envelope"; shape: Envelope; attack: Token; decay: Token }
  | {
      kind: "voice";
      osc: Extract<Signal, { kind: "oscillator" }>;
      env: Extract<Signal, { kind: "envelope" }>;
    }
  | { kind: "output"; clock: boolean[]; stretch: number; delay?: Token; reverb?: Token };
type Scope = Map<string, Signal>;
function need<K extends Signal["kind"]>(s: Signal | undefined, kind: K): Extract<Signal, { kind: K }> {
  requireThat(s?.kind === kind, "Expected " + kind + ", got " + (s?.kind ?? "no input"));
  return s as Extract<Signal, { kind: K }>;
}
function numeric(x: Signal | undefined, min: number, max: number, integer = false) {
  const n = need(x, "scalar");
  requireThat(
    !n.unit && n.value >= min && n.value <= max && (!integer || Number.isInteger(n.value)),
    "Choose " + (integer ? "a whole number" : "a value") + " from " + min + " to " + max,
  );
  return n;
}
function seconds(x: Signal | undefined) {
  const n = need(x, "scalar");
  const s = n.value * (n.unit === "ms" ? 0.001 : 1);
  requireThat(n.unit && s >= 0.001 && s <= 2, "Use a time between 1ms and 2s");
  return { s, token: n.token };
}
function contour(slots: readonly (Hit | null)[]) {
  const pitches = slots.map((h) => h?.notes[0]).filter((n): n is number => n !== undefined);
  const lo = Math.min(...pitches),
    hi = Math.max(...pitches);
  return slots.map((h) => (!h ? 0 : hi === lo ? 0.5 : ((h.notes[0] ?? lo) - lo) / (hi - lo)));
}

// Add one harmonic per table so a high note can use a shorter spectrum.
function cycles(values: number[]): Cycle[] {
  const n = values.length,
    size = 1024,
    raw = new Float64Array(size),
    result: Cycle[] = [];
  let energy = 0,
    fundamental = 0;
  for (let k = 1; k <= Math.min(24, n / 2); k++) {
    let re = 0,
      im = 0;
    for (const [i, v] of values.entries()) {
      re += v * Math.cos((2 * Math.PI * k * i) / n);
      im += v * Math.sin((2 * Math.PI * k * i) / n);
    }
    const scale = (k * 2 === n ? 1 : 2) / n;
    re *= scale;
    im *= scale;
    if (k === 1) fundamental = im;
    energy += re * re + im * im;
    const norm = Math.sqrt(energy),
      samples = new Float32Array(size + 1);
    for (let j = 0; j < size; j++) {
      const a = (2 * Math.PI * j) / size;
      const sum = (raw[j] ?? 0) + re * Math.cos(k * a) + im * Math.sin(k * a);
      raw[j] = sum;
      samples[j] = norm < 1e-7 ? Math.sin(a) : sum / norm;
    }
    samples[size] = samples[0] ?? 0;
    result.push({ samples, correlation: norm < 1e-7 ? 1 : fundamental / norm });
  }
  return result;
}
export type Knobs = {
  rotation: Token | undefined;
  attack: Token;
  decay: Token;
  delay: Token | undefined;
  reverb: Token | undefined;
};
export function compileInstrument(
  text: string,
  slots: readonly (Hit | null)[],
): { patch: Patch; knobs: Knobs } {
  requireThat(typeof text === "string" && text.length <= 4096, "An instrument takes up to 4096 characters");
  const program = parse(text);
  function read(e: Expr, env: Scope, apply = false): Signal {
    if (e.kind === "clock") return e;
    if (e.kind === "number")
      return { kind: "scalar", value: Number(e.token.text), unit: e.unit, token: e.token };
    if (e.kind === "ref") {
      const x = env.get(e.id.text);
      requireThat(x, "Unknown signal " + e.id.text);
      return x;
    }
    const op = e.fn.text;
    const [a, b, c] = e.args.map((x) => read(x, env, apply));
    if (apply && op === program.name.text) {
      requireThat(e.args.length === 2, "Connect a phrase and a clock");
      return { kind: "output", stretch: need(a, "phrase").stretch, clock: need(b, "clock").cells };
    }
    requireThat(Object.hasOwn(arity, op) && arity[op as Op] === e.args.length, "Check operation " + op);
    switch (op) {
      case "stretch":
        return { kind: "phrase", stretch: need(a, "phrase").stretch * numeric(b, 1, 16, true).value };
      case "contour":
        need(a, "phrase");
        return { kind: "curve", values: contour(slots) };
      case "rotate": {
        const { values } = need(a, "curve"),
          turn = numeric(b, -128, 128, true);
        return {
          kind: "curve",
          values: values.map(
            (_, i) => values[(i - (turn.value % values.length) + values.length) % values.length] ?? 0,
          ),
          rotation: turn.token,
        };
      }
      case "transpose":
        return { kind: "pitch", ratio: need(a, "pitch").ratio * 2 ** (numeric(b, -48, 48, true).value / 12) };
      case "sine":
      case "triangle":
        return { kind: "oscillator", wave: op, ratio: need(a, "pitch").ratio };
      case "wave":
        return {
          kind: "oscillator",
          wave: "table",
          ratio: need(a, "pitch").ratio,
          shape: need(b, "curve").values,
        };
      case "blend": {
        const dry = need(a, "oscillator"),
          wet = need(b, "oscillator");
        requireThat(
          dry.wave === "sine" && wet.wave === "table" && dry.ratio === wet.ratio && !wet.curve,
          "Blend a sine and a table at the same pitch",
        );
        if (c?.kind === "curve")
          return { ...wet, curve: c.values, ...(c.rotation ? { rotation: c.rotation } : {}) };
        const value = numeric(c, 0, 1).value;
        return { ...wet, curve: slots.map(() => value) };
      }
      case "envelope": {
        need(a, "strike");
        const attack = seconds(b),
          decay = seconds(c);
        return {
          kind: "envelope",
          shape: { attack: attack.s, decay: decay.s },
          attack: attack.token,
          decay: decay.token,
        };
      }
      case "gain":
        return { kind: "voice", osc: need(a, "oscillator"), env: need(b, "envelope") };
      case "delay":
      case "reverb": {
        const bus = need(a, "output");
        requireThat(!bus[op], "Use one " + op + " send");
        return { ...bus, [op]: numeric(b, 0, 1).token };
      }
      default:
        throw Error("Unknown operation " + op);
    }
  }
  function declare(env: Scope, name: Token, s: Signal) {
    requireThat(!env.has(name.text), "Duplicate name " + name.text);
    env.set(name.text, s);
  }
  const env: Scope = new Map([["phrase", { kind: "phrase", stretch: 1 }]]);
  for (const binding of program.inputs) declare(env, binding.name, read(binding.value, env));
  const local = new Map(env);
  declare(local, program.pitch, { kind: "pitch", ratio: 1 });
  declare(local, program.strike, { kind: "strike" });
  for (const binding of program.locals) declare(local, binding.name, read(binding.value, local));
  const { osc, env: envelope } = need(read(program.result, local), "voice");
  const out = need(read(program.output, env, true), "output");
  requireThat(osc.ratio >= 1 / 16 && osc.ratio <= 16 && out.stretch <= 16, "Pitch or stretch outside range");
  const tone: Tone = {
    wave: osc.wave,
    cycles: osc.shape ? cycles(osc.shape) : [],
    ratio: osc.ratio,
    weights: osc.curve ?? [],
  };
  return {
    patch: {
      name: program.name.text,
      tone,
      clock: out.clock,
      stretch: out.stretch,
      envelope: envelope.shape,
      delay: Number(out.delay?.text ?? 0),
      room: Number(out.reverb?.text ?? 0),
    },
    knobs: {
      rotation: osc.rotation,
      attack: envelope.attack,
      decay: envelope.decay,
      delay: out.delay,
      reverb: out.reverb,
    },
  };
}
