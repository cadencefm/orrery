import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readProject } from "../language/document.ts";
import { confluence } from "../web/confluence.js";
import { Engine } from "../web/engine.js";
import {
  blank,
  compile,
  editSlot,
  make,
  note,
  pullBars,
  remove,
  reprise,
  section,
  tidelines,
} from "../web/garden.js";
import { forget, interval, moveSpan, ungroup, wrap } from "../web/sequences.js";

const song = () =>
  confluence(readProject(JSON.parse(readFileSync(new URL("../web/Crossings.json", import.meta.url)))));
const sound = (model) =>
  model.bars.map((bar) => bar.map(({ i, step: _step, ...event }) => ({ ...event, mix: model.mix[i] })));
test("Nested score events keep the playhead in absolute time", () => {
  const d = song(),
    m = compile(d);
  const id = wrap(d, m, "root", 1, 4);
  const inner = wrap(d, compile(d), id, 1, 2);
  const result = compile(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(result.bars, m.bars);
  assert.equal(result.parent.get(inner), id);
  assert.equal(result.spans.get(inner).start, m.sections[2].start);
  assert.equal(result.spans.get(inner).end, m.sections[3].end);
  for (const owner of ["root", id, inner]) {
    const a = interval(result, owner);
    for (let i = 0; i < a.length; i++) assert.equal(a.index((a.edge(i) + a.edge(i + 1)) / 2), i);
  }
  moveSpan(d, result, inner, -1);
  assert.equal(compile(d).spans.get(inner).start, m.sections[1].start);
  ungroup(d, compile(d), inner);
  ungroup(d, compile(d), id);
  assert.deepEqual(compile(d).spans.get("root").children, compile(d).sections);
});
test("A cut preserves dynamics, pitch, phase, gate and rests across both joins", () => {
  for (const build of [song, tidelines]) {
    const original = build(),
      model = compile(original),
      expected = sound(model);
    for (const s of model.sections) {
      for (const [start, count] of [
        [0, 1],
        [1, s.bars - 2],
        [s.bars - 1, 1],
        [0, s.bars],
      ]) {
        if (count < 1) continue;
        const d = structuredClone(original);
        const { chosen } = pullBars(d, compile(d), s.id, start, count);
        const next = compile(JSON.parse(JSON.stringify(d)));
        assert.equal(next.spans.get(chosen).start, s.start + start);
        assert.deepEqual(sound(next), expected);
      }
    }
  }
});
test("Borrow a sounding fragment, vary it locally, then inherit the source again", () => {
  const d = blank(),
    s = section(d, "Turn", 6),
    n = make(d, s, 7, 5);
  n.notes[1] = note(60);
  const { chosen } = pullBars(d, compile(d), s.id, 1, 2);
  const get = () => compile(d).table.get(compile(d).spans.get(chosen).parts[0]);
  assert.equal(get().slots[0].notes[0], 60);
  editSlot(get(), 0, note(72));
  n.notes[1] = note(67);
  assert.equal(get().slots[0].notes[0], 72);
  assert.equal(get().slots[5].notes[0], 67);
  editSlot(get(), 0, undefined);
  assert.equal(get().slots[0].notes[0], 67);
  const before = sound(compile(d));
  pullBars(d, compile(d), chosen, 0, 1);
  assert.deepEqual(sound(compile(d)), before);
});
test("Removing a last child leaves no ghost passages", () => {
  const d = song(),
    id = d.sections.at(-1).id;
  wrap(d, compile(d), "root", 5, 2);
  const parent = compile(d).parent.get(id);
  wrap(d, compile(d), parent, 1, 1);
  forget(d, compile(d), id);
  remove(d, id);
  assert.equal(compile(d).spans.get(parent).children.length, 1);
});
test("A nested passage repeats after the last visit with local links intact", () => {
  const d = song();
  const id = wrap(d, compile(d), "root", 2, 2);
  const child = wrap(d, compile(d), id, 1, 1);
  const model = compile(d),
    span = model.spans.get(id);
  const copy = reprise(d, span);
  const m = compile(d);
  assert.equal(m.spans.get(copy.id).start, 32);
  assert.equal(m.spans.get(copy.children[1]).name, model.spans.get(child).name + " II");
  assert.deepEqual(sound(m).slice(32), sound(model).slice(span.start, span.end));
});
test("Playing across an extracted child keeps tails, timing and stereo samples intact", () => {
  const d = blank(),
    s = section(d, "Cycle", 4),
    n = make(d, s, 7, 5);
  n.notes[0] = note(60, 0.81, 7);
  n.notes[3] = note(68, 0.72, 3);
  const before = compile(d);
  pullBars(d, before, s.id, 1, 2);
  const after = compile(d);
  const engines = [before, after].map((song) => {
    const e = new Engine(48000);
    e.cmd({ song, play: true, mutes: [] });
    return e;
  });
  const channels = engines.map(() => [new Float32Array(128), new Float32Array(128)]);
  for (let i = 0; i < 3400; i++) {
    for (const [j, engine] of engines.entries()) engine.block(...channels[j]);
    assert.deepEqual(channels[0], channels[1]);
  }
});

test("the drawn one-step range, drag and trim handles share boundaries on both projections", () => {
  const m = compile(song());
  const axis = interval(m, m.table.keys().next().value);
  const n = axis.length;
  for (const amount of [0, 1]) {
    for (let i = 0; i < n; i++) {
      const spec = { mode: "slice", start: i, count: 1 };
      const [lo, hi] = axis.range(spec, amount);
      assert.deepEqual(axis.handles(spec, amount), [lo, hi]);
      for (const p of [0.01, 0.51, 0.99]) assert.equal(axis.at(lo + (hi - lo) * p, amount), i);
    }
  }
  assert.equal(axis.sweep(0, 0.48 / n, 0.1 / n), 1);
  assert.equal(axis.sweep(0, 0, -0.6 / n), -1);
  assert.equal(axis.handles({ mode: "slice", start: n - 1, count: 2 }, 1), null);
});
