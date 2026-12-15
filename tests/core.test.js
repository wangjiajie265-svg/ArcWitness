"use strict";
const R = require("../web/core.js");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const trace = (points) => ({
  points,
  ruler: [
    [0, 0],
    [100, 0],
  ],
  mm: 100,
});
test("known, too small, tangent, disconnected intervals", () => {
  const q = [
    [50, 0],
    [0, 50],
    [-50, 0],
    [0, -50],
  ];
  const fit = R.scan([trace(q)], 0.5);
  assert.deepEqual(fit.ranges, [[99, 101]]);
  assert.equal(R.probe(q, 98, 0.5).center, null);
  assert.deepEqual(R.pack([3, 4, 8, 13, 14]), [
    [3, 4],
    [8, 8],
    [13, 14],
  ]);
  const rotated = trace(q.map(([x, y]) => [y * 2 + 15, -x * 2 + 200]));
  rotated.mm = 50;
  assert.deepEqual(R.scan([trace(q), rotated], 0.5).ranges, fit.ranges);
  assert.equal(R.scan([trace(q), trace(q.map(([x, y]) => [2 * x, 2 * y]))], 0.5).accepted.length, 0);
});
test("bad rulers, short or duplicated arrays and bad tolerances", () => {
  const good = trace([
    [0, 0],
    [50, 0],
    [25, 20],
  ]);
  for (const data of [
    trace([]),
    trace([
      [0, 1],
      [0, 1],
      [12, 4],
    ]),
    { ...good, mm: 0 },
    { ...good, ruler: [] },
  ]) {
    assert.throws(() => R.normalize(data));
  }
  for (const tol of [0, 0.01, 5.01, NaN]) assert.throws(() => R.scan([good], tol));
});
test("seeded true diameters always have a checkable center", () => {
  let s = 119;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < 1200; j++) {
    const d = 20 + Math.floor(rand() * 581),
      eps = 0.05 + rand() * 4.9;
    const phase = rand() * 6.28,
      angle = rand() * 4 + 0.1;
    const pts = Array.from({ length: 8 }, (_, k) => {
      const a = phase + (angle * k) / 7,
        r = d / 2 + eps * (2 * rand() - 1);
      return [530 + r * Math.sin(a), 220 + r * Math.cos(a)];
    });
    const { center } = R.probe(pts, d, eps);
    assert.ok(center);
    for (const [x, y] of pts)
      assert.ok(Math.abs(Math.hypot(x - center[0], y - center[1]) - d / 2) <= eps + 2e-7);
  }
});
test("diagnostic matches independent rescans after omitting each point", () => {
  const pts = [
    [80, 0],
    [0, 80],
    [-80, 0],
    [0, -80],
    [60, 60],
  ];
  const r = R.scan([trace(pts)], 0.45);
  assert.deepEqual(r.ranges, []);
  assert.deepEqual(r.review, [{ trace: 0, point: 4, count: 1, ranges: [[160, 160]] }]);
  for (let d = 20; d <= 600; d++) {
    const misses = R.probe(pts, d, 0.45).misses;
    const ref = pts
      .map((p, i) => i)
      .filter(
        (i) =>
          R.probe(
            pts.filter((p, j) => j !== i),
            d,
            0.45,
            false,
          ).center,
      );
    assert.deepEqual(misses, ref);
  }
});
