import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Expression } from "../music/expression.ts";
import { readScore, type Score } from "../music/score.ts";
import { attacks } from "../tools/attacks.ts";

const read = (expression: Expression) => readScore(JSON.stringify(expression));
const trigger = { extent: 2, trigger: true } as const;
const pitch = { extent: 3, value: { note: 60 } };
const values = (s: Score, t: number) => s.at(t).state.map((h) => h.value);

test("a forward reference plays the named expression on the clock of its use", () => {
  const song = read({
    sequence: [
      { ref: "whitewater.current.undercurrent" },
      {
        layer: { whitewater: { repeat: 3, of: { layer: { current: { layer: { undercurrent: pitch } } } } } },
      },
    ],
  });
  assert.equal(song.extent, 12);
  assert.equal(song.spans.length, 4);
  assert.deepEqual(
    song.spans.map((h) => h.from),
    [0, 3, 6, 9],
  );
  assert.equal(new Set(song.spans.map((h) => h.source)).size, 1);
  assert.deepEqual(
    song.spans.map((h) => h.turns),
    [[], [0], [1], [2]],
  );
  assert.deepEqual(song.spans[0]?.via, ["$.sequence[0]"]);
});

test("repeated references keep distinct use paths without renaming their source", () => {
  const s = read({ layer: { a: pitch, b: { ref: "a" }, c: { sequence: [{ ref: "b" }, { ref: "b" }] } } });
  assert.equal(s.spans.length, 4);
  assert.equal(s.at(0).state.length, 3);
  assert.equal(new Set(s.spans.map((v) => v.source)).size, 1);
  assert.equal(new Set(s.spans.map((v) => JSON.stringify(v.via))).size, 4);
  assert.deepEqual(s.spans.at(-1)?.via, ['$.layer["c"].sequence[1]', '$.layer["b"]']);
});

test("exact segments distinguish a literal dot from descent and allow unusual names", () => {
  const s = read({
    layer: { "a.b": pitch, a: { layer: { b: trigger } }, literal: { ref: ["a.b"] }, nested: { ref: "a.b" } },
  });
  assert.equal(s.at(0).state.length, 2);
  assert.equal(s.at(0).triggers.length, 2);
  const event = s.at(0).triggers[1];
  assert.equal(event?.source, '$.layer["a"].layer["b"]');
  assert.deepEqual(event?.via, ['$.layer["nested"]']);
});

test("ambiguous, missing, cyclic and excessive expansions fail before performance", () => {
  const duplicate = { layer: { a: pitch } };
  const invalid: [unknown, RegExp][] = [
    [{ ref: "a..b" }, /nonblank/],
    [{ ref: [] }, /name/],
    [{ ref: "toString" }, /unknown/],
    [{ sequence: [duplicate, duplicate, { ref: "a" }] }, /ambiguous/],
    [{ layer: { a: { ref: "a" } } }, /circular/],
    [{ layer: { a: { ref: "b" }, b: { ref: "a" } } }, /circular/],
    [{ layer: { a: { repeat: 100, of: pitch }, b: { repeat: 200, of: { ref: "a" } } } }, /expanded/],
    [{ reverse: pitch }, /sequence/],
    [{ reverse: { reverse: pitch } }, /sequence/],
  ];
  for (const [input, message] of invalid) assert.throws(() => readScore(JSON.stringify(input)), message);
});

test("reverse moves whole sequence elements, keeping their gates and impulses facing forward", () => {
  const phrase = { sequence: [trigger, { rest: 1 }, pitch] };
  const reversed = read({ reverse: phrase });
  assert.deepEqual(
    reversed.spans.map((s) => [s.from, s.to]),
    [[0, 3]],
  );
  assert.deepEqual(
    reversed.triggers.map((t) => t.at),
    [4],
  );
  assert.equal(reversed.spans[0]?.source, "$.reverse.sequence[2]");
  assert.equal(read({ reverse: { reverse: phrase } }).triggers[0]?.at, 0);
});

test("presence selects at the current time, including zero and low, without retriggering", () => {
  const mask = { sequence: [{ rest: 1 }, { extent: 1, value: 0 }, { extent: 1, value: false }, trigger] };
  const score = read({
    whenPresent: mask,
    take: {
      layer: [
        { extent: 5, value: 1 },
        { extent: 5, trigger: true },
      ],
    },
    otherwise: { extent: 6, value: -1 },
  });
  assert.deepEqual(
    score.spans.map((h) => [h.from, h.to, h.value]),
    [
      [0, 1, -1],
      [1, 3, 1],
      [3, 6, -1],
    ],
  );
  assert.deepEqual(score.triggers, []);
  assert.deepEqual(values(score, 2), [1]);
  assert.deepEqual(values(score, 3), [-1]);
  assert.deepEqual(values(read({ whenPresent: trigger, take: pitch }), 0), []);
});

test("nested rotations of a masked reference agree with point queries", () => {
  const shared = {
    whenPresent: { layer: [pitch, { sequence: [{ rest: 1 }, pitch] }] },
    take: { repeat: 3, of: trigger },
  };
  const s = read({ layer: { shared, other: { rotate: 3, of: { ref: "shared" } } } });
  assert.deepEqual(
    s.triggers.map((e) => e.at),
    [0, 2, 3, 5],
  );
  for (let t = 0; t < s.extent; t++)
    assert.deepEqual(
      s.at(t).triggers,
      s.triggers.filter((e) => e.at === t),
    );
});

test("one missing Glass note propagates through Reverse, Meet and Weave", () => {
  const json = readFileSync(new URL("../examples/scores/crossings.json", import.meta.url), "utf8");
  const before = readScore(json);
  const original = Array.from(attacks(before));
  assert.equal(before.extent, 15360);
  assert.equal(original.length, 102);
  const viaWeave = before.at(7920).state.find((h) => typeof h.value === "object");
  assert.equal(viaWeave?.source, before.at(1440).state.find((h) => typeof h.value === "object")?.source);
  assert.equal(viaWeave?.via.length, 2);
  const changed = JSON.parse(json);
  changed.sequence[0].layer.opening.of.layer.voices.layer.glass.sequence[0].layer.call.sequence[6] = {
    rest: 240,
  };
  const after = readScore(JSON.stringify(changed));
  const remaining = Array.from(attacks(after));
  const removed = original.filter(
    (hit) => !remaining.some((other) => other.part === hit.part && other.at === hit.at),
  );
  assert.equal(after.extent, before.extent);
  assert.equal(remaining.length, 90);
  for (const [part, ticks] of Object.entries({
    glass: [1440, 5280],
    reverse: [240, 2160, 4080, 6000],
    meet: [1440, 5280],
    weave: [7920, 9840, 11760, 13680],
    bass: [],
    strings: [],
  }))
    assert.deepEqual(
      removed.filter((hit) => hit.part === part).map((hit) => hit.at),
      ticks,
    );
});

test("a condition cannot expand a small layer into an unbounded number of fragments", () => {
  const gate = { repeat: 130, of: { sequence: [{ extent: 1, value: 1 }, { rest: 1 }] } };
  const bank = { layer: Array.from({ length: 130 }, () => ({ extent: 260, value: 0 })) };
  assert.throws(() => read({ whenPresent: gate, take: bank }), /contribution limit/);
});
