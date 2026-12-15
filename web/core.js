"use strict";
const Rim = (() => {
  const LOW = 20,
    HIGH = 600,
    TINY = 1e-7;
  function normalize(trace) {
    const { points, ruler, mm } = trace;
    if (
      !Array.isArray(ruler) ||
      ruler.length !== 2 ||
      !Array.isArray(points) ||
      points.length < 3 ||
      points.length > 16
    )
      throw Error("先在同一边缘取 3–16 个点，再标出两端标尺。");
    for (const p of [...points, ...ruler]) {
      if (!Array.isArray(p) || p.length !== 2 || p.some((x) => !Number.isFinite(x) || Math.abs(x) > 20000))
        throw Error("点坐标不正确。");
    }
    const [[ax, ay], [bx, by]] = ruler,
      length = Math.hypot(bx - ax, by - ay);
    if (!Number.isFinite(mm) || mm < 1 || mm > 1000 || length < 5)
      throw Error("请核对标尺长度，两个端点至少相距 5 像素。");
    const ppm = length / mm;
    const scaled = points.map(([x, y]) => [x / ppm, y / ppm]);
    for (let i = 0; i < scaled.length; i++)
      for (let j = 0; j < i; j++) {
        if (Math.hypot(scaled[i][0] - scaled[j][0], scaled[i][1] - scaled[j][1]) < 0.05)
          throw Error("有两个点几乎重合，请移开或删除一个。");
      }
    return { points: scaled, ppm };
  }
  function pack(numbers) {
    const blocks = [];
    for (const v of numbers) {
      const last = blocks.at(-1);
      if (last && last[1] + 1 === v) last[1] = v;
      else blocks.push([v, v]);
    }
    return blocks;
  }
  // A feasible center lies in the intersection of closed annuli.
  // Look at a leftmost point of a nonempty intersection. It is either
  // a horizontal extremum of a boundary circle or a boundary crossing.
  function probe(points, diameter, tol, diagnose = true) {
    const r = diameter / 2,
      lo = r - tol,
      hi = r + tol;
    const lower = (lo - TINY) ** 2,
      upper = (hi + TINY) ** 2;
    const n = points.length,
      skip = diagnose && n >= 4;
    const misses = new Set();
    let center = null;
    function candidate(x, y) {
      let missing = -1;
      for (let i = 0; i < n; i++) {
        const a = x - points[i][0],
          b = y - points[i][1],
          d = a * a + b * b;
        if (d < lower || d > upper) {
          if (missing >= 0 || !skip) return false;
          missing = i;
        }
      }
      if (missing >= 0) {
        misses.add(missing);
        return false;
      }
      center = [x, y];
      return true;
    }
    const edges = [lo, hi];
    outer: for (let i = 0; i < n; i++) {
      const [x, y] = points[i];
      for (const a of edges) if (candidate(x - a, y) || candidate(x + a, y)) break outer;
      for (let j = 0; j < i; j++) {
        const dx = points[j][0] - x,
          dy = points[j][1] - y,
          d = Math.hypot(dx, dy);
        if (!d || d > 2 * hi + TINY) continue;
        const ux = dx / d,
          uy = dy / d;
        for (const a of edges)
          for (const b of edges) {
            if (d > a + b + TINY || d < Math.abs(a - b) - TINY) continue;
            const along = (d * d + (a - b) * (a + b)) / (2 * d);
            const off = Math.sqrt(Math.max(0, (a - along) * (a + along)));
            const X = x + along * ux,
              Y = y + along * uy;
            if (candidate(X + off * uy, Y - off * ux) || candidate(X - off * uy, Y + off * ux)) break outer;
          }
      }
    }
    return { center, misses: center ? [] : [...misses].sort((a, b) => a - b) };
  }
  function scan(traces, tolerance) {
    if (!Array.isArray(traces) || !traces.length || traces.length > 2)
      throw Error("请选择一块或两块陶片。");
    if (!Number.isFinite(tolerance) || tolerance < 0.05 || tolerance > 5)
      throw Error("径向容差范围为 0.05–5 mm。");
    const data = traces.map(normalize),
      accepted = [],
      individual = traces.map(() => []);
    const buckets = data.map((q) => q.points.map(() => []));
    for (let d = LOW; d <= HIGH; d++) {
      const tests = data.map((q) => probe(q.points, d, tolerance));
      tests.forEach((q, i) => {
        if (q.center) individual[i].push(d);
      });
      const rejected = tests.map((q, i) => (q.center ? -1 : i)).filter((i) => i >= 0);
      if (!rejected.length) accepted.push({ d, centers: tests.map((q) => q.center) });
      else if (rejected.length === 1) {
        const i = rejected[0];
        for (const j of tests[i].misses) buckets[i][j].push(d);
      }
    }
    const review = [];
    for (let i = 0; i < buckets.length; i++)
      for (let p = 0; p < buckets[i].length; p++) {
        const list = buckets[i][p];
        if (list.length) review.push({ trace: i, point: p, count: list.length, ranges: pack(list) });
      }
    review.sort((a, b) => b.count - a.count || a.trace - b.trace || a.point - b.point);
    return {
      version: 1,
      units: "mm",
      grid: [LOW, HIGH, 1],
      tolerance,
      traces,
      data,
      individual: individual.map(pack),
      ranges: pack(accepted.map((q) => q.d)),
      accepted,
      review,
    };
  }
  return { LOW, HIGH, normalize, pack, probe, scan };
})();
if (typeof module !== "undefined") module.exports = Rim;
