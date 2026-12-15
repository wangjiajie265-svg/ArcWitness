"use strict";
const $ = (id) => document.getElementById(id);
const canvas = $("desk"),
  name = (i) => (i ? "B" : "A");
let files,
  index = 0,
  mode = "point",
  report = null,
  selection = 0,
  activeIds = [],
  view,
  high = -1,
  partial = null,
  drag = null,
  frame;
const fresh = () => ({ x: 0, y: 0, z: 1 });
const ranges = (blocks) => blocks.map(([a, b]) => (a === b ? a : a + "–" + b)).join("、");
const current = () => files[index];
function message(t) {
  $("tip").textContent = t;
}
function remember() {
  const f = current();
  f.history.push(structuredClone(f.trace));
  if (f.history.length > 32) f.history.shift();
}
function draw() {
  const row = report?.accepted[selection],
    id = activeIds.indexOf(index);
  let active = null;
  if (row && id >= 0 && !drag) {
    const ppm = report.data[id].ppm;
    active = {
      center: row.centers[id].map((x) => x * ppm),
      radius: (row.d * ppm) / 2,
      error: report.tolerance * ppm,
    };
  }
  frame = Scene.draw(canvas, current(), view, active, high, partial);
  $("home").textContent = view.z === 1 ? "适应" : Math.round(view.z * 100) + "%";
}
function show() {
  const row = report?.accepted[selection];
  $("diameter").textContent = row ? "Ø " + row.d + " mm" : "—";
  $("seek").value = selection;
  const q = activeIds.indexOf(index);
  if (!row) $("residual").textContent = "有可行结果后可切换圆周。";
  else {
    const [cx, cy] = row.centers[q];
    const diff = report.data[q].points.map(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - row.d / 2));
    $("residual").textContent =
      `当前 ${name(index)} 片的最大径向偏差为 ${Math.max(...diff).toFixed(3)} mm。绿色圆周给出此口径的一种可行位置。`;
  }
  draw();
}
function paintBands() {
  $("bands").replaceChildren();
  $("ticks").replaceChildren();
  if (!report) return;
  const bands = activeIds.map((n, i) => [name(n), report.individual[i]]);
  if (bands.length === 2) bands.push(["交集", report.ranges]);
  const ends = report.individual.flat(2);
  if (!ends.length) return;
  const start = Math.max(Rim.LOW, Math.min(...ends) - 5),
    stop = Math.min(Rim.HIGH, Math.max(...ends) + 5);
  const position = (d) => (100 * (d - start)) / (stop - start + 1);
  $("bands").innerHTML = bands
    .map(
      ([label, blocks]) =>
        `<div class="barline" title="${ranges(blocks) || "无"}"><b>${label}</b><div class="track">${blocks.map(([a, b]) => `<i style="left:${position(a)}%;width:${position(b + 1) - position(a)}%"></i>`).join("")}</div></div>`,
    )
    .join("");
  $("ticks").innerHTML =
    `<span>${start}</span><span>${Math.round((start + stop) / 2)}</span><span>${stop} mm</span>`;
}
function refresh(keep = true) {
  const old = keep ? report?.accepted[selection]?.d : null,
    f = current(),
    dual = $("pair").checked;
  activeIds = dual ? [0, 1] : [index];
  $("mm").value = String(f.trace.mm || "");
  $("count").textContent = f.trace.points.length + " 个测点";
  $("undo").disabled = !f.history.length;
  $("clear").disabled = !f.trace.points.length;
  $("noisy").hidden = !files.every((t) => t.sample);
  $("viewTag").textContent = name(index) + (f.sample ? "　模拟陶片" : "　本机照片");
  $("notice").textContent = files.every((t) => t.sample)
    ? "两块模拟陶片的原始口径分别为 203 和 211 mm。即使口径范围相交，也无法据此认定来自同一件器物。"
    : "口径相容只说明几何上有可能，无法证明器物同源。";
  for (const btn of document.querySelectorAll("[data-id]"))
    btn.setAttribute("aria-pressed", index === +btn.dataset.id);
  for (const btn of document.querySelectorAll("[data-tool]"))
    btn.setAttribute("aria-pressed", mode === btn.dataset.tool);
  if (dual && files[0].sample !== files[1].sample)
    $("notice").textContent = "正在将本机照片与模拟陶片比对。请为另一片也换入实际照片。";
  $("type").textContent = dual ? "COMMON DIAMETERS" : "SINGLE RIM　/　" + name(index);
  let error = "";
  try {
    for (const i of activeIds) {
      try {
        Rim.normalize(files[i].trace);
      } catch (e) {
        throw Error(name(i) + " 片 · " + e.message);
      }
    }
    report = Rim.scan(
      activeIds.map((i) => structuredClone(files[i].trace)),
      +$("epsilon").value,
    );
  } catch (e) {
    report = null;
    error = e.message;
  }
  const list = report?.accepted || [],
    n = list.length;
  selection = list.findIndex((p) => p.d === old);
  if (selection < 0) selection = Math.floor(n / 2);
  $("export").disabled = !report;
  $("seek").disabled = n < 2;
  $("seek").max = Math.max(n - 1, 0);
  const text = report ? ranges(report.ranges) : "";
  $("answer").className = n ? (text.length > 11 ? "many" : "") : "none";
  $("answer").innerHTML = n ? text + " <span>mm</span>" : report ? "未找到可行口径" : "待完成测量";
  $("explain").textContent =
    error ||
    (n
      ? `${n} 个整数口径满足${dual ? "两片" : "本片"}全部取点。` +
        (list[0].d === 20 || list.at(-1).d === 600 ? "范围触及搜索边界。" : "口径步长为 1 mm。")
      : "20–600 mm 的整数候选均未通过。请检查比例和边缘取点。");
  paintBands();
  const review = report?.review || [];
  $("why").textContent = !report
    ? "每片至少保留 3 个点。"
    : review.length
      ? "暂时略去这一个点时，额外可行的口径数。点击定位，原始点保留。"
      : "单独略去任一点无法增加可行口径。";
  $("review").innerHTML = review
    .map(
      (v, j) =>
        `<button class="review" data-check="${j}" title="${ranges(v.ranges)} mm"><b>${name(activeIds[v.trace])} · 点 ${v.point + 1}</b><span>增加 ${v.count} 个口径　↗</span></button>`,
    )
    .join("");
  message(
    mode === "ruler"
      ? partial
        ? "请点选标尺终点。"
        : "请点选标尺起点和终点，再输入真实长度。"
      : mode === "point"
        ? "点击同一条口沿取点，拖动圆点微调。滚轮缩放，按住 Shift 拖动画面。"
        : mode === "pan"
          ? "拖动查看细节，点击缩放比例还原画面。"
          : "点击要移除的测点。",
  );
  show();
}
function reset() {
  if (files) for (const f of files) f.img.close?.();
  files = [Scene.mock(0), Scene.mock(1)];
  files.forEach((f) => (f.history = []));
  index = 0;
  mode = "point";
  partial = drag = null;
  view = fresh();
  high = -1;
  $("pair").checked = true;
  $("epsilon").value = "0.45";
  refresh(false);
}
function choose(i) {
  index = i;
  view = fresh();
  high = -1;
  partial = drag = null;
  mode = "point";
  refresh();
}
$("ta").onclick = () => choose(0);
$("tb").onclick = () => choose(1);
$("pair").onchange = () => refresh(false);
$("epsilon").onchange = () => refresh();
$("mm").onchange = () => {
  remember();
  current().trace.mm = +$("mm").value;
  refresh(false);
};
$("demo").onclick = reset;
$("seek").oninput = (e) => {
  selection = +e.target.value;
  show();
};
$("review").onclick = (e) => {
  const btn = e.target.closest("[data-check]");
  if (!btn) return;
  const q = report.review[+btn.dataset.check];
  choose(activeIds[q.trace]);
  high = q.point;
  draw();
  message(`已定位 ${name(index)} 片第 ${high + 1} 点。暂时略去它会增加 ${ranges(q.ranges)} mm。`);
};
$("noisy").onclick = () => {
  if (!files.every((t) => t.sample)) return;
  $("pair").checked = true;
  choose(1);
  remember();
  current().trace.points = Scene.mock(1).trace.points;
  current().trace.points[4][1] += 12;
  refresh(false);
};
$("clear").onclick = () => {
  remember();
  current().trace.points = [];
  high = -1;
  partial = null;
  refresh(false);
};
$("undo").onclick = () => {
  if (current().history.length) {
    current().trace = current().history.pop();
    high = -1;
    partial = null;
    refresh();
  }
};
for (const btn of document.querySelectorAll("[data-tool]"))
  btn.onclick = () => {
    partial = null;
    mode = btn.dataset.tool;
    refresh();
  };
