import assert from "node:assert/strict";
import { test } from "node:test";
import { readScore } from "../music/score.ts";
import { attacks } from "../tools/attacks.ts";
import { liveScores } from "../tools/live-scores.mjs";
import { transcribe } from "../tools/transcription.ts";

function translate(song) {
  return readScore(JSON.stringify(transcribe(song.sections)));
}

for (const song of liveScores()) {
  test(`${song.name} can be queried through the final partial cycle`, () => {
    const score = translate(song);
    assert.equal(score.extent, song.model.bars.length * 3840);
    let start = 0;
    for (const section of song.sections) {
      const end = start + section.bars * 3840;
      for (const tick of [start, end - 1]) {
        const parts = score.at(tick).fields[section.name].fields;
        assert.deepEqual(
          Object.keys(parts),
          section.parts.map((p) => p.name),
        );
        for (const p of section.parts) assert.equal(parts[p.name].fields.pattern.kind, "record");
      }
      start = end;
    }
    const sustained = readScore(JSON.stringify(transcribe(song.sections, "hold")));
    assert.deepEqual(Array.from(attacks(sustained)), Array.from(attacks(score)));
    for (const event of attacks(score)) {
      assert(event.at >= 0 && event.at < score.extent);
      assert(event.velocity > 0 && event.velocity <= 1);
      assert(Number.isSafeInteger(event.gateTicks) && event.gateTicks > 0);
    }
  });
}

test("Crossings can take the rhythm of the bass while keeping the pitches of Glass", () => {
  const [song] = liveScores();
  function rebind(policy) {
    const written = transcribe(song.sections, policy);
    const parts = written.sequence[0].layer["Section 1"].layer;
    const glass = parts["Glass 1"].layer.pattern.of.layer;
    glass.strike = parts["Sub bass 3"].layer.pattern.of.layer.strike;
    const score = readScore(JSON.stringify(written));
    const firstBar = Array.from(attacks(score)).filter((h) => h.at < 3840);
    return (part) => firstBar.filter((h) => h.part === part);
  }
  const line = rebind("gaps");
  const held = rebind("hold");
  assert.deepEqual(
    held("Glass 1").map((h) => h.pitches[0]),
    [60, 70, 72, 65, 72, 74],
  );
  assert.deepEqual(
    line("Glass 1").map((h) => h.at),
    line("Meet 4").map((h) => h.at),
  );
  assert.deepEqual(
    line("Glass 1").map((h) => h.pitches[0]),
    [60, 70, 72, 65, 72],
  );
  assert.equal(line("Sub bass 3").length, 6);
});

test("a long gap costs one rest per pitch interval and no trailing clock rests", () => {
  const slots = Array(128).fill(null);
  const note = { notes: [60], velocity: 0.7, len: 2 };
  slots[0] = note;
  slots[126] = note;
  const score = transcribe([{ name: "A", bars: 8, parts: [{ name: "Solo", slots, phase: 0 }] }]);
  const { pitch, strike } = score.sequence[0].layer.A.layer.Solo.layer.pattern.layer;
  assert.deepEqual(
    pitch.sequence.filter((a) => "rest" in a),
    [{ rest: 125 * 240 }, { rest: 240 }],
  );
  assert.deepEqual(strike.sequence, [
    { extent: 126 * 240, trigger: true },
    { extent: 2 * 240, trigger: true },
  ]);
  const rendered = readScore(JSON.stringify(score));
  assert.equal(rendered.extent, 128 * 240);
  assert.deepEqual(
    Array.from(attacks(rendered), (h) => h.at),
    [0, 126 * 240],
  );
});
