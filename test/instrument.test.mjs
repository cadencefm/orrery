import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { editBinding, projectFile, readProject } from "../language/document.ts";
import { compileInstrument } from "../language/instrument.ts";
import { amplitude, cycleFor, oscillator } from "../language/sound.ts";
import { Engine } from "../web/engine.js";
import { compile, editSlot, note, pullBars } from "../web/garden.js";

const lumen = () => readProject(JSON.parse(readFileSync(new URL("../web/Lumen.json", import.meta.url))));
const program = lumen().nodes[0].instrument;
function play(text = program) {
  const d = lumen();
  d.nodes[0].instrument = text;
  return compile(d);
}
const visits = (m) => m.bars.flatMap((bar, i) => bar.map((h) => [(i + h.t) * 16, h.step, h.notes[0]]));
function render(model, rate = 48000) {
  const dsp = new Engine(rate);
  dsp.cmd({ song: structuredClone({ bpm: model.bpm, bars: model.bars, mix: model.mix }), play: true });
  const l = new Float32Array(2 * rate),
    r = l.slice();
  dsp.block(l, r);
  assert.ok(dsp.peakL > 0.01 && dsp.peakL < 1 && dsp.peakR < 1);
  return l;
}
test("Lumen holds each step for two ticks and the clock chooses strikes independently", () => {
  const d = play(),
    notes = d.table.get("p2").slots.map((h) => h.notes[0]);
  assert.deepEqual(
    visits(d),
    notes.map((n, i) => [2 * i, i, n]),
  );
  const late = play(program.replace("[x .]", "[. x]"));
  assert.deepEqual(
    visits(late),
    notes.map((n, i) => [2 * i + 1, i, n]),
  );
  const both = play(program.replace("[x .]", "[x x]"));
  assert.deepEqual(visits(both).slice(0, 4), [
    [0, 0, 62],
    [1, 0, 62],
    [2, 1, 69],
    [3, 1, 69],
  ]);
  const file = lumen();
  pullBars(file, compile(file), "s1", 0, 1);
  assert.deepEqual(visits(compile(file)), visits(d));
  assert.deepEqual(visits(compile(readProject(projectFile(file)))), visits(d));
});
test("turning a control rotates the blend while preserving the phrase and waveform", () => {
  const m = play(),
    turned = play(program.replace("rotate 0", "rotate 5"));
  const { tone } = m.mix.p2.patch,
    b = turned.mix.p2.patch.tone;
  assert.deepEqual(visits(m), visits(turned));
  assert.deepEqual(b.weights, tone.weights.slice(-5).concat(tone.weights.slice(0, -5)));
  assert.deepEqual(b.cycles, tone.cycles);
  assert.notDeepEqual(render(m), render(turned));
  assert.deepEqual(render(m), render(play(program.replace("rotate 0", "rotate -16"))));
});
test("one orbit edit alters one pitch, the blend and the whole oscillator cycle", () => {
  const d = lumen(),
    m = compile(d);
  editSlot(m.table.get("p2"), 1, note(77));
  const after = compile(d);
  assert.equal(visits(m).filter((event, i) => event[2] !== visits(after)[i][2]).length, 1);
  const a = m.mix.p2.patch.tone,
    b = after.mix.p2.patch.tone;
  assert.notDeepEqual(a.weights, b.weights);
  assert.notDeepEqual(a.cycles, b.cycles);
  assert.deepEqual(render(after), render(compile(readProject(projectFile(d)))));
  editBinding(d, "p2", "seed = [D4 . . .]");
  const sparse = compile(d);
  assert.equal(visits(sparse).length, 4);
  assert.ok(render(sparse, 44100).every(Number.isFinite));
});
test("a sine and a wavetable share the same amplitude scale and time units", () => {
  const { tone, envelope } = play().mix.p2.patch;
  const cycle = cycleFor(tone, 440 / 48000);
  assert.equal(amplitude(envelope, 0), 0);
  assert.equal(amplitude(envelope, 0.007), 1);
  assert.equal(amplitude(envelope, 0.927), 0);
  for (const index of [0, 4, 12]) {
    const samples = Array.from({ length: 1024 }, (_, i) => oscillator(tone, cycle, index, i / 1024));
    assert.ok(Math.abs(samples.reduce((s, x) => s + x * x, 0) / 1024 - 0.5) < 1e-5);
  }
  assert.deepEqual(play(program.replace("920ms", "0.92s")).mix.p2.patch.envelope, envelope);
});
test("the two sends add independent returns and malformed patches refuse to play", () => {
  const dry = program.replace("delay 0.32", "delay 0").replace("reverb 0.18", "reverb 0");
  const direct = render(play(dry)),
    delay = render(play(dry.replace("delay 0", "delay 0.5"))),
    room = render(play(dry.replace("reverb 0", "reverb 0.5")));
  const firstChange = (x) => x.findIndex((sample, i) => sample !== direct[i]);
  assert.ok(Math.abs(firstChange(delay) - (48000 * 45) / 92) < 4);
  assert.ok(Math.abs(firstChange(room) - 48000 * 0.0297) < 4);
  for (const broken of [
    program.replace("wave shape", "wave beat"),
    program.replace("7ms", "7"),
    program.replace("prism beat", "prism pitch"),
    program.replace("0.18", "1.2"),
    program.replace("rotate 0", "rotate 0.5"),
    program.replace("prism beat", "prism shape"),
  ]) {
    assert.throws(() => compileInstrument(broken, [note(64)]));
  }
});
test("a sounding voice retains its envelope after a new definition is published", () => {
  const original = play(),
    changed = play(program.replace("920ms", "30ms"));
  function run(edit) {
    const dsp = new Engine(48000);
    dsp.cmd({ song: original, play: true });
    dsp.block(new Float32Array(1024), new Float32Array(1024));
    if (edit) dsp.cmd({ song: changed });
    const left = new Float32Array(25000);
    dsp.block(left, left.slice());
    return left;
  }
  const before = run(false),
    after = run(true);
  assert.deepEqual(before.slice(0, 14000), after.slice(0, 14000));
  assert.notDeepEqual(before.slice(15000), after.slice(15000));
});