function coords(e) {
  const a = canvas.getBoundingClientRect(),
    X = e.clientX - a.left,
    Y = e.clientY - a.top;
  return { X, Y, p: [(X - frame.x) / frame.s, (Y - frame.y) / frame.s] };
}
function inside([x, y]) {
  return x >= 0 && x <= current().img.width && y >= 0 && y <= current().img.height;
}
canvas.onpointerdown = (e) => {
  if (drag) return;
  const { X, Y, p } = coords(e);
  if (mode === "pan" || e.shiftKey || e.button === 1) {
    drag = { pan: true, X, Y, base: { ...view }, id: e.pointerId };
  } else {
    if (!inside(p)) return;
    if (mode === "ruler") {
      if (!partial) partial = p;
      else if (Math.hypot(p[0] - partial[0], p[1] - partial[1]) < 5) {
        message("两端太近，请重选终点。");
        return;
      } else {
        remember();
        current().trace.ruler = [partial, p];
        partial = null;
        mode = "point";
      }
      refresh(false);
      return;
    }
    const points = current().trace.points;
    const sorted = points
      .map(([x, y], i) => ({ i, d: Math.hypot(x - p[0], y - p[1]) * frame.s }))
      .sort((a, b) => a.d - b.d);
    const hit = sorted[0]?.d <= 12 ? sorted[0].i : -1;
    if (mode === "delete") {
      if (hit >= 0) {
        remember();
        points.splice(hit, 1);
        high = -1;
        refresh();
      }
      return;
    }
    if (hit < 0 && points.length >= 16) {
      message("最多放 16 个点。");
      return;
    }
    high = hit < 0 ? points.length : hit;
    if (hit < 0) {
      remember();
      points.push(p);
    }
    drag = { index: high, changed: hit < 0, id: e.pointerId };
  }
  canvas.setPointerCapture(e.pointerId);
  draw();
};
canvas.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const { X, Y, p } = coords(e);
  if (drag.pan) {
    view.x = drag.base.x + X - drag.X;
    view.y = drag.base.y + Y - drag.Y;
  } else if (inside(p)) {
    if (!drag.changed) remember();
    drag.changed = true;
    current().trace.points[drag.index] = p;
  }
  draw();
};
canvas.onpointerup =
  canvas.onpointercancel =
  canvas.onlostpointercapture =
    (e) => {
      if (drag?.id === e.pointerId) {
        drag = null;
        refresh();
      }
    };
