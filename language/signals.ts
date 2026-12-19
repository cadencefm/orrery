import type { Knobs } from "./instrument.ts";
import type { Token } from "./phrase.ts";
import { amplitude, cycleFor, echoTime, feedback, oscillator, type Patch, roomTime } from "./sound.ts";

type Point = { x: number; y: number };
type Control = "wave" | "envelope" | "delay" | "reverb";
type Satellite = Point & { r: number; kind: Control };
const tau = 2 * Math.PI;
const names = { wave: "Oscillator", envelope: "Envelope", delay: "Delay", reverb: "Reverb" };
const colors = { wave: "#f2cb8d", envelope: "#bfadff", delay: "#85caff", reverb: "#edabc9" };
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export function verticalLayout(w: number, h: number) {
  return h >= 480 && (w < 650 || (w <= 1024 && h >= 1.16 * w));
}
export function satellites(w: number, h: number, knobs: Knobs) {
  if (verticalLayout(w, h)) {
    const r = Math.min(w * 0.095, Math.max(23, (h - 290) * 0.082), 65);
    const left = w * 0.33,
      right = w - left,
      top = h * (h > 920 ? 0.18 : 0.22),
      bottom = h * (h > 920 ? 0.83 : 0.8);
    const items: Satellite[] = [
      { x: left, y: top, r, kind: "wave" },
      { x: right, y: top, r, kind: "envelope" },
    ];
    if (knobs.delay) items.push({ x: left, y: bottom, r, kind: "delay" });
    if (knobs.reverb) items.push({ x: right, y: bottom, r, kind: "reverb" });
    return items;
  }
  if (w < 565 || h < 340) return [];
  const r = Math.min(w * 0.07, h * 0.092, 85),
    y = h * 0.49,
    space = r + 32;
  const left = w * 0.169,
    right = w - left;
  const items: Satellite[] = [
    { x: left, y: knobs.delay ? y - space : y, r, kind: "wave" },
    { x: right, y: knobs.reverb ? y - space : y, r, kind: "envelope" },
  ];
  if (knobs.delay) items.push({ x: left, y: y + space, r, kind: "delay" });
  if (knobs.reverb) items.push({ x: right, y: y + space, r, kind: "reverb" });
  return items;
}
export function controlTip(kind: Control, knobs: Knobs) {
  if (kind === "wave")
    return (
      (knobs.rotation ? "Turn the gold ring to rotate the blend  ·  " : "") + "Click to edit the instrument"
    );
  if (kind === "envelope")
    return "Drag right for a longer decay  ·  Up for a slower attack  ·  Click to edit";
  return names[kind] + "  ·  Drag up to send more  ·  Click to edit";
}
function seconds(text: string, t: Token, value: number) {
  const ms = text.slice(t.end).trimStart().startsWith("ms");
  const n = Math.round(clamp(value, 0.001, 2) * 1000);
  return String(ms ? n : n / 1000);
}
export function changeControl(
  s: Satellite,
  knobs: Knobs,
  patch: Patch,
  text: string,
  from: Point,
  to: Point,
) {
  const edits: [Token, string][] = [];
  const dy = from.y - to.y,
    dx = to.x - from.x;
  switch (s.kind) {
    case "wave": {
      const t = knobs.rotation;
      if (!t) break;
      const angle = (p: Point) => Math.atan2(p.x - s.x, s.y - p.y);
      const n = patch.tone.weights.length;
      const by = Math.round((n * (angle(to) - angle(from))) / tau);
      edits.push([t, String((((Number(t.text) + by) % n) + n) % n)]);
      break;
    }
    case "envelope": {
      const { attack, decay } = patch.envelope;
      // If both times use one binding, the dominant axis edits that token once.
      const shared = knobs.attack.start === knobs.decay.start;
      if (dy && (!shared || Math.abs(dy) > Math.abs(dx)))
        edits.push([knobs.attack, seconds(text, knobs.attack, attack * 2 ** (dy / 22))]);
      if (dx && (!shared || Math.abs(dy) <= Math.abs(dx)))
        edits.push([knobs.decay, seconds(text, knobs.decay, decay * 2 ** (dx / 55))]);
      break;
    }
    default: {
      const t = knobs[s.kind];
      if (t) edits.push([t, String(Math.round(clamp(Number(t.text) + dy / 120, 0, 1) * 100) / 100)]);
    }
  }
  for (const [t, value] of edits.sort(([a], [b]) => b.start - a.start))
    text = text.slice(0, t.start) + value + text.slice(t.end);
  return text;
}

