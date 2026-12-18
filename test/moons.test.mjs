import assert from "node:assert/strict";
import { test } from "node:test";
import { neighborhood } from "../web/branches.js";
import { blank, compile, make, section } from "../web/garden.js";
import { contextMoons, moonAt } from "../web/moons.js";
import { wrap } from "../web/sequences.js";

function fixture() {
  const d = blank(),
    a = section(d, "Intro", 1),
    b = section(d, "Verse", 3);
  const x = make(d, a),
    y = make(d, b);
  const group = wrap(d, compile(d), "root", 0, 2);
  return { d, a, b, x, y, group, m: compile(d) };
}
test("The same corner keeps the score when entering a passage, section or part", () => {
  const { d, b, x, y, group, m } = fixture();
  const roles = (view) => contextMoons(m, view, x.id, null, 940, 967);
  const [score, section, part, sound] = roles(y.id);
  assert.deepEqual(roles(group)[0], score);
  assert.deepEqual(roles(b.id)[0], score);
  assert.equal(roles(b.id)[1].id, group);
  assert.equal(section.id, b.id);
  assert.equal(part.id, x.id);
  assert.equal(sound.id, y.id);
  assert.ok(score.x < 470 && score.y < 480 && section.x > 470 && section.y < 480);
  assert.ok(part.x < 470 && part.y > 480 && sound.x > 470 && sound.y > 480);
  assert.equal(neighborhood(d, m, y.id, false).left.length, 0);
});
test("Enter through the hub, cue absolute bars on the rim, even within nested time", () => {
  const { m, y, group } = fixture();
  const moons = contextMoons(m, y.id, null, null, 990, 840);
  const [score, s] = moons;
  assert.equal(moonAt(moons, m, score).id, "root");
  const right = (o) => ({ x: o.x + o.r, y: o.y });
  assert.equal(moonAt(moons, m, right(score)).target, group);
  assert.equal(moonAt(moons, m, right(score)).bar, 1);
  assert.equal(moonAt(moons, m, { x: s.x, y: s.y + s.r }).bar, 2);
  assert.equal(moonAt(moons, m, { x: 495, y: 420 }), undefined);
});
test("The last part remains reachable after backing out. Empty scores have no moons", () => {
  const { m, y } = fixture();
  assert.deepEqual(
    contextMoons(m, "root", null, y.id, 1050, 820).map((o) => o.role),
    ["Return", "Sound"],
  );
  assert.deepEqual(contextMoons(compile(blank()), "root", null, y.id, 1050, 820), []);
});
