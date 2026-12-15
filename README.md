# ArcWitness · 陶片口径比对

[下载单文件网页](https://github.com/wangjiajie265-svg/ArcWitness/releases/download/v0.1.0/ArcWitness.html) · [手机预览](docs/mobile.png) · [示例记录](docs/example.json)

两段口沿在多大容差内能匹配同一个直径？给两张俯拍图分别定标，在口沿上取点，查看共同可行的整数口径。每个结果附有一对可以独立复算的圆心。

![陶片、测点、两个口径区间和可行圆叠加](docs/preview.png)

### 先试一个反例

示例两片的名义口径分别是 203 和 211 mm。各取八点，并加入小幅径向偏移。容差设为 ±0.45 mm 时，两者仍有 **205–218 mm** 共 14 个共同直径。短弧能匹配多个圆，所以口径相容本身不能证明两片同源。

点击「试一处偏点」，B 片第 5 点向下移动 12 像素，所有共同候选消失。点击「逐点复量」中的条目来定位值得复核的点。原始数据仍保留。撤回后可复查结果。

![B 片第 5 点偏移后的提示](docs/recheck.png)

### 用自己的照片

1. 用平行于口沿平面的俯拍图，在同一平面内放置标尺。参阅 [CIfA 陶器绘图手册，第 3 节](https://www.archaeologists.net/sites/default/files/2025-09/CIfA-Introduction-Drawing-Archaeological-Pottery_2017.pdf#page=7) 关于口沿姿态和直径图的说明。请先处理明显的透视和镜头变形。
2. 选择「换本机图片」，依次点击标尺两端，输入实际长度。沿同一条外沿取 3–16 个点，尽量覆盖整段弧。滚轮或按钮放大，可拖点微调。每张照片独立定标。
3. 仅测一片时关闭同时比对。换入第二张照片可计算交集。调整径向容差，再拖动滑块查看不同直径的可行位置。
4. 导出 JSON，包括标尺、像素坐标、换算后的毫米坐标、圆心和逐点复量清单。记录中不含照片。PNG 图解包含当前画面，分享前请检查图片内容。

## What the test means

For diameter D and user-specified tolerance e, every measured point P constrains the unknown center C to a closed annulus.

```text
D/2 − e ≤ distance(P, C) ≤ D/2 + e
```

For each integer D from 20 to 600 mm, the browser tests the circle intersections of all inner and outer boundaries and the horizontal extrema of each boundary. If the common region is nonempty, its leftmost point exists by compactness. At a smooth single boundary it is a horizontal extremum. At multiple distinct boundaries it is an intersection. This covers tangencies and disconnected regions. A returned center is one witness and can touch the tolerance bound.

Each fragment gets its own center. Their diameter sets are intersected without forcing the fragments to share a camera pose or scale. When a candidate fails on just one trace, the same boundary enumeration records candidates missing exactly one point on that trace. The review list includes only newly available diameters, keeping at least three points on each fragment. Review indices in JSON are zero-based.

**Limits.** The search grid excludes fractional and out-of-range diameters. Floating-point comparisons allow 0.0000001 mm of slack. The tolerance is a deterministic bound you supply. Results depend on the mark placement, assumed circularity, image geometry and scale. The checker verifies the numerical report conditional on these inputs. The demonstration and benchmarks use simulated arcs. Real artifacts have not been validated.

## Verify

```sh
python build.py
node --test tests/core.test.js
python tools/verify.py docs/example.json
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

The independent Python verifier intersects permitted angular intervals along each annulus boundary. It checks scale conversion, per-fragment ranges, the complete joint set, all accepted centers and the leave-one-out table. It requires only the standard library. Browser tests run offline and include a calibrated synthetic 150 mm circle loaded as a local PNG.

An optional CUDA implementation compares a second angular interval solver with the browser core across seeded synthetic traces. On an RTX 5090 Laptop GPU, 4,096 eight-point traces produced 2,379,776 diameter decisions, 237,278 accepted and zero disagreements. This benchmark covers single-trace feasibility. The offline web app runs on the CPU.

```sh
python -m pip install numpy nvidia-cuda-nvrtc-cu12
python tools/oracle.py --count 4096
```

MIT
