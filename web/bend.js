export const TAU = Math.PI * 2;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function frame(x, y, r, w, h) {
  return { x, y, r, w, h };
}

// Unbend a strip without moving a musical address on it. The arc's neutral
// line grows toward the requested width as curvature tends to zero.
export function projection(box, amount) {
  const { x, y, r, w, h } = box;
  const k = (1 - amount) ** 2,
    sweep = TAU * k;
  let half = mix(0.329 * r, h / 2, amount),
    radius = k > 1e-6 ? 0.671 * r + (amount ** 2 * w) / sweep : 0;
  const start = Math.PI * (k ** 4 - k);
  const dir = (t) => start + t * sweep;
  const linear = k <= 1e-6;
  let cx = x,
    cy = y;
  function point(t, z = 0) {
    if (linear) return { x: x + (t - 0.5) * w, y: y - z * half };
    const theta = dir(t),
      d = radius + z * half;
    return { x: cx + Math.sin(theta) * d, y: cy - Math.cos(theta) * d };
  }
  if (!linear) {
    const angles = [0, 1];
    for (let a = -TAU; a <= TAU; a += TAU / 4) {
      if (a > start && a < start + sweep) angles.push((a - start) / sweep);
    }
    const bounds = angles.flatMap((t) => [point(t, 1), point(t, -1)]);
    const mid = (v) => (Math.min(...v) + Math.max(...v)) / 2;
    const height = Math.max(...bounds.map((p) => p.y)) - Math.min(...bounds.map((p) => p.y));
    const width = Math.max(...bounds.map((p) => p.x)) - Math.min(...bounds.map((p) => p.x));
    const zoom = Math.min(1, Math.max(2 * r, h) / height, Math.max(2 * r, w) / width);
    cx += zoom * (x - mid(bounds.map((p) => p.x)));
    cy += zoom * (y - mid(bounds.map((p) => p.y)));
    radius *= zoom;
    half *= zoom;
  }
  function invert(p) {
    if (linear) return { t: (p.x - x) / w + 0.5, z: (y - p.y) / half };
    const dx = p.x - cx,
      dy = cy - p.y;
    let theta = Math.atan2(dx, dy);
    theta += TAU * Math.round((dir(0.5) - theta) / TAU);
    return { t: (theta - start) / sweep, z: (Math.hypot(dx, dy) - radius) / half };
  }
  return { box, amount, point, dir, invert, half };
}
