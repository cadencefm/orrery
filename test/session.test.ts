import assert from "node:assert/strict";
import test from "node:test";
import { Session } from "../language/session.ts";

test("an edit after saving or branching has a distinct revision even during a typing run", () => {
  const s = new Session<string>(false);
  s.record("a", "p1");
  s.record("ab", "p1", true);
  s.markSaved();
  s.record("abc", "p1", true);
  assert.equal(s.dirty, true);
  assert.equal(s.travel("abcd", "p1")?.data, "abc");
  assert.equal(s.dirty, false);
  assert.equal(s.travel("abc", "p1")?.data, "a");
  s.record("a", "p1");
  assert.equal(s.canRedo, false);
  assert.equal(s.dirty, true);
});
