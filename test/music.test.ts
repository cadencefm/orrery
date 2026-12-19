import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type Expression, isNamedLayer, PPQ } from "../music/expression.ts";
import { readScore, type Score } from "../music/score.ts";

function example(name: string) {
  return readScore(readFileSync(new URL(`../examples/scores/${name}.json`, import.meta.url), "utf8"));
}

const read = (expression: Expression) => readScore(JSON.stringify(expression));
const rotate = (rotate: number, of: Expression) => ({ rotate, of });
const attacks = (score: Score) => score.triggers.map((t) => t.at);
const holds = (score: Score) => score.spans.map(({ from, to, value }) => [from, to, value]);
const state = (score: Score, t: number) => score.at(t).state.map((s) => s.value);

test("legato has 36 ticks of overlap inside a beat", () => {
  const score = example("legato");
  assert.equal(PPQ, 960);
  assert.equal(score.extent, 960);
  assert.deepEqual(holds(score), [
    [0, 960, { note: 60 }],
    [0, 960, { note: 64 }],
    [12, 504, { note: 67, velocity: 0.8 }],
    [468, 960, { note: 69 }],
  ]);
  assert.equal(state(score, 467).length, 3);
  assert.equal(state(score, 468).length, 4);
  assert.equal(state(score, 503).length, 4);
  assert.equal(state(score, 504).length, 3);
  assert.deepEqual(attacks(score), []);
});

test("three scalar pulses against two held zeros share a quarter note", () => {
  const score = example("three-against-two");
  assert.equal(score.extent, 960);
  assert.deepEqual(holds(score), [
    [0, 40, 0.75],
    [0, 240, 0],
    [320, 360, 0.75],
    [480, 720, 0],
    [640, 680, 0.75],
  ]);
  assert.deepEqual(state(score, 40), [0]);
  assert.deepEqual(state(score, 240), []);
});

test("low, zero, silence, and simultaneous triggers are distinct", () => {
  const score = read({
    layer: [
      { extent: 2, value: false },
      { extent: 3, value: 0 },
      { rest: 4 },
      { extent: 2, trigger: true },
      { extent: 2, trigger: true },
    ],
  });
  assert.equal(score.extent, 4);
  assert.deepEqual(state(score, 0), [false, 0]);
  assert.deepEqual(
    score.at(0).triggers.map((e) => e.source),
    ["$.layer[3]", "$.layer[4]"],
  );
  assert.deepEqual(score.at(1).triggers, []);
  assert.deepEqual(state(score, 2), [0]);
  assert.deepEqual(state(score, 3), []);
});

test("one held pitch crosses the seam with no attack at the cut", () => {
  const score = example("across-the-seam");
  assert.equal(score.extent, 960);
  assert.deepEqual(state(score, 0), [{ note: 60 }, true]);
  assert.deepEqual(score.at(0).triggers, []);
  assert.deepEqual(state(score, 119), [{ note: 60 }, true]);
  assert.deepEqual(state(score, 120), [{ note: 67 }, true]);
  assert.deepEqual(state(score, 240), [false]);
  assert.deepEqual(state(score, 720), [{ note: 60 }, true]);
  assert.deepEqual(attacks(score), [120, 720]);
  const fragments = score.spans.filter((s) => typeof s.value === "object" && s.value.note === 60);
  assert.deepEqual(
    fragments.map((s) => [s.from, s.to]),
    [
      [0, 120],
      [720, 960],
    ],
  );
  assert.equal(fragments[0]?.source, fragments[1]?.source);
  const twice = read({ repeat: 2, of: score.expression });
  assert.deepEqual(attacks(twice), [120, 720, 1080, 1680]);
  assert.deepEqual(state(twice, 960), state(twice, 0));
  assert.deepEqual(twice.at(959).state[0]?.turns, [0]);
  assert.deepEqual(twice.at(960).state[0]?.turns, [1]);
  assert.deepEqual(twice.at(1920), { kind: "leaf", state: [], triggers: [] });
});

