// The app supplies the resolved, per-turn parts. Compare the new interpretation
// with its separate bar schedule only after a round trip through JSON.
import { mkdirSync, writeFileSync } from "node:fs";
import { PPQ } from "../music/expression.ts";
import { readScore } from "../music/score.ts";
import { attacks } from "./attacks.ts";
import { liveScores } from "./live-scores.mjs";
import { transcribe } from "./transcription.ts";

function compare(song, score) {
  const barTicks = 4 * PPQ;
  const address = (section, part, tick) => JSON.stringify([section, part, tick]);
  const live = new Map();
  for (const [bar, hits] of song.model.bars.entries()) {
    for (const hit of hits) {
      const { s, n } = song.model.table.get(hit.i);
      live.set(address(s.name, n.name, (bar + hit.t) * barTicks), hit);
    }
  }
  let chords = 0,
    notes = 0,
    changed = 0,
    extra = 0,
    rounded = 0,
    maxDelta = 0;
  for (const attack of attacks(score)) {
    const { section, part, at, pitches, velocity, gateTicks } = attack;
    chords++;
    notes += pitches.length;
    const key = address(section, part, at);
    const hit = live.get(key);
    if (!hit) {
      extra++;
      continue;
    }
    live.delete(key);
    if (
      JSON.stringify(hit.notes) !== JSON.stringify(pitches) ||
      pitches.some((_, i) => (attack.velocities?.[i] ?? velocity) !== (hit.velocities?.[i] ?? hit.velocity))
    )
      changed++;
    const delta = Math.abs(gateTicks - hit.len * barTicks);
    if (delta > 1e-8) {
      rounded++;
      maxDelta = Math.max(maxDelta, delta);
    }
  }
  const parts = song.sections.flatMap((s) => s.parts);
  return {
    bars: score.extent / barTicks,
    parts: parts.length,
    attacks: chords,
    notes,
    missing: live.size,
    extra,
    changed,
    rounded,
    maxTicks: +maxDelta.toFixed(3),
    prefixes: song.sections.reduce(
      (n, s) => n + s.parts.filter((p) => (s.bars * 16) % p.slots.length !== 0).length,
      0,
    ),
    resolvedLinks: song.links,
  };
}

function size(expression) {
  let stored = 0,
    expanded = 0,
    rests = 0;
  function visit(node, copies) {
    stored++;
    expanded += copies;
    if ("rest" in node) rests += copies;
    if ("of" in node) visit(node.of, copies * (node.repeat ?? 1));
    else for (const child of Object.values(node.sequence ?? node.layer ?? [])) visit(child, copies);
  }
  visit(expression, 1);
  return { stored, expanded, rests };
}

const directory = new URL("../generated/scores/", import.meta.url);
mkdirSync(directory, { recursive: true });
const sizes = {},
  performance = {};
for (const song of liveScores()) {
  for (const policy of ["gaps", "hold"]) {
    const name = song.name.toLowerCase() + (policy === "hold" ? "-hold" : "");
    const json = JSON.stringify(transcribe(song.sections, policy), null, 2) + "\n";
    const score = readScore(json);
    sizes[name] = { ...size(score.expression), impulses: score.triggers.length };
    performance[name] = compare(song, score);
    writeFileSync(new URL(name + ".json", directory), json);
  }
}
console.log("Expressions in generated/scores/ · rests count all repeated visits");
console.table(sizes);
console.log("Performed attacks · gate differences in ticks");
console.table(performance);