function zoom(mult, X = frame.w / 2, Y = frame.h / 2) {
  const z = Math.min(16, Math.max(1, view.z * mult)),
    f = z / view.z;
  view =
    z === 1
      ? fresh()
      : { x: view.x * f + (X - frame.w / 2) * (1 - f), y: view.y * f + (Y - frame.h / 2) * (1 - f), z };
  draw();
}
$("home").onclick = () => {
  view = fresh();
  draw();
};
$("plus").onclick = () => zoom(1.45);
$("minus").onclick = () => zoom(1 / 1.45);
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const { X, Y } = coords(e);
    zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, X, Y);
  },
  { passive: false },
);
$("load").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const item = e.target.files[0],
    i = index,
    original = current();
  if (!item) return;
  try {
    if (item.size > 25 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(item.type))
      throw Error();
    const img = await createImageBitmap(item);
    if (
      img.width > 16000 ||
      img.height > 16000 ||
      img.width * img.height > 45000000 ||
      files[i] !== original
    ) {
      img.close();
      throw Error();
    }
    original.img.close?.();
    files[i] = { img, trace: { mm: 50, ruler: [], points: [] }, history: [], sample: false };
    $("pair").checked = files.every((t) => !t.sample);
    choose(i);
    mode = "ruler";
    refresh(false);
  } catch {
    message("请使用不超过 25 MiB、4500 万像素的 PNG、JPEG 或 WebP。");
  } finally {
    e.target.value = "";
  }
};
function save(blob, file) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
$("export").onclick = () =>
  save(
    new Blob(
      [
        JSON.stringify(
          { ...report, ids: activeIds.map(name), shown: report.accepted[selection]?.d ?? null },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
    "ArcWitness.json",
  );
$("image").onclick = () => canvas.toBlob((blob) => save(blob, "ArcWitness-" + name(index) + ".png"));
$("about").onclick = () => $("guide").showModal();
$("close").onclick = () => $("guide").close();
reset();
new ResizeObserver(draw).observe(canvas);
