import {
  type Expression,
  isNamedLayer,
  limits,
  memberPath,
  parseDocument,
  tick,
  type Value,
} from "./expression.ts";

// Reusing an atom preserves its source. Reference sites and repeat indices
// distinguish uses, even when two of them sound at the same instant.
type Address = {
  readonly source: string;
  readonly via: readonly string[];
  readonly turns: readonly number[];
};
export type Held = Address & { readonly value: Value };
export type Span = Held & { readonly from: number; readonly to: number };
export type Occurrence = Address & { readonly at: number };
type Performance = { readonly spans: readonly Span[]; readonly triggers: readonly Occurrence[] };
type Signals = { readonly state: readonly Held[]; readonly triggers: readonly Occurrence[] };
export type Frame = Signals &
  (
    | { readonly kind: "leaf" }
    | { readonly kind: "tuple"; readonly items: readonly Frame[] }
    | { readonly kind: "record"; readonly fields: Readonly<Record<string, Frame>> }
  );
export type Score = Performance & {
  readonly expression: Expression;
  readonly extent: number;
  at(t: number): Frame;
};

// Request a half-open interval in the current clock. "out" is the absolute
// position of "lo". The same traversal serves a whole score and a single tick.
type Window = { lo: number; hi: number; out: number; turns: readonly number[] };
type Output = {
  hold(span: Span): void;
  trigger(event: Occurrence): void;
  split?(shape: number | readonly string[]): readonly Output[];
};
type Plan = { extent: number; visit(window: Window, output: Output): void };

function within(child: Plan, start: number, w: Window, output: Output) {
  const lo = Math.max(w.lo, start);
  const hi = Math.min(w.hi, start + child.extent);
  if (lo >= hi) return;
  child.visit({ lo: lo - start, hi: hi - start, out: w.out + (lo - w.lo), turns: w.turns }, output);
}

function compose(parts: Plan[], shape?: number | readonly string[]): Plan {
  let extent = 0;
  const children = parts.map((child) => {
    const start = shape === undefined ? extent : 0;
    extent = Math.max(extent, start + child.extent);
    return { child, start };
  });
  return {
    extent,
    visit(w, output) {
      const ports = shape === undefined ? undefined : output.split?.(shape);
      for (const [i, { child, start }] of children.entries()) {
        if (start >= w.hi) break;
        within(child, start, w, ports?.[i] ?? output);
      }
    },
  };
}

function repeat(child: Plan, count: number, path: string): Plan {
  const period = child.extent;
  return {
    extent: tick(count * period, path + ".repeat"),
    visit(w, output) {
      for (let start = w.lo - (w.lo % period); start < w.hi; start += period) {
        within(child, start, { ...w, turns: [...w.turns, start / period] }, output);
      }
    },
  };
}

// Pull the requested interval back through the rotation. It crosses the
// source seam at most once. Neither cut introduces a trigger.
function rotate(child: Plan, shift: number): Plan {
  const width = child.extent;
  const remainder = shift % width;
  const delta = remainder < 0 ? width + remainder : remainder;
  return {
    extent: width,
    visit(w, output) {
      const lo = w.lo < delta ? width - (delta - w.lo) : w.lo - delta;
      const length = w.hi - w.lo;
      const first = Math.min(length, width - lo);
      child.visit({ ...w, lo, hi: lo + first }, output);
      if (first < length) child.visit({ ...w, lo: 0, hi: length - first, out: w.out + first }, output);
    },
  };
}

// Choose a branch on the same clock. A zero or low gate is still present.
// Partition only at changes of occupancy, never at every tick.
function choose(condition: Plan, yes: Plan, no?: Plan): Plan {
  const extent = Math.max(condition.extent, yes.extent, no?.extent ?? 0);
  const ranges: { from: number; to: number; branch: Plan }[] = [];
  let cursor = 0;
  for (const { from, to } of perform(condition).spans) {
    if (to <= cursor) continue;
    if (no && from > cursor) ranges.push({ from: cursor, to: from, branch: no });
    const previous = ranges.at(-1);
    if (previous && previous.branch === yes && from <= cursor) previous.to = to;
    else ranges.push({ from, to, branch: yes });
    cursor = to;
  }
  if (no && cursor < extent) ranges.push({ from: cursor, to: extent, branch: no });
  return {
    extent,
    visit(w, output) {
      for (const range of ranges) {
        if (range.from >= w.hi) break;
        const lo = Math.max(w.lo, range.from),
          hi = Math.min(w.hi, range.to);
        if (lo < hi) within(range.branch, 0, { ...w, lo, hi, out: w.out + (lo - w.lo) }, output);
      }
    },
  };
}

