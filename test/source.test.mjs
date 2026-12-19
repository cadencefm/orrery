import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bindDerived, definition, editBinding, projectFile, readProject } from "../language/document.ts";
import { parseBinding } from "../language/phrase.ts";
import { readScore } from "../music/score.ts";
import { attacks } from "../tools/attacks.ts";
import { compile, derive, detach, editSlot, note, recipe, traceStep } from "../web/garden.js";

const fixture = JSON.parse(readFileSync(new URL("../web/Crossings.json", import.meta.url)));
const crossings = () => readProject(structuredClone(fixture));
const reload = (d) => readProject(JSON.parse(JSON.stringify(projectFile(d))));
const part = (d, id) => d.nodes.find((n) => n.id === id);
const text = (d, id) => definition(d, part(d, id));

test("Crossings plays the written attacks and follows Glass through Reverse into Weave", () => {
  const d = crossings();
  const actual = compile(d).bars.flatMap((bar, i) =>
    bar.map((h) => [(i + h.t) * 3840, h.i, h.notes, h.velocity, Math.round(h.len * 3840)]),
  );
  const roles = { glass: "p2", reverse: "p3", bass: "p4", meet: "p5", strings: "p7", weave: "p8" };
  const score = readScore(
    readFileSync(new URL("../examples/scores/crossings.json", import.meta.url), "utf8"),
  );
  assert.equal(actual.length, 102);
  assert.deepEqual(
    actual,
    Array.from(attacks(score), (h) => [h.at, roles[h.part], h.pitches, h.velocity, h.gateTicks]),
  );
  editBinding(d, "p2", text(d, "p2").replace("C5", "."));
  const m = compile(d);
  assert.equal(m.bars.flat().length, 90);
  assert.equal(m.table.get("p8").slots[1], null);
  assert.deepEqual([...traceStep(m, "p8", 1).get("p2")], [6]);
  assert.deepEqual(compile(reload(d)).bars, m.bars);
});

test("a rotated pitch edit preserves spelling, phrasing, comments, velocity and duration", () => {
  const d = crossings();
  const original = "lead  =  [ A#4  .  | // first breath\n  (C4 E4)@0.55:3 . ] | rotate -1";
  editBinding(d, "p2", original);
  const a = compile(d).table.get("p2");
  editSlot(a, 1, { ...a.slots[1], notes: [62, 66] });
  assert.equal(text(d, "p2"), original.replace("C4 E4", "D4 F#4"));
  assert.equal(text(d, "p3"), "mirror = lead | cut 0 8 | reverse");
  assert.equal(text(d, "p5"), "meet = bass | cut 0 16 | mask lead");
  assert.deepEqual(compile(reload(d)).bars, compile(d).bars);
  assert.equal(projectFile(d).nodes[0].notes, undefined);
});

test("trimming, changing and restoring a derived step never writes to its source", () => {
  const d = crossings(),
    a = part(d, "p3");
  a.input.start = 15;
  a.input.count = 4;
  a.phase = 1;
  a.shift = 5;
  const m = compile(d),
    glass = text(d, "p2");
  editSlot(m.table.get("p3"), 2, note(57));
  assert.equal(text(d, "p3"), "mirror = glass | cut 15 4 | reverse | transpose 5 | set 1 A3 | rotate 1");
  assert.equal(text(d, "p2"), glass);
  const copy = reload(d);
  assert.deepEqual(compile(copy).bars, compile(d).bars);
  editSlot(compile(copy).table.get("p3"), 2, undefined);
  assert.deepEqual(compile(reload(copy)).bars, m.bars);
  const before = compile(copy);
  detach(part(copy, "p3"), before.table.get("p3"));
  assert.deepEqual(compile(reload(copy)).bars, before.bars);
});

test("pulling a wrapping slice creates an editable named use", () => {
  const d = crossings();
  const n = derive(d, d.sections[0], recipe(part(d, "p2"), { start: 14, count: 5 }));
  bindDerived(d, n);
  assert.match(text(d, n.id), / = glass \| cut 14 5$/);
  const copy = reload(d);
  editBinding(copy, "p2", text(copy, "p2").replace("C4", "F4"));
  assert.equal(compile(copy).table.get(n.id).slots[2].notes[0], 65);
});

test("invalid bindings fail before changing the running phrase", () => {
  const d = crossings(),
    before = structuredClone(d);
  for (const src of [
    "glass = [",
    "glass = [H4]",
    "glass = [D4] | spin 1",
    "glass = mirror",
    "p9 = [D4]",
    "bass = [D4]",
    "glass = glass | reverse",
    "glass = [D4] | cut 0 0",
    "glass = [D4@3]",
    "glass = [D4] | set 0 E4",
  ]) {
    assert.throws(() => editBinding(d, "p2", src));
    assert.deepEqual(d, before);
  }
  assert.throws(() => parseBinding("x = [" + "C4 ".repeat(129) + "]"));
});
