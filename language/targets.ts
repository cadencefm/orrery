type Point = { x: number; y: number };
type Body = Point & { r: number };
type Planet = Point & { r: number; w: number; h: number; bend: number };
export type Target = Point & { angle: number; radius: number };
const tau = 2 * Math.PI;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

// The target stays still as its visible disc grows. Keep the same compass
// directions on a phone, in a wide window and around an unrolled part.
export function moonLayout(w: number, h: number, count: number, planet?: Planet, neighbors: Body[] = []) {
  const x = planet?.x ?? w / 2,
    y = planet?.y ?? h / 2;
  const compact = w < 720 || h < 520;
  const margin = compact ? 24 : 34;
  const roomX = Math.min(x, w - x) - margin;
  const roomY = Math.min(y - 85, h - y - 44) - margin;
  const distance = planet ? planet.r + (compact ? 44 : 59) : Math.min(w, h) * 0.33;
  const rx = Math.max(65, Math.min(roomX, planet?.bend ? planet.w / 2 + 45 : distance));
  const ry = Math.max(65, Math.min(roomY, planet?.bend ? planet.h / 2 + 42 : distance));
  // When a grid fills the width, put the two semicircles above and
  // below its long edges.
  const rows = planet?.bend && (planet.w + 96 > w || compact);
  const targets = Array.from({ length: count }, (_, i) => {
    const a = (tau * i) / count;
    if (rows) {
      const top = i < Math.ceil(count / 2);
      const n = top ? Math.ceil(count / 2) : Math.floor(count / 2);
      const col = top ? i : count - 1 - i;
      const dx = ((col + 0.5) * w) / n - x;
      const dy = top ? -ry : ry;
      return {
        x: x + dx,
        y: y + dy,
        angle: Math.atan2(dx, -dy),
        radius: Math.hypot(dx, dy),
        side: top ? -1 : 1,
      };
    }
    const radiusAt = (a: number) => {
      const u = Math.abs(Math.sin(a)) / rx,
        v = Math.abs(Math.cos(a)) / ry;
      return 1 / (planet?.bend ? Math.max(u, v) : Math.hypot(u, v));
    };
    function position(angle: number) {
      const radius = radiusAt(angle);
      return { x: x + Math.sin(angle) * radius, y: y - Math.cos(angle) * radius, angle, radius };
    }
    // Favor the compass bearing. If the rim is tight, sidestep the
    // numbered ticks and put the caption on the unobstructed side.
    function clearance(p: Point, halfWidth: number) {
      let room = Math.min(p.x - halfWidth, w - p.x - halfWidth, p.y - 83, h - p.y - 46);
      for (const other of neighbors) {
        const dx = Math.max(0, Math.abs(p.x - other.x) - halfWidth);
        room = Math.min(room, Math.hypot(dx, p.y - other.y) - other.r);
        if (dx < 45) room = Math.min(room, Math.abs(p.y - other.y - other.r - 24) - 14);
      }
      return room;
    }
    const base = position(a);
    const side = base.y < y - 10 ? -1 : 1;
    let best = { ...base, side },
      score = Infinity;
    for (const delta of [0, 1, -1, 2, -2]) {
      const point = position(a + delta * Math.min((tau / count) * 0.11, 0.098));
      const cramped = planet && !planet.bend && point.radius < planet.r + 34;
      for (const sign of [side, -side]) {
        const label = { x: clamp(point.x, 26, w - 26), y: point.y + sign * 28 };
        const gap =
          planet && !planet.bend
            ? Math.hypot(Math.max(0, Math.abs(label.x - x) - 30), label.y - y) - planet.r
            : Infinity;
        const cost =
          Math.abs(delta) * 3 +
          (sign === side ? 0 : 3) +
          Math.max(0, 22 - clearance(point, 0)) * 2 +
          Math.max(0, 7 - clearance(label, 24)) +
          Math.max(0, 24 - gap) * 1.6 +
          (cramped && !delta ? 12 : 0);
        if (cost < score) {
          score = cost;
          best = { ...point, side: sign };
        }
      }
    }
    return best;
  });
  return { x, y, targets, rows };
}

// Pick by bearing so a thumb can release well before reaching the rim.
// Near the center nothing is armed. Empty directions between actions stay empty.
export function approach(center: Point, targets: Target[], p: Point) {
  const x = p.x - center.x,
    y = p.y - center.y;
  const distance = Math.hypot(x, y),
    angle = Math.atan2(x, -y);
  let index = -1,
    strength = 0,
    nearest = Infinity;
  const aperture = Math.min(Math.PI / 3, (1.45 * Math.PI) / targets.length);
  for (const [i, t] of targets.entries()) {
    const diff = Math.abs(Math.atan2(Math.sin(t.angle - angle), Math.cos(t.angle - angle)));
    if (diff > aperture) continue;
    const reach = distance / t.radius;
    const growth = clamp((reach - 0.21) / 0.52, 0, 1) * (1 - 0.32 * (diff / aperture) ** 2);
    if (diff < nearest && growth > 0) {
      nearest = diff;
      index = i;
      strength = growth;
    }
  }
  return { index, strength, armed: strength >= 0.4 };
}
