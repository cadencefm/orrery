import assert from "node:assert/strict";
import test from "node:test";
import { noteProjection } from "../web/bend.js";

test("a note at noon stays still through the bend and its neighbors straddle the seam", () => {
  for (const curve of [0, 0.001, 0.35, 0.78, 1]) {
    const { point, edge } = noteProjection(600, 400, 350, 260, 85, 0, curve);
    for (const h of [170, 400, 585]) {
      assert.deepEqual(point(0, h), { x: 600, y: h });
      const a = point(-1, h),
        b = point(1, h);
      assert.ok(a.x < 600 && b.x > 600);
      assert.ok(Math.abs((a.x + b.x) / 2 - 600) < 1e-7);
      assert.equal(a.y, b.y);
      if (curve) assert.ok(a.y > h);
      else assert.deepEqual(a, { x: 515, y: h });
      const last = point(edge(h), h);
      assert.ok(last.x <= 950.001 && last.y <= 664.001);
    }
    // Simultaneous chord members and the transport share a spoke.
    const [a, b, c] = [170, 400, 585].map((h) => point(1.5, h));
    assert.ok(Math.abs((a.x - b.x) * (b.y - c.y) - (b.x - c.x) * (a.y - b.y)) < 1e-6);
  }
});
