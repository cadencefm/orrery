import assert from "node:assert/strict";
import { test } from "node:test";
import { readProject } from "../language/document.ts";
import {
  blank,
  compile,
  cut,
  derive,
  detach,
  duplicate,
  editSlot,
  make,
  note,
  recipe,
  remove,
  section,
  tidelines,
  traceStep,
} from "../web/garden.js";
import { instruments, compile as perform, piece } from "../web/score.js";

function pair() {
  const d = blank(),
    s = section(d, "A", 2),
    a = make(d, s, 9, 16, "Arp"),
    b = make(d, s, 3, 5, "Bass");
  a.notes = { 0: note(60), 3: note(63), 6: note(65), 13: note(68), 15: note(70) };
  b.notes = { 0: note(36), 1: note(43), 4: note(41) };
  return { d, s, a, b };
}
test("Blank really is empty. Sections, lengths and instruments come from the musician", () => {
  const d = blank();
  assert.deepEqual(d.nodes, []);
  assert.deepEqual(d.sections, []);
  assert.deepEqual(compile(d).bars.flat(), []);
  const s = section(d, "test", 4),
    n = make(d, s, 3, 5);
  n.notes[2] = note(41);
  assert.equal(compile(d).bars.flat().length, 13);
});
test("Pull through the origin, reverse the result, edit an ancestor and trace the new note", () => {
  const { d, s, a } = pair();
  const x = derive(d, s, recipe(a, cut(13, 4, 16)));
  const y = derive(d, s, recipe(x, { start: 0, count: 5 }, "reverse"), 10, 12);
  a.notes[0] = note(65);
  const model = compile(d);
  assert.deepEqual(
    model.table.get(y.id).slots.map((n) => n?.notes[0]),
    [undefined, 77, 82, undefined, 80],
  );
  assert.deepEqual([...traceStep(model, y.id, 1).get(a.id)], [0]);
  assert.deepEqual([...traceStep(model, a.id, 0).get(y.id)], [1]);
});
test("Local overrides cut the live dependency for just that step and can restore it", () => {
  const { d, s, a } = pair();
  const x = derive(d, s, recipe(a, cut(13, 4, 16)));
  editSlot(compile(d).table.get(x.id), 3, null);
  assert.equal(traceStep(compile(d), a.id, 0).has(x.id), false);
  a.notes[0] = note(74);
  editSlot(compile(d).table.get(x.id), 3, undefined);
  assert.equal(compile(d).table.get(x.id).slots[3].notes[0], 74);
});
test("All combination gestures resolve both sources with their actual rotations", () => {
  const { d, s, a, b } = pair();
  b.phase = 1;
  const add = (m) => derive(d, s, recipe(a, cut(0, 4, 16), m, b));
  const [stack, weave, meet, chain] = ["stack", "weave", "meet", "chain"].map(add);
  const model = compile(d);
  const slots = (x) => model.table.get(x.id).slots;
  assert.deepEqual(slots(stack)[0].notes, [60, 41]);
  assert.deepEqual(slots(weave)[2].notes, [43]);
  assert.deepEqual(
    slots(meet).map((x) => !!x),
    [true, false, false, false, false],
  );
  assert.equal(slots(chain).length, 10);
  assert.deepEqual(slots(chain)[5].notes, [41]);
});
test("Repeated sections play in order. A variation stays local and survives a round trip", () => {
  const { d, s, a } = pair(),
    repeat = duplicate(d, s);
  editSlot(compile(d).table.get(repeat.parts[0]), 0, note(74));
  a.notes[0] = note(62);
  const model = compile(JSON.parse(JSON.stringify(d)));
  assert.equal(model.bars.length, 4);
  assert.equal(model.bars[0][0].notes[0], 62);
  assert.equal(model.bars[2][0].notes[0], 74);
});
test("Protect a used source until all children can stand alone", () => {
  const { d, s, a } = pair();
  const x = derive(d, s, recipe(a, cut(13, 4, 16)));
  assert.throws(() => remove(d, a.id));
  const original = compile(d).table.get(x.id);
  detach(x, original);
  remove(d, a.id);
  assert.deepEqual(compile(d).table.get(x.id).slots, original.slots);
});
test("Reject cycles and duplicate ownership before playback", () => {
  const { d, s, a } = pair();
  a.input = recipe(a, cut(0, 8, 16));
  assert.throws(() => compile(d));
  delete a.input;
  s.parts.push(a.id);
  assert.throws(() => compile(d));
});
test("Tidelines plays with its original timing, pitches, dynamics and instruments", () => {
  const ref = perform(piece()),
    model = compile(tidelines());
  assert.equal(model.bars.length, 52);
  const actual = model.bars.flat();
  assert.equal(actual.length, 1967);
  ref.bars.flat().forEach((e, j) => {
    const hit = actual[j],
      mix = model.mix[hit.i];
    assert.equal(hit.t, e.t);
    assert.equal(hit.len, e.len);
    assert.deepEqual(hit.notes, e.notes);
    assert.equal(mix.sound, instruments[e.i].sound);
    assert.ok(Math.abs(mix.level * hit.velocity - instruments[e.i].level * e.velocity) < 1e-6);
  });
});

test("Crossings reaches two sections back through Weave and Reverse", async () => {
  const fs = await import("node:fs");
  const data = readProject(
    JSON.parse(fs.readFileSync(new URL("../web/Crossings.json", import.meta.url), "utf8")),
  );
  const model = compile(data);
  const trace = traceStep(model, "p8", 1);
  assert.deepEqual([...trace.get("p7")], [1]);
  assert.deepEqual([...trace.get("p3")], [1]);
  assert.deepEqual([...trace.get("p2")], [6]);
  assert.deepEqual(model.table.get("p8").slots[1].notes, [72]);
  assert.equal(model.bars.length, 4);
});
