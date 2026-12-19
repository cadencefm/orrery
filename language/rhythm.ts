import type { Hit } from "./phrase.ts";

// A stacked rhythm step has one visible stem. Its height is the strongest
// attack, and moving it preserves the level balance and the tuning inside it.
export function strength(hit: Hit) {
  if (!hit.velocities) return hit.velocity;
  return Math.max(...hit.velocities.map((v) => v ?? hit.velocity));
}

export function setStrength(hit: Hit, value: number): Hit {
  const velocity = Math.min(1, Math.max(1 / 127, value));
  if (!hit.velocities) return { ...hit, velocity };
  const peak = strength(hit);
  if (peak === velocity) return hit;
  const scale = (v: number) => Math.min(1, Math.max(Number.MIN_VALUE, (v / peak) * velocity));
  return {
    ...hit,
    velocity: scale(hit.velocity),
    velocities: hit.velocities.map((v) => (v === null ? null : scale(v))),
  };
}

export const velocityRadius = (velocity: number) => velocity * 1.65 - 0.79;
export const radiusVelocity = (radius: number) => Math.max(1 / 127, Math.min(1, (radius + 0.79) / 1.65));

export const velocityUnits = (hit: Hit) => Math.max(1, Math.round(127 * strength(hit)));
export function moveStrength(hit: Hit, delta: number) {
  const old = velocityUnits(hit);
  const value = Math.max(1, Math.min(127, old + delta));
  if (value === old) return hit;
  return setStrength(hit, Number((value / 127).toFixed(4)));
}

const sweep = 1.5 * Math.PI;
export function dialValue(dx: number, dy: number) {
  return Math.round(64 + 126 * Math.min(0.5, Math.max(-0.5, Math.atan2(dx, -dy) / sweep)));
}

export function velocityDial(value: number) {
  const point = (f: number, r: number) => {
    const angle = (f - 0.5) * sweep;
    return [100 + r * Math.sin(angle), 100 - r * Math.cos(angle)];
  };
  const t = (value - 1) / 126;
  const marks = ["pp", "p", "mp", "mf", "f", "ff"];
  const active = Math.round(t * (marks.length - 1));
  const gold = "#f7d69f",
    mint = "#9ee1d3";
  let svg = '<circle cx="100" cy="100" r="71" fill="#101b2bb0" stroke="#48596f"/>';
  for (let i = 0; i <= 60; i++) {
    const f = i / 60,
      major = i % 12 === 0;
    const [x, y] = point(f, major ? 49 : 56);
    const [a, b] = point(f, 67);
    svg += `<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${f <= t ? mint : "#45556b"}" stroke-width="${major ? 3 : 1.6}" stroke-linecap="round"/>`;
    if (major) {
      const [u, v] = point(f, 86);
      svg += `<text x="${u}" y="${v}" fill="${i / 12 === active ? gold : "#a2b7cd"}">${marks[i / 12]}</text>`;
    }
  }
  const [x, y] = point(t, 70);
  return `<svg aria-hidden="true" viewBox="0 0 200 200">${svg}
    <circle cx="${x}" cy="${y}" r="11" fill="#f7d69f36"/>
    <circle cx="${x}" cy="${y}" r="5" fill="${gold}"/>
    <text x="100" y="99" fill="${gold}" font-size="32" font-weight="600">${value}</text>
    <text x="100" y="134" font-family="Georgia,serif" font-style="italic" font-size="21" fill="${mint}">${marks[active]}</text></svg>`;
}
