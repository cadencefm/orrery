import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isNamedLayer } from "../music/expression.ts";
import { type Frame, readScore, type Score } from "../music/score.ts";

function fields(frame: Frame | undefined) {
  assert(frame?.kind === "record");
  return frame.fields;
}
function sample(part: Frame | undefined) {
  const { strike, pitch } = fields(part);
  assert(strike && pitch);
  return strike.triggers.flatMap(() => pitch.state.map((v) => v.value));
}
function example(name: string) {
  return readScore(readFileSync(new URL(`../examples/scores/${name}.json`, import.meta.url), "utf8"));
}

test("the same pitches and impulses give different duets when the clocks trade hands", () => {
  const duet = example("duet");
  const { expression } = duet;
  assert("layer" in expression && isNamedLayer(expression.layer));
  const { left, right } = expression.layer;
  assert(left && right && "layer" in left && "layer" in right);
  assert(isNamedLayer(left.layer) && isNamedLayer(right.layer));
  const swapped = readScore(
    JSON.stringify({
      layer: {
        left: { layer: { pitch: left.layer.pitch, strike: right.layer.strike } },
        right: { layer: { pitch: right.layer.pitch, strike: left.layer.strike } },
      },
    }),
  );
  function observations(score: Score) {
    const t = score.triggers.map((e) => e.at);
    const p = score.spans.map((s) => [s.from, s.to, s.value]);
    return { t, p };
  }
  assert.deepEqual(observations(duet), observations(swapped));
  for (const [t, normal, reversed] of [
    [0, 50, 69],
    [480, 69, 50],
    [1200, 72, 50],
  ] as const) {
    const play = (s: Score) => Object.values(fields(s.at(t))).flatMap(sample);
    assert.deepEqual(play(duet), [{ note: normal }]);
    assert.deepEqual(play(swapped), [{ note: reversed }]);
  }
});

test("clock gaps preserve the time address while the event count falls behind", () => {
  const score = example("clock");
  const { melody, gap, regular } = fields(score.at(960));
  assert.deepEqual(
    melody?.state.map((s) => s.value),
    [{ note: 69 }],
  );
  assert.equal(regular?.triggers.length, 1);
  assert.equal(gap?.triggers.length, 0);
  const later = fields(score.at(1440));
  assert.equal(later.gap?.triggers.length, 1);
  assert.deepEqual(
    later.melody?.state.map((s) => s.value),
    [{ note: 72 }],
  );
});
test("pitch and gate can change independently of strikes", () => {
  const phrase = example("phrase");
  const { pitch, gate, strike } = fields(phrase.at(480));
  assert.deepEqual(
    pitch?.state.map((x) => x.value),
    [{ note: 65 }],
  );
  assert.equal(gate?.state[0]?.value, true);
  assert.equal(strike?.triggers.length, 0);
  assert.deepEqual(sample(phrase.at(960)), [{ note: 69 }]);
});

test("records, tuples, silence and absent shorter parts survive local time mappings", () => {
  const layer = {
    lead: { layer: [{ extent: 3, value: 0 }, { rest: 2 }] },
    gate: { extent: 1, value: false },
    beat: { extent: 3, trigger: true },
  };
  const score = readScore(
    JSON.stringify({ sequence: [{ rest: 1 }, { repeat: 2, of: { rotate: 1, of: { layer } } }] }),
  );
  assert.equal(score.extent, 7);
  assert.equal(score.at(0).kind, "leaf");
  assert.equal(fields(score.at(1)).gate?.state.length, 0);
  for (const t of [2, 5]) {
    const { lead, gate, beat } = fields(score.at(t));
    assert(lead?.kind === "tuple");
    assert.equal(lead.items.length, 2);
    assert.equal(lead.items[0]?.state[0]?.value, 0);
    assert.deepEqual(lead.items[1]?.state, []);
    assert.equal(gate?.state[0]?.value, false);
    assert.deepEqual(beat?.triggers[0]?.turns, [t === 2 ? 0 : 1]);
    assert.equal(beat?.triggers[0]?.at, t);
  }
});
test("role names are data, even when they resemble operators or paths", () => {
  const score = readScore(
    '{"layer":{"__proto__":{"rest":1},"a.b":{"extent":1,"value":2},"a":{"layer":{"b":{"extent":1,"value":2}}},"repeat":{"extent":1,"trigger":true}}}',
  );
  const frame = score.at(0);
  assert(Object.hasOwn(fields(frame), "__proto__"));
  assert.equal(frame.state.length, 2);
  assert.notEqual(frame.state[0]?.source, frame.state[1]?.source);
  assert.equal(fields(frame).repeat?.triggers.length, 1);
  assert.throws(() => readScore('{"layer":{}}'), /nonempty/);
  assert.throws(() => readScore('{"layer":{" ":{"rest":1}}}'), /nonblank/);
  assert.throws(() => readScore('{"layer":{"a.b":{"rest":-1}}}'), /\$\.layer\["a\.b"\]\.rest/);
});
