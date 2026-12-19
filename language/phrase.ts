// Source positions use UTF-16 offsets, the same coordinates as text selections.
export type Range = { start: number; end: number };
export type Token = Range & { text: string };
export type Hit = { notes: number[]; velocities?: (number | null)[]; velocity: number; len: number };
export type Cell = Range & { value: Hit | null; tones?: { pitch: Token; end: number }[] };
export type Binary = "mask" | "prefer" | "stack" | "chain";
export type Stage =
  | { op: "cut"; offset: Token; count: Token }
  | { op: "reverse" }
  | { op: Binary; other: Token }
  | { op: "transpose" | "rotate"; amount: Token }
  | { op: "set"; index: Token; cell: Cell };
export type Step = Range & Stage;
export type Binding = {
  name: Token;
  base: ({ kind: "pattern"; cells: Cell[] } & Range) | { kind: "use"; token: Token };
  steps: Step[];
};

const pitches = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
export function spelling(n: number) {
  return String(pitches[n % 12]) + (Math.floor(n / 12) - 1);
}
function pitch(s: string) {
  const parts = /^([A-G])([#b]?)(-1|[0-9])$/.exec(s);
  if (!parts) return NaN;
  return (
    (Number(parts[3]) + 1) * 12 +
    "C D EF G A B".indexOf(parts[1] ?? "") +
    (parts[2] === "#" ? 1 : parts[2] === "b" ? -1 : 0)
  );
}
export function lex(text: string): Token[] {
  if (text.length > 32768) throw Error("Use a shorter phrase");
  return Array.from(
    text.matchAll(/\/\/[^\n]*|[A-G][b#]?(?:-1|\d)\b|[a-zA-Z_]\w*|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|\S/g),
    (m) => ({ text: m[0], start: m.index, end: m.index + m[0].length }),
  );
}
export function parseBinding(text: string): Binding {
  const tokens = lex(text).filter((t) => !t.text.startsWith("//"));
  let i = 0;
  const peek = () => tokens[i]?.text;
  function fail(why: string, at = tokens[i]?.start ?? text.length): never {
    throw Error("Line " + text.slice(0, at).split("\n").length + " · " + why);
  }
  function take() {
    const t = tokens[i++];
    if (!t) fail("Expected another input");
    return t;
  }
  function need(s: string) {
    if (peek() !== s) fail("Expected " + s);
    return take();
  }
  function name() {
    if (!/^[a-z][a-zA-Z0-9_]*$/.test(peek() ?? "")) fail("Expected a binding name");
    return take();
  }
  function integer(low: number, high: number) {
    const t = take(),
      n = Number(t.text);
    if (!Number.isInteger(n) || n < low || n > high)
      fail("Choose an integer from " + low + " to " + high, t.start);
    return t;
  }
  function parameter(key: string, defaultValue: number, max: number) {
    if (peek() !== key) return defaultValue;
    take();
    const t = take(),
      n = Number(t.text);
    if (!(n > 0 && n <= max)) fail("Expected a positive value up to " + max, t.start);
    return n;
  }
  function end() {
    return tokens[i - 1]?.end ?? 0;
  }
  function cell(): Cell {
    const start = tokens[i]?.start ?? text.length;
    if (peek() === ".") return { start, end: take().end, value: null };
    const chord = peek() === "(";
    if (chord) take();
    const notes: number[] = [];
    const velocities: (number | null)[] = [];
    const tones = [];
    do {
      const t = take(),
        n = pitch(t.text);
      if (!(n >= 0 && n <= 127)) fail("Expected a pitch like D4 or a dot for a rest", t.start);
      notes.push(n);
      velocities.push(chord && peek() === "@" ? parameter("@", 0, 1) : null);
      tones.push({ pitch: t, end: end() });
      if (notes.length > 8) fail("At most eight pitches in a chord");
    } while (chord && peek() !== ")");
    if (chord) need(")");
    const velocity = parameter("@", 0.76, 1),
      len = parameter(":", 1.4, 64);
    return {
      start,
      end: end(),
      tones,
      value: { notes, velocity, len, ...(velocities.some((v) => v !== null) ? { velocities } : {}) },
    };
  }
  function phrase(): Binding["base"] {
    if (peek() !== "[") return { kind: "use", token: name() };
    const start = take().start,
      cells: Cell[] = [];
    while (peek() !== "]") {
      if (!peek()) fail("Close the phrase with ]");
      if (peek() === "|") {
        take();
        continue;
      }
      cells.push(cell());
      if (cells.length > 128) fail("At most 128 steps");
    }
    if (!cells.length) fail("Write a note or rest");
    return { kind: "pattern", start, end: take().end, cells };
  }
  function stage(): Stage {
    const op = name().text;
    switch (op) {
      case "cut":
        return { op, offset: integer(0, 127), count: integer(1, 128) };
      case "reverse":
        return { op };
      case "mask":
      case "prefer":
      case "stack":
      case "chain":
        return { op, other: name() };
      case "transpose":
        return { op, amount: integer(-36, 36) };
      case "rotate":
        return { op, amount: integer(-10000, 10000) };
      case "set":
        return { op, index: integer(0, 127), cell: cell() };
      default:
        return fail("Unknown operation “" + op + "”");
    }
  }
  const id = name();
  need("=");
  const base = phrase(),
    steps: Step[] = [];
  while (peek()) {
    const start = need("|").start;
    steps.push({ start, ...stage(), end: end() });
  }
  return { name: id, base, steps };
}
export function printCell(hit: Hit | null) {
  if (!hit) return ".";
  const notes = hit.notes.map((n, i) => spelling(n) + (hit.velocities?.[i] ? "@" + hit.velocities[i] : ""));
  return (
    (notes.length === 1 && !hit.velocities ? notes[0] : "(" + notes.join(" ") + ")") +
    (hit.velocity === 0.76 ? "" : "@" + hit.velocity) +
    (hit.len === 1.4 ? "" : ":" + hit.len)
  );
}
