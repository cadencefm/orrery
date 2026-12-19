import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bindDerived, definition, projectFile, readProject } from "../language/document.ts";
import {
  dialValue,
  moveStrength,
  radiusVelocity,
  setStrength,
  strength,
  velocityRadius,
  velocityUnits,
} from "../language/rhythm.ts";
import { Engine } from "../web/engine.js";
import { compile, derive, drumHit, editSlot, recipe } from "../web/garden.js";

const pocket = () => readProject(JSON.parse(readFileSync(new URL("../web/Pocket.json", import.meta.url))));
test("the dial, the radius and fine adjustments agree from a ghost hit to an accent", () => {
  for (let n = 1; n <= 127; n++) {
    const angle = ((n - 64) / 126) * Math.PI * 1.5;
    assert.equal(dialValue(Math.sin(angle), -Math.cos(angle)), n);
    const hit = moveStrength(drumHit(0, 1), n - 127);
    assert.equal(velocityUnits(hit), n);
    assert.ok(Math.abs(radiusVelocity(velocityRadius(hit.velocity)) - hit.velocity) < 1e-7);
  }
});
test("rhythm edits preserve the sounding notes, internal balance and gate of a stack", () => {
  const hit = { notes: [53, 57, 60], len: 0.8, velocity: 0.6, velocities: [null, 0.8, 0.2] };
  const next = setStrength(hit, 0.4);
  assert.equal(strength(next), 0.4);
  assert.deepEqual(next, { notes: [53, 57, 60], len: 0.8, velocity: 0.3, velocities: [null, 0.4, 0.1] });
  assert.equal(strength(hit), 0.8);
});
test("a local accent changes only the borrowed hit through save, reload and playback", () => {
  const score = pocket(),
    source = score.nodes[0];
  const copy = derive(score, score.sections[0], recipe(source, { start: 0, count: 16 }, "link"));
  bindDerived(score, copy);
  const before = compile(score),
    part = before.table.get(copy.id);
  editSlot(part, 0, setStrength(part.slots[0], 0.28));
  assert.match(definition(score, copy), /set 0 F#2@0\.28/);
  const loaded = readProject(JSON.parse(JSON.stringify(projectFile(score))));
  const after = compile(loaded);
  const take = (m, id) => m.bars.flat().filter((e) => e.i === id);
  assert.deepEqual(take(after, source.id), take(before, source.id));
  assert.deepEqual(
    take(after, copy.id),
    take(before, copy.id).map((e) => (e.step === 0 ? { ...e, velocity: 0.28 } : e)),
  );
  const engine = new Engine(48000);
  engine.cmd({ song: after });
  engine.hit(take(after, copy.id)[0]);
  assert.equal(engine.voices[0].amp, 0.28);
});