export function paintSignals(
  c: CanvasRenderingContext2D,
  sat: Satellite[],
  hub: Point & { r: number },
  patch: Patch,
  step: number,
  note: number,
  rate: number,
  bpm: number,
  ages: number[],
  hover: Control | undefined,
) {
  const { tone, envelope } = patch;
  const ink = "#e4edf9";
  const age = ages[0] ?? -1;
  for (const { x, y, r, kind } of sat) {
    const color = colors[kind],
      hot = hover === kind;
    c.save();
    const direction = Math.atan2(y - hub.y, x - hub.x);
    c.beginPath();
    c.moveTo(hub.x + Math.cos(direction) * hub.r, hub.y + Math.sin(direction) * hub.r);
    c.lineTo(x, y);
    c.setLineDash([3, 7]);
    c.strokeStyle = color + "58";
    c.lineWidth = 1;
    c.stroke();
    c.setLineDash([]);
    c.translate(x, y);
    function dot(x: number, y: number, r: number, color: string) {
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.fillStyle = color;
      c.fill();
    }
    function line(color: string, width = 1) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    function path(fn: (u: number) => number, color: string, width = 1.6) {
      c.beginPath();
      for (let j = 0; j <= 112; j++) {
        const u = j / 112;
        c.lineTo((u - 0.5) * r * 1.42, fn(u) * r);
      }
      line(color, width);
    }
    c.shadowBlur = hot ? 22 : 10;
    c.shadowColor = color + (hot ? "77" : "24");
    dot(0, 0, r, "#0d182a");
    c.shadowBlur = 0;
    line(hot ? color : color + "9b", hot ? 1.8 : 1);
    let detail = "";
    if (kind === "wave") {
      const weights = tone.weights;
      const increment = (440 * 2 ** ((note - 69) / 12) * tone.ratio) / rate;
      const cycle = cycleFor(tone, increment);
      const pos = (u: number, w: number) => {
        const a = u * tau,
          rad = r * (0.75 + w * 0.19);
        return [Math.sin(a) * rad, -Math.cos(a) * rad] as const;
      };
      if (weights.length) {
        c.beginPath();
        for (let j = 0; j <= weights.length; j++)
          c.lineTo(...pos(j / weights.length, weights[j % weights.length] ?? 0));
        line(color + "80", 1);
        for (const [i, v] of weights.entries())
          dot(...pos(i / weights.length, v), step === i ? 4 : 2, step === i ? ink : color);
      }
      path(() => 0, color + "38", 1);
      path((u) => -oscillator(tone, cycle, step, u) * 0.264, color);
      detail = weights.length ? Math.round(100 * (weights[step] ?? 0)) + "% wave" : tone.wave;
    } else if (kind === "envelope") {
      const length = envelope.attack + envelope.decay;
      const curve = (u: number) => 0.32 - 0.76 * amplitude(envelope, length * u);
      path(() => 0.32, color + "54", 1);
      path(curve, color);
      if (age >= 0 && age < length) {
        const u = age / length;
        dot((u - 0.5) * r * 1.42, curve(u) * r, 3.2, ink);
      }
      detail = Math.round(1000 * envelope.attack) + " ms · " + Math.round(1000 * envelope.decay) + " ms";
    } else {
      const send = kind === "delay" ? patch.delay : patch.room;
      c.beginPath();
      c.arc(0, 0, r * 0.91, -Math.PI / 2, -Math.PI / 2 + tau * send);
      line(color, 2);
      if (kind === "delay") {
        for (let j = 0; j < 5; j++) {
          const active =
            send > 0 && ages.some((t) => t >= (j + 1) * echoTime(bpm) && t < (j + 1) * echoTime(bpm) + 0.09);
          const size = r * 0.96 * Math.sqrt(send * feedback ** j);
          const x = (j - 2) * r * 0.305;
          c.beginPath();
          c.moveTo(x, -size);
          c.lineTo(x, size);
          line(active ? ink : color, active ? 4 : 2.4);
        }
        detail = "3/16 · " + Math.round(100 * send) + "%";
      } else {
        // Show the return's decay envelope, with the active strike moving along it.
        const peak = (u: number) => 0.65 * Math.sqrt(send) * Math.pow(0.001, u);
        for (let i = 0; i < 38; i++) {
          const x = (i / 37 - 0.5) * 1.35 * r,
            h = r * peak(i / 37);
          c.beginPath();
          c.moveTo(x, -h);
          c.lineTo(x, h);
          line(color + "9a", 1.25);
        }
        if (send > 0 && age >= 0 && age < roomTime)
          dot((age / roomTime - 0.5) * 1.35 * r, -r * peak(age / roomTime), 2, ink);
        detail = roomTime + " s · " + Math.round(100 * send) + "%";
      }
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = r < 40 ? "600 11px system-ui" : "600 13px system-ui";
    c.fillStyle = hot ? ink : color;
    c.fillText(names[kind], 0, r + 17);
    c.font = r < 40 ? "9px Menlo,monospace" : "11px Menlo,monospace";
    c.fillStyle = "#adbed5";
    c.fillText(detail, 0, r + (r < 40 ? 29 : 34));
    c.restore();
  }
}
