import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { definition, editBinding, projectFile, readProject } from "../language/document.ts";
import { parseBinding } from "../language/phrase.ts";
import { addVoice, harmony, level, removeVoice, tune } from "../language/voicing.ts";
import { Engine } from "../web/engine.js";
import { compile, editSlot } from "../web/garden.js";

const example = () => readProject(JSON.parse(readFileSync(new URL("../web/Voicings.json", import.meta.url))));
test("bass, degrees and alternate roots follow register without reordering the source", () => {
  const notes = [74, 65, 69, 72, 81];
  const h = harmony(notes);
  assert.equal(h.reading.quality, "minor seventh");
  assert.equal(h.reading.inversion, "First inversion");
  assert.deepEqual(
    h.voices.map((v) => [v.index, v.degree]),
    [
      [1, "♭3"],
      [2, "5"],
      [3, "♭7"],
      [0, "1"],
      [4, "5"],
    ],
  );
  assert.equal(harmony(notes, 5).reading.quality, "major sixth");
  assert.equal(harmony(notes, 5).reading.inversion, "Root position");
  assert.equal(harmony([62, 66, 69, 72]).reading.quality, "dominant seventh");
  assert.equal(harmony([60, 61, 66]).reading, undefined);
  assert.equal(
    harmony([60, 64, 67, 71].map((n) => (n === 60 ? 72 : n))).reading.inversion,
    "First inversion",
  );
});
test("a crossing keeps its voice, sibling spellings and individual dynamics across reload", () => {
  const d = example();
  const text = "turn = [(D4  F4 // inner voice\n A4 B#4)@0.6:6 .] | rotate 1";
  editBinding(d, "p2", text);
  const a = compile(d).table.get("p2");
  const h = tune(a.slots[1], 1, 8, -12);
  assert.equal(level(h, 0), 0.6);
  assert.equal(level(h, 1), 0.5039);
  editSlot(a, 1, h);
  assert.equal(definition(d, d.nodes[0]), text.replace("F4", "C#5@0.5039"));
  assert.deepEqual(compile(readProject(JSON.parse(JSON.stringify(projectFile(d))))).bars, compile(d).bars);
  assert.deepEqual(removeVoice(addVoice(h, 0), 4), h);
  assert.deepEqual(removeVoice(h, 1), { notes: [62, 69, 72], velocity: 0.6, len: 6 });
  assert.throws(() => parseBinding("x = [(D4 F4@1.1)]"));
});
test("accents and preview replacement keep independent levels in the audio engine", () => {
  const d = example();
  d.nodes[0].accents = [0.5];
  editBinding(d, "p2", "turn = [(D4 F4@0.25 A4 C5)@0.8:6 . . .]");
  const song = compile(d),
    event = song.bars[0][0];
  const dsp = new Engine(48000);
  dsp.cmd({ song });
  dsp.hit(event);
  assert.deepEqual(
    dsp.voices.slice(0, 4).map((v) => v.amp),
    [0.2, 0.0625, 0.2, 0.2],
  );
  dsp.hit({ ...event, detail: true }, true);
  dsp.hit({ ...event, detail: true }, true);
  assert.deepEqual(
    dsp.voices.slice(0, 12).map((v) => v.tail),
    [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0],
  );
});