test("a rising edge depends on what preceded tick zero", () => {
  const gate: Expression = {
    sequence: [
      { extent: 2, value: true },
      { extent: 2, value: false },
    ],
  };
  const shifted = read(rotate(-1, gate));
  const high = (t: number) => shifted.at(t).state[0]?.value === true;
  function rises(initial: boolean) {
    const edges: number[] = [];
    let prior = initial;
    for (let t = 0; t < shifted.extent; t++) {
      const next = high(t);
      if (next && !prior) edges.push(t);
      prior = next;
    }
    return edges;
  }
  assert.deepEqual(rises(false), [0, 3]);
  assert.deepEqual(rises(high(shifted.extent - 1)), [3]);
  assert.deepEqual(attacks(shifted), []);
  assert.deepEqual(attacks(read(rotate(-1, { extent: 4, trigger: true }))), [3]);
});

test("a layer waits for the longest child and never repeats the shorter one", () => {
  const score = read({
    sequence: [{ layer: [{ rest: 480 }, { extent: 120, value: -1 }] }, { extent: 1, value: 2 }],
  });
  assert.equal(score.extent, 481);
  assert.deepEqual(holds(score), [
    [0, 120, -1],
    [480, 481, 2],
  ]);
});

test("a repeated chord and two repeating voices preserve different authored structures", () => {
  const low = { extent: 480, value: { note: 60 } },
    high = { extent: 480, value: { note: 67 } };
  const chords = { repeat: 2, of: { layer: [low, high] } };
  const voices = {
    layer: [
      { repeat: 2, of: low },
      { repeat: 2, of: high },
    ],
  };
  const a = read(chords),
    b = read(voices);
  assert.deepEqual(holds(a), holds(b));
  assert.deepEqual(a.expression, chords);
  assert.deepEqual(b.expression, voices);
  assert.notDeepEqual(a.spans, b.spans);
});

test("the chorus owns the pickup and its downbeat meets the end of the verse", () => {
  const score = example("pickup");
  const { expression } = score;
  assert("layer" in expression && !isNamedLayer(expression.layer));
  const [verse, placed] = expression.layer;
  assert(verse && placed && "rotate" in placed && "sequence" in placed.of);
  const [chorus] = placed.of.sequence;
  assert(chorus);
  assert.equal(read(chorus).extent, 4320);
  assert.equal(score.extent, 7680);
  assert.deepEqual(holds(score), [
    [0, 3840, { note: 48 }],
    [3360, 3520, { note: 62 }],
    [3520, 3680, { note: 64 }],
    [3680, 3840, { note: 67 }],
    [3840, 7680, { note: 69 }],
  ]);
  const explicit = read({ layer: [verse, { sequence: [{ rest: 3360 }, chorus] }] });
  assert.equal(score.extent, explicit.extent);
  assert.deepEqual(holds(score), holds(explicit));
});

test("phase acts on the phrase before placement acts on the padded lane", () => {
  const phrase = {
    sequence: [
      { extent: 120, value: 1 },
      { extent: 120, value: 2 },
    ],
  };
  const placed = rotate(480, { sequence: [rotate(-120, phrase), { rest: 720 }] });
  const score = read({ sequence: [{ extent: 240, value: 0 }, placed, { extent: 1, value: 3 }] });
  assert.equal(score.extent, 1201);
  assert.deepEqual(holds(score), [
    [0, 240, 0],
    [720, 840, 2],
    [840, 960, 1],
    [1200, 1201, 3],
  ]);
});

test("padding and rotating agrees with delay at every fitting offset", () => {
  const phrase: Expression = {
    layer: [
      { sequence: [{ extent: 1, value: 1 }, { rest: 1 }, { extent: 2, value: 2 }] },
      { extent: 1, trigger: true },
    ],
  };
  const lane = { sequence: [phrase, { rest: 12 }] };
  for (let offset = 0; offset <= 12; offset++) {
    const sequence: Expression[] = [];
    if (offset) sequence.push({ rest: offset });
    sequence.push(phrase);
    if (offset < 12) sequence.push({ rest: 12 - offset });
    const placed = read(rotate(offset, lane)),
      explicit = read({ sequence });
    assert.equal(placed.extent, 16);
    assert.deepEqual(holds(placed), holds(explicit));
    assert.deepEqual(attacks(placed), attacks(explicit));
  }
});

