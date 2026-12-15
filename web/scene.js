"use strict";
const Scene = (() => {
  const W = 1024,
    H = 550;
  function mock(i) {
    let seed = 579 + i;
    const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const img = document.createElement("canvas");
    img.width = W;
    img.height = H;
    const g = img.getContext("2d");
    const cx = i ? 505 : 512,
      cy = i ? 823 : 935,
      ppm = i ? 6.6 : 8,
      r = (ppm * (i ? 211 : 203)) / 2,
      span = i ? 1.21 : 1.05;
    const at = (a, depth = 0) => [cx + (r - depth) * Math.sin(a), cy - (r - depth) * Math.cos(a)];
    const trace = {
      points: Array.from({ length: 8 }, (_, j) =>
        at((j / 7 - 0.5) * span, -(i ? 1.2 : 1.45) * Math.sin(j * 3.8 + 1)),
      ),
      mm: 50,
      ruler: [
        [80, 492],
        [80 + ppm * 50, 492],
      ],
    };
    const path = new Path2D();
    const angle = span / 2 + 0.045;
    path.arc(cx, cy, r, -Math.PI / 2 - angle, -Math.PI / 2 + angle);
    function fracture(start, end, range, n) {
      const [x, y] = start,
        [a, b] = end;
      if (n <= 0) {
        path.lineTo(a, b);
        return;
      }
      const middle = [(x + a) * 0.5 + range * (rand() - 0.5), (y + b) * 0.5 + range * (rand() - 0.5)];
      fracture(start, middle, range * 0.53, n - 1);
      fracture(middle, end, range * 0.53, n - 1);
    }
    const back = i
      ? [
          [0.6, 109],
          [0.24, 224],
          [-0.15, 179],
          [-0.24, 206],
          [-0.63, 136],
        ]
      : [
          [0.51, 78],
          [0.54, 116],
          [0.32, 178],
          [0.09, 214],
          [-0.05, 185],
          [-0.37, 250],
          [-0.55, 123],
        ];
    let last = at(angle);
    for (const [a, d] of [...back, [-angle, 0]]) {
      const p = at(a, d);
      fracture(last, p, 42, 6);
      last = p;
    }
    path.closePath();
    g.shadowColor = "#020507";
    g.shadowBlur = 28;
    g.shadowOffsetY = 19;
    g.fillStyle = "#603126";
    g.fill(path);
    g.shadowColor = "transparent";
    g.save();
    g.translate(2, 10);
    g.fillStyle = "#683d30";
    g.fill(path);
    g.restore();
    g.save();
    g.clip(path);
    const grad = g.createLinearGradient(25, 60, 950, 460);
    const palette = i
      ? ["#865536", "#d39b61", "#d2a571", "#ad7745", "#6c452f"]
      : ["#9e4b30", "#cc784d", "#ea9d64", "#c57148", "#844230"];
    palette.forEach((c, n) => grad.addColorStop(n * 0.25, c));
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    function stroke(depth, width, ink) {
      g.strokeStyle = ink;
      g.lineWidth = width;
      g.beginPath();
      g.arc(cx, cy, r - depth, Math.PI, 2 * Math.PI);
      g.stroke();
    }
    for (let d = 0; d < 280; d += 1 + rand() * 2.3) stroke(d, 1, rand() < 0.55 ? "#3e1b1019" : "#ffe9c619");
    for (const [depth, width, c] of [
      [5, 10, "#fdc5909c"],
      [20, 15, "#8035235c"],
      [23, 4, "#652e2180"],
      [27, 4, "#fed99caa"],
      [52, 3, "#4e2e23"],
      [59, 4, "#4e2e23"],
      [72, 10, "#71422f70"],
      [118, 7, "#713623"],
      [127, 2, "#f8ca94"],
      [136, 12, "#733723"],
    ])
      stroke(depth, width, c);
    for (let a = -0.75; a < 0.8; a += 0.048) {
      const A = at(a, 77),
        B = at(a + 0.024, 108),
        C = at(a + 0.048, 77);
      g.fillStyle = i ? "#4e382bb8" : "#733320d9";
      g.beginPath();
      g.moveTo(...A);
      g.lineTo(...B);
      g.lineTo(...C);
      g.closePath();
      g.fill();
      const p = at(a + 0.024, 88);
      g.fillStyle = "#f2c796";
      g.beginPath();
      g.arc(...p, 3.2, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 11000; i++) {
      g.fillStyle = rand() > 0.34 ? "#451f1748" : "#ffe0b55c";
      const s = rand() ** 4 * 2 + 0.4;
      g.fillRect(rand() * W, 100 + 340 * rand(), s, s * (0.3 + rand()));
    }
    g.restore();
    const pixels = g.getImageData(0, 0, W, H),
      data = pixels.data;
    for (let j = 0; j < data.length; j += 4) {
      if (!data[j + 3]) continue;
      const v = 42 * (rand() - 0.5);
      for (let n = 0; n < 3; n++) data[j + n] += v;
    }
    g.putImageData(pixels, 0, 0);
    g.fillStyle = "#718b93";
    g.fillRect(80, 492, 50 * ppm, 1.5);
    for (let t = 0; t <= 50; t++) g.fillRect(80 + t * ppm, 492, 1.5, t % 10 === 0 ? 15 : 7);
    return { trace, img, sample: true };
  }
  function fit(canvas, file, view) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      s = Math.min(w / file.img.width, h / file.img.height) * view.z;
    return { w, h, s, x: (w - s * file.img.width) / 2 + view.x, y: (h - s * file.img.height) / 2 + view.y };
  }
  function draw(canvas, file, view, active, high, partial) {
    const { w, h, s, x, y } = fit(canvas, file, view);
    const D = Math.min(3, Math.max(1.8, window.devicePixelRatio || 1));
    canvas.width = Math.round(w * D);
    canvas.height = Math.round(h * D);
    const g = canvas.getContext("2d");
    g.scale(D, D);
    g.fillStyle = "#0c141a";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#1a2930";
    g.lineWidth = 1;
    for (let i = 0.5; i < w; i += 28) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, h);
      g.stroke();
    }
    for (let j = 0.5; j < h; j += 28) {
      g.beginPath();
      g.moveTo(0, j);
      g.lineTo(w, j);
      g.stroke();
    }
    const pt = (p) => [x + p[0] * s, y + p[1] * s];
    const arc = (X, Y, R) => {
      g.beginPath();
      g.arc(X, Y, R, 0, Math.PI * 2);
    };
    const line = (a, b) => {
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(...b);
      g.stroke();
    };
    const label = (text, X, Y, color, px = 12) => {
      g.font = px + "px Consolas,monospace";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineWidth = 3;
      g.strokeStyle = "#10171d";
      g.strokeText(text, X, Y);
      g.fillStyle = color;
      g.fillText(text, X, Y);
    };
    g.drawImage(file.img, x, y, file.img.width * s, file.img.height * s);
    if (active) {
      const [X, Y] = pt(active.center),
        rad = active.radius * s;
      g.strokeStyle = "#89f2d43d";
      g.lineWidth = Math.max(4, 2 * active.error * s);
      arc(X, Y, rad);
      g.stroke();
      g.strokeStyle = "#a7fbe6";
      g.lineWidth = 1.6;
      arc(X, Y, rad);
      g.stroke();
      if (X >= 0 && X <= w && Y >= 0 && Y <= h) {
        line([X - 6, Y], [X + 6, Y]);
        line([X, Y - 6], [X, Y + 6]);
      }
    }
    const ruler = (partial ? [partial] : file.trace.ruler).map(pt);
    if (ruler.length === 2) {
      g.strokeStyle = "#eab47d";
      g.lineWidth = 1.5;
      line(ruler[0], ruler[1]);
      const [a, b] = ruler;
      label(file.trace.mm + " mm", (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 16, "#ffd5a4");
    }
    for (const [X, Y] of ruler) {
      g.fillStyle = "#ffbd80";
      g.fillRect(X - 4, Y - 4, 8, 8);
    }
    file.trace.points.forEach((p, j) => {
      const [X, Y] = pt(p),
        marked = j === high,
        ink = marked ? "#ffb977" : "#95efdc";
      if (marked) {
        g.strokeStyle = ink;
        g.lineWidth = 2;
        arc(X, Y, 13);
        g.stroke();
      }
      arc(X, Y, w < 480 ? 4 : 5.2);
      g.fillStyle = "#0b161d";
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 2;
      g.stroke();
      label(String(j + 1), X, Y + (Y < 26 ? 19 : -17), ink, 12);
    });
    return { w, h, s, x, y };
  }
  return { mock, fit, draw };
})();
