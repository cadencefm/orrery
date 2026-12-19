// Bridge to the browser examples. The algebra never imports the editor.
import { readFileSync } from "node:fs";
import { readProject } from "../language/document.ts";
import { confluence } from "../web/confluence.js";
import { compile, tidelines } from "../web/garden.js";

export function liveScores() {
  const crossings = readProject(
    JSON.parse(readFileSync(new URL("../web/Crossings.json", import.meta.url), "utf8")),
  );
  return [crossings, confluence(crossings), tidelines()].map((d, i) => {
    const m = compile(d);
    return {
      name: i === 0 ? "Crossings" : d.name,
      sections: m.sections.map((s) => ({
        name: s.name,
        bars: s.bars,
        parts: s.parts.map((id) => {
          const { n, slots } = m.table.get(id);
          return { name: n.name, slots, phase: n.phase - (n.entry ?? 0), accents: n.accents };
        }),
      })),
      model: m,
      links: d.nodes.filter((n) => n.input).length,
    };
  });
}
