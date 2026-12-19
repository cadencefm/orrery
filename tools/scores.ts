import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { PPQ } from "../music/expression.ts";
import { type Frame, readScore } from "../music/score.ts";

function display(frame: Frame, trace: boolean): unknown {
  switch (frame.kind) {
    case "tuple":
      return frame.items.map((child) => display(child, trace));
    case "record":
      return Object.fromEntries(
        Object.entries(frame.fields).map(([key, child]) => [key, display(child, trace)]),
      );
    case "leaf":
      if (trace) return frame.triggers[0] ?? frame.state[0] ?? null;
      if (frame.triggers.length) return { trigger: true };
      return frame.state[0]?.value ?? null;
  }
}

const directory = fileURLToPath(new URL("../examples/scores/", import.meta.url));
const { positionals: paths, values } = parseArgs({
  allowPositionals: true,
  options: { tick: { type: "string" }, trace: { type: "boolean", default: false } },
});
if (!paths.length) {
  for (const file of readdirSync(directory).sort()) {
    if (file.endsWith(".json")) paths.push(join(directory, file));
  }
}
for (const path of paths) {
  try {
    const score = readScore(readFileSync(path, "utf8"));
    console.log(`\n${relative(process.cwd(), path)}  ·  ${score.extent} ticks  ·  ${PPQ} PPQ`);
    if (values.tick !== undefined) {
      const t = Number(values.tick);
      console.log(`Tick ${t}`, JSON.stringify(display(score.at(t), values.trace), null, 2));
      continue;
    }
    if (score.spans.length + score.triggers.length > 150) {
      console.log(
        `${score.spans.length} spans · ${score.triggers.length} triggers · use --tick to inspect a moment`,
      );
      continue;
    }
    console.log("Held values");
    console.table(
      score.spans.map(({ from, to, value, source, turns }) => ({
        from,
        to,
        value: JSON.stringify(value),
        source,
        turns: turns.join("."),
      })),
    );
    console.log("Triggers");
    console.table(score.triggers.map(({ at, source, turns }) => ({ at, source, turns: turns.join(".") })));
  } catch (error) {
    console.error(path, error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
