import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readProject } from "../language/document.ts";
import { descend, neighborhood, pathTo, relatives } from "../web/branches.js";
import { confluence } from "../web/confluence.js";
import { blank, compile, derive, editSlot, inputs, make, recipe, section, traceStep } from "../web/garden.js";

const seed = readProject(JSON.parse(readFileSync(new URL("../web/Crossings.json", import.meta.url))));
const d = confluence(seed);
const m = compile(d);
function check(list) {
  assert.ok(list.length <= 5);
  const all = [];
  for (const n of list) {
    if (n.folder) {
      assert.ok(n.children.length >= 2);
      const ids = check(n.children);
      assert.deepEqual(n.members, ids);
      all.push(...ids);
    } else all.push(n.id);
  }
  assert.equal(new Set(all).size, all.length);
  for (const id of all) {
    const { list: leaves } = descend(list, pathTo(list, id));
    assert.ok(leaves.some((n) => n.id === id));
  }
  return all;
}
test("Each section and part is reachable without exposing the entire score", () => {
  const root = neighborhood(d, m, "root", false);
  assert.deepEqual(
    [...check(root.right), ...check(root.left).reverse()],
    d.sections.map((s) => s.id),
  );
  for (const s of d.sections) {
    const all = check(neighborhood(d, m, s.id, false).right);
    assert.deepEqual(new Set(all), new Set(s.parts));
  }
});
test("The opening preserves the original four bars of Crossings", () => {
  const opening = compile(seed);
  assert.deepEqual(m.bars.slice(0, 4), opening.bars);
  assert.equal(m.bars.length, 32);
  assert.equal(new Set(d.nodes.map((n) => n.voice)).size, 12);
  assert.equal(d.nodes.flatMap(inputs).length, 49);
});
test("Every focus retains all sources and descendants exactly once even with shared inputs", () => {
  for (const n of d.nodes) {
    const { left, right } = neighborhood(d, m, n.id, true);
    const { before, after } = relatives(d, n.id);
    assert.deepEqual(new Set(check(left)), before);
    assert.deepEqual(new Set(check(right)), after);
    for (const set of [before, after]) assert.ok(!set.has(n.id));
  }
});
test("A held step reaches some but not all of the uses in Drift", () => {
  const { right } = neighborhood(d, m, "p8", true);
  const marks = traceStep(m, "p8", 1);
  const drift = right.find((n) => n.name === "Drift");
  assert.equal(right.flatMap((t) => t.members ?? t.id).length, 14);
  assert.equal(marks.size, 17);
  assert.equal(drift.members.filter((i) => marks.has(i)).length, 1);
  const copy = structuredClone(d);
  editSlot(compile(copy).table.get("p8"), 1, null);
  assert.equal(traceStep(compile(copy), "p8", 1).has("p2"), false);
});
test("One section with 250 copies of one sound can still be opened to any leaf", () => {
  const draft = blank(),
    s = section(draft);
  const a = make(draft, s);
  for (let i = 0; i < 250; i++) derive(draft, s, recipe(a, { start: 0, count: 16 }, "link"));
  const { right } = neighborhood(draft, compile(draft), a.id, true);
  assert.equal(check(right).length, 250);
});
test("A deep chain is a finite series of uses, with no recursive playback", () => {
  const draft = blank(),
    s = section(draft);
  let a = make(draft, s);
  for (let i = 0; i < 225; i++) a = derive(draft, s, recipe(a, { start: 0, count: 16 }, "reverse"));
  const model = compile(draft);
  const { left } = neighborhood(draft, model, a.id, true);
  assert.equal(check(left).length, 225);
  assert.equal(traceStep(model, a.id, 0).size, 226);
});