test("inverse turns rejoin cuts without merging distinct equal atoms", () => {
  const phrase: Expression = {
    sequence: [
      { extent: 3, value: true },
      { extent: 3, value: true },
      { extent: 1, trigger: true },
    ],
  };
  const original = read(phrase);
  for (const n of [-15, -7, -1, 0, 1, 6, 7, 8, Number.MAX_SAFE_INTEGER]) {
    const turned = read(rotate(n, phrase));
    const inverse = read(rotate(-n, turned.expression));
    assert.deepEqual(holds(inverse), holds(original));
    assert.deepEqual(attacks(inverse), attacks(original));
    const sum = read(rotate((n % 7) + 3, phrase)),
      composed = read(rotate(3, turned.expression));
    assert.deepEqual(holds(composed), holds(sum));
    assert.deepEqual(attacks(composed), attacks(sum));
  }
});

test("inverse time lookup agrees with projected spans and impulses at every tick", () => {
  const seam = example("across-the-seam");
  const nested = read({
    sequence: [
      { rest: 3 },
      rotate(117, {
        layer: [
          { repeat: 3, of: seam.expression },
          { extent: 300, value: 0 },
        ],
      }),
      { extent: 1, value: 1 },
    ],
  });
  for (const score of [nested, seam, example("pickup"), example("legato"), example("three-against-two")]) {
    for (let t = -1; t <= score.extent; t++) {
      const actual = score.at(t);
      const expected = score.spans
        .filter((s) => s.from <= t && t < s.to)
        .map(({ source, via, turns, value }) => ({ source, via, turns, value }));
      const order = (a: { source: string }, b: { source: string }) => a.source.localeCompare(b.source);
      assert.deepEqual([...actual.state].sort(order), expected.sort(order), `state at tick ${t}`);
      assert.deepEqual(
        actual.triggers,
        score.triggers.filter((e) => e.at === t),
        `triggers at tick ${t}`,
      );
    }
  }
  assert.throws(() => nested.at(0.5), /integer/);
});

test("a long constant stays a single span for every rotation", () => {
  const extent = Number.MAX_SAFE_INTEGER;
  const score = read(rotate(-1, { extent, value: 0 }));
  assert.deepEqual(holds(score), [[0, extent, 0]]);
  assert.deepEqual(state(score, extent - 1), [0]);
});

test("invalid expressions identify the offending field", () => {
  const cases: [unknown, string][] = [
    [null, "$"],
    [{ rest: 0 }, "$.rest"],
    [{ extent: 0.25, value: 1 }, "$.extent"],
    [{ layer: [] }, "$.layer"],
    [{ sequence: [{ extent: 1, value: { note: 128 } }] }, "$.sequence[0].value.note"],
    [{ extent: 2, value: { note: 70, velocity: 1.5 } }, "$.value.velocity"],
    [{ extent: 2, value: 1, gate: { on: -1, off: 1 } }, "$.gate"],
    [{ extent: 1, value: 1, trigger: true }, "$.value"],
    [{ extent: 1, trigger: false }, "$.trigger"],
    [{ extent: 1, value: null }, "$.value"],
    [{ rotate: 0.5, of: { rest: 10 } }, "$.rotate"],
    [{ rotate: 1 }, "$.of"],
    [{ rest: 2, extent: 1 }, "$.extent"],
    [{ repeat: 0, of: { rest: 1 } }, "$.repeat"],
    [{ repeat: 10_000_000, of: { rest: 1 } }, "$.of"],
    [{ sequence: [{ rest: Number.MAX_SAFE_INTEGER }, { rest: 1 }] }, "$.sequence"],
  ];
  for (const [node, path] of cases)
    assert.throws(
      () => readScore(JSON.stringify(node)),
      (error: unknown) => error instanceof TypeError && error.message.startsWith(path + ":"),
    );
});

test("state and impulses obey the inverse rotation law independently", () => {
  const source = example("across-the-seam");
  for (const delta of [-961, -360, 0, 1, 120, 960, 1919]) {
    const shifted = read(rotate(delta, source.expression));
    for (let t = 0; t < source.extent; t++) {
      const local = (((t - delta) % source.extent) + source.extent) % source.extent;
      assert.deepEqual(state(shifted, t), state(source, local));
      assert.equal(shifted.at(t).triggers.length, source.at(local).triggers.length);
    }
  }
});