function prepare(document: ReturnType<typeof parseDocument>): Plan {
  const active = new Set<Expression>();
  let remaining = limits.size;
  function build(
    node: Expression,
    path: string,
    depth: number,
    copies: number,
    via: readonly string[],
    backwards?: boolean,
  ): Plan {
    if (depth > limits.depth) throw new TypeError(path + ": nesting limit exceeded");
    remaining -= copies;
    if (remaining < 0) throw new TypeError(path + ": expanded expression limit exceeded");
    if (active.has(node)) throw new TypeError(path + ": circular reference via " + via.join(" → "));
    active.add(node);
    const child = (expr: Expression, location: string, turns = copies, flip?: boolean) =>
      build(expr, location, depth + 1, turns, via, flip);
    let plan: Plan;
    if ("ref" in node) {
      const target = document.resolve(node.ref, path + ".ref");
      plan = build(target.node, target.path, depth + 1, copies, [...via, path], backwards);
    } else if ("reverse" in node) {
      plan = child(node.reverse, path + ".reverse", copies, !backwards);
    } else if ("sequence" in node) {
      const parts = node.sequence.map((expr, i) => child(expr, memberPath(path + ".sequence", i)));
      plan = compose(backwards ? parts.reverse() : parts);
    } else if (backwards !== undefined) {
      throw new TypeError(path + ": reverse expects a sequence");
    } else if ("layer" in node) {
      const layer = node.layer;
      if (isNamedLayer(layer)) {
        const keys = Object.keys(layer);
        plan = compose(
          Object.entries(layer).map(([key, expr]) => child(expr, memberPath(path + ".layer", key))),
          keys,
        );
      } else {
        plan = compose(
          layer.map((expr, i) => child(expr, memberPath(path + ".layer", i))),
          layer.length,
        );
      }
    } else if ("repeat" in node) {
      plan = repeat(child(node.of, path + ".of", copies * node.repeat), node.repeat, path);
    } else if ("rotate" in node) {
      plan = rotate(child(node.of, path + ".of"), node.rotate);
    } else if ("whenPresent" in node) {
      plan = choose(
        child(node.whenPresent, path + ".whenPresent"),
        child(node.take, path + ".take"),
        node.otherwise && child(node.otherwise, path + ".otherwise"),
      );
    } else if ("rest" in node) {
      plan = { extent: node.rest, visit() {} };
    } else if ("trigger" in node) {
      plan = {
        extent: node.extent,
        visit({ lo, out, turns }, output) {
          if (lo === 0) output.trigger({ source: path, via, turns, at: out });
        },
      };
    } else {
      plan = {
        extent: node.extent,
        visit({ lo, hi, out, turns }, output) {
          output.hold({ source: path, via, turns, value: node.value, from: out, to: out + (hi - lo) });
        },
      };
    }
    tick(plan.extent, "sequence" in node ? path + ".sequence" : path);
    active.delete(node);
    return plan;
  }
  return build(document.expression, "$", 0, 1, []);
}

function perform(root: Plan): Performance {
  const spans: Span[] = [],
    triggers: Occurrence[] = [];
  // Inverse turns can rejoin fragments. Never fuse equal values belonging
  // to different atoms or different traversals of the same atom.
  const last = new Map<string, number>();
  // A sparse mask can cut many simultaneous holds into separate fragments.
  function reserve() {
    if (spans.length + triggers.length >= limits.size)
      throw new RangeError("projection exceeds the contribution limit");
  }
  root.visit(
    { lo: 0, hi: root.extent, out: 0, turns: [] },
    {
      hold(span) {
        const key = JSON.stringify([span.source, span.via, span.turns]);
        const i = last.get(key);
        if (i !== undefined) {
          const previous = spans[i];
          if (previous && previous.to === span.from) {
            spans[i] = { ...previous, to: span.to };
            return;
          }
        }
        reserve();
        last.set(key, spans.length);
        spans.push(span);
      },
      trigger(event) {
        reserve();
        triggers.push(event);
      },
    },
  );
  spans.sort((a, b) => a.from - b.from);
  triggers.sort((a, b) => a.at - b.at);
  return { spans, triggers };
}

// At one tick only layers fan out. The same traversal selects the active
// sequence child, repetition and local phase for flat and structured views.
type FrameSink = Output & { result(): Frame };

function frameSink(): FrameSink {
  let result = (): Frame => ({ kind: "leaf", state: [], triggers: [] });
  return {
    hold({ source, via, turns, value }) {
      result = () => ({ kind: "leaf", state: [{ source, via, turns, value }], triggers: [] });
    },
    trigger(event) {
      result = () => ({ kind: "leaf", state: [], triggers: [event] });
    },
    split(shape) {
      const branches =
        typeof shape === "number"
          ? Array.from({ length: shape }, (_, i) => ({ key: i, sink: frameSink() }))
          : shape.map((key) => ({ key, sink: frameSink() }));
      result = () => {
        const entries = branches.map(({ key, sink }) => [key, sink.result()] as const);
        const items = entries.map(([, frame]) => frame);
        const signals = {
          state: items.flatMap((child) => child.state),
          triggers: items.flatMap((child) => child.triggers),
        };
        return typeof shape === "number"
          ? { kind: "tuple", items, ...signals }
          : { kind: "record", fields: Object.fromEntries(entries), ...signals };
      };
      return branches.map(({ sink }) => sink);
    },
    result: () => result(),
  };
}

export function readScore(text: string): Score {
  const document = parseDocument(text);
  const { expression } = document;
  const root = prepare(document);
  const extent = root.extent;
  return {
    expression,
    extent,
    ...perform(root),
    at(t: number) {
      tick(t, "tick");
      const sink = frameSink();
      if (t >= 0 && t < extent) root.visit({ lo: t, hi: t + 1, out: t, turns: [] }, sink);
      return sink.result();
    },
  };
}
