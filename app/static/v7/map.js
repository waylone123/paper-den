// Coordinates in metres. Each wing starts at the rotunda and rises to its own level.
const pi = Math.PI,
  tau = pi * 2,
  { cos, sin, hypot, abs, atan2 } = Math;
const wings = [
  ["中央天穹大厅", 0, "Atrium"],
  ["无尽书海", 0, "Stacks"],
  ["水下阅读馆", -10, "Lagoon"],
  ["云端工作室", 14, "Studio"],
  ["空中花园", 7, "Garden"],
  ["环形档案馆", 0, "Archive"],
  ["星河观测室", 16, "Orbit"],
  ["私人阅读舱", 8, "Retreat"],
  ["天空列车站", 3, "Transit"],
  ["镜面长廊", 7, "Mirrors"],
  ["潮汐书庭", 0, "Tide"],
];
const angle = (i) => pi + (((i === 9 ? 3 : i) - 1) * pi) / 4;
// A shared centreline keeps labels, collision samples and flights on the same winding path.
function bend(d) {
  if (d < 64 || d >= 199) return 0;
  const t = d - 64;
  return (
    5.8 * sin(t * 0.091) * Math.min(1, t / 13, (135 - t) / 16) +
    1.35 * sin(t * 0.205) * Math.min(1, t / 21, (135 - t) / 19)
  );
}
function point(i, x, d) {
  if (i === 1) x += bend(d);
  const a = angle(i);
  return [x * cos(a) + d * sin(a), x * sin(a) - d * cos(a)];
}
function local(i, x, z) {
  const a = angle(i);
  const d = x * sin(a) - z * cos(a);
  return [x * cos(a) + z * sin(a) - (i === 1 ? bend(d) : 0), d];
}
const clamp = (x, l, h) => Math.max(l, Math.min(h, x));
function wing(x, z) {
  return 1 + ((Math.round(((atan2(x, -z) - pi) * 4) / pi) + 8) % 8);
}
const gate = [-9, 254.24];
function level(x, z) {
  if (z >= 254 && z < 274.4 && abs(x + 9) < 3)
    return clamp((274.37 - z) * 0.398, 0, 7.34);
  const i = wing(x, z);
  return wings[i][1] * clamp((local(i, x, z)[1] - 29) / 35, 0, 1);
}
const stop = (i) =>
  i === 10
    ? [0, 320]
    : i === 0
      ? [-2.9, 19.4]
      : point(
          i,
          i === 8 ? -6 : 0,
          i === 9 ? 46.5 : i === 1 ? 64.5 : i === 8 ? 69 : 72,
        );
function rowDepth(row) {
  return row <= 7 ? 67 + (row - 1) * 3.1 : 90 + (row - 8) * 4;
}
const nearBlocks = [],
  farBlocks = Array.from({ length: 9 }, () => []);
function obstacle(i, x, d, w, l) {
  (d < 29 ? nearBlocks : farBlocks[i]).push({
    i,
    x,
    d,
    w: w / 2 + 0.31,
    l: l / 2 + 0.31,
  });
}
function walkable(x, z, pad = 0) {
  const r = hypot(x, z),
    i = wing(x, z),
    [u, d] = local(i, x, z);
  if (z > 203) {
    if (z > 366 - pad || abs(x) > Math.min(47, 10 + (z - 203) * 1.32) - pad)
      return false;
    if (hypot(x - 28, z - 278) < 8.6 + pad) return false;
    if (x < -30 + pad && z < 308 + pad) return false;
    if (z < 204.2 + pad && abs(x) > 2.63 - pad) return false;
    if (z > 252.85 - pad && z < 274.36 + pad && abs(x + 9) < 3.42 + pad) {
      if (z < 254.09 + pad || abs(x + 9) > 1.76 - pad) return false;
    }
    if (hypot(x - 12.7, z - 244.15) < 2.95 + pad) return false;
    return true;
  }
  if (r < 7.4 + pad) return false;
  if (
    r > 25.1 - pad &&
    !(i === 1 && abs(u) < 11.47 - pad && d > 82.45 + pad && d < 203.36 - pad) &&
    !(abs(u) < 3.55 - pad && d < 76) &&
    hypot(u, d - 76) > (i === 5 ? 10.7 : 13.3) - pad
  )
    return false;
  for (const b of r < 29 ? nearBlocks : farBlocks[i]) {
    if (b.i !== i && r >= 29) continue;
    const [a, c] = b.i === i ? [u, d] : local(b.i, x, z);
    if (abs(c - b.d) >= b.l + pad) continue;
    const across = i === 1 && b.d >= 64 ? -x - bend(b.d) : a;
    if (abs(across - b.x) < b.w + pad) return false;
  }
  return true;
}
function clear(a, b, pad = 0) {
  const steps = Math.ceil(hypot(a[0] - b[0], a[1] - b[1]) * 12);
  for (let n = 1; n <= steps; n++)
    if (
      !walkable(
        a[0] + ((b[0] - a[0]) * n) / steps,
        a[1] + ((b[1] - a[1]) * n) / steps,
        pad,
      )
    )
      return false;
  return true;
}
// Cache navigation samples after all shelf and furniture footprints are registered.
function navigatorGrid() {
  const size = 369,
    count = size * 921,
    nodes = [],
    valid = new Uint8Array(count);
  const index = ([x, z]) =>
    Math.round((x + 92) * 2) + size * Math.round((z + 92) * 2);
  for (let k = 0; k < count; k++) {
    const p = [(k % size) / 2 - 92, Math.floor(k / size) / 2 - 92];
    if (p[1] > 91 && abs(p[0]) > (p[1] > 203 ? 48 : 20)) continue;
    nodes[k] = p;
    valid[k] = +walkable(...p, 0.09);
  }
  const edges = new Map();
  function adjacent(k, n) {
    const id = Math.min(k, n) * 2 + (abs(k - n) === 1 ? 0 : 1);
    if (!edges.has(id)) edges.set(id, clear(nodes[k], nodes[n], 0.04));
    return edges.get(id);
  }
  function nearest(p) {
    const k = index(p);
    for (let j = 0; j <= 3; j++)
      for (let v = -j; v <= j; v++)
        for (let u = -j; u <= j; u++) {
          const m = k + v * size + u;
          if (valid[m] && clear(p, nodes[m])) return m;
        }
    return -1;
  }
  return (a, b) => {
    if (!walkable(...b)) return [];
    if (clear(a, b, 0.06)) return [a, b];
    const start = nearest(a),
      end = nearest(b);
    if (start < 0 || end < 0) return [];
    const parent = new Int32Array(count),
      q = [start];
    parent[start] = -1;
    for (let j = 0; j < q.length && !parent[end]; j++) {
      const k = q[j];
      for (const n of [k + 1, k - 1, k + size, k - size])
        if (valid[n] && !parent[n] && adjacent(k, n)) {
          q.push(n);
          parent[n] = k;
        }
    }
    if (!parent[end]) return [];
    const chain = [b];
    for (let j = end; j > 0; j = parent[j]) chain.push(nodes[j]);
    const path = [a];
    let k = chain.length - 1;
    while (k >= 0) {
      let j = 0;
      while (j <= k && !clear(path.at(-1), chain[j], 0.06)) j++;
      if (j > k) {
        if (!clear(path.at(-1), chain[k])) return [];
        j = k;
      }
      path.push(chain[j]);
      k = j - 1;
    }
    return path;
  };
}
const dist = (p, q) => hypot(p[0] - q[0], p[1] - q[1]);
const mix = (p, q, t) => [p[0] * (1 - t) + q[0] * t, p[1] * (1 - t) + q[1] * t];
function smoothRoute(path) {
  const points = [path[0]];
  for (let j = 1; j < path.length - 1; j++) {
    const a = path[j - 1],
      b = path[j],
      c = path[j + 1];
    let d = Math.min(5, dist(a, b) * 0.42, dist(b, c) * 0.42);
    while (d > 0.025) {
      const x = mix(b, a, d / dist(a, b)),
        y = mix(b, c, d / dist(b, c));
      const arc = Array.from({ length: 15 }, (_, k) =>
        mix(mix(x, b, k / 14), mix(b, y, k / 14), k / 14),
      );
      if (arc.every((p, k) => !k || clear(arc[k - 1], p, 0.06))) {
        points.push(...arc);
        break;
      }
      d *= 0.5;
    }
    if (d <= 0.025) points.push(b);
  }
  points.push(path.at(-1));
  const lengths = [0];
  for (let j = 1; j < points.length; j++)
    lengths.push(lengths.at(-1) + dist(points[j - 1], points[j]));
  const length = lengths.at(-1);
  function at(d) {
    if (d >= length) return points.at(-1);
    let j = 1;
    while (lengths[j] <= d) j++;
    return mix(
      points[j - 1],
      points[j],
      (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1]),
    );
  }
  return { length, at };
}
// Ground footprints for the shelves, table, seating, mill towers, stairs and train.
for (let i = 1; i <= 8; i++)
  for (const s of [-1, 1])
    if (!((i === 1 && s === 1) || (i === 2 && s === -1)))
      obstacle(i, s * 5.45, 19.23, 0.88, 10.1);
for (const s of [-1, 1]) {
  obstacle(1, s * 3.65, 39.4, 0.9, 21);
  for (let n = 0; n < 7; n++) obstacle(1, s * 7.85, rowDepth(n + 1), 9.8, 0.8);
  for (const i of [2, 7]) obstacle(i, s * 6, 78, 0.88, 5);
}
obstacle(1, -3, 55.9, 1.04, 7.4);
for (const s of [-1, 1])
  for (let n = 0; n < 28; n++) obstacle(1, s * 6.8, rowDepth(n + 8), 8.2, 0.9);
obstacle(3, 0, 77, 4.4, 3.3);
for (const i of [2, 7]) obstacle(i, 0, 77.6, 6.2, 4.9);
for (const x of [-7, 0, 7]) obstacle(4, x, x ? 80 : 84, 0.6, 0.6);
for (let n = 0; n < 14; n++) {
  const a = n * 0.107;
  obstacle(5, 9.4 * sin(a), 76 + 9.4 * cos(a), 2, 2);
}
obstacle(8, 0, 78, 36, 3.72);

function tour(route, pos, i, target) {
  if (target === gate) {
    if (abs(pos[0] + 9) < 1.78 && pos[1] > 254 && pos[1] <= 275)
      return [pos, target];
    const lead = route(pos, [-9, 278]);
    return lead.length ? [...lead, target] : [];
  }
  if (pos[1] > 204 && i >= 0 && target[1] <= 204) {
    const landing = [0, 204];
    const approach = route(pos, landing);
    return approach.length
      ? [...approach.slice(0, -1), ...tour(route, landing, i, target)]
      : [];
  }
  if (target[1] > 204 && i >= 0 && pos[1] <= 204) {
    const landing = [0, 204];
    const approach = route(landing, target);
    return approach.length
      ? [...tour(route, pos, i, landing).slice(0, -1), ...approach]
      : [];
  }
  if (i >= 0 && target[1] > 204 && pos[1] > 204) return route(pos, target);
  // Follow the inside of the winding gallery rather than cutting across its bends.
  const inStacks = (p) => wing(...p) === 1 && p[1] > 64;
  if (i >= 0 && (inStacks(pos) || inStacks(target))) {
    const forward = inStacks(target);
    const start = forward ? pos : target,
      finish = forward ? target : pos;
    const from = inStacks(start) ? start[1] : 64;
    const mid = point(1, 0, from);
    const entry = !forward
      ? tour(route, mid, i, start).reverse()
      : inStacks(start)
        ? route(start, mid)
        : tour(route, start, 1, mid);
    const exit = route(point(1, 0, finish[1]), finish);
    if (!entry.length || !exit.length) return [];
    const count = Math.ceil(abs(finish[1] - from) / 2);
    const chain = entry.slice();
    for (let k = 1; k <= count; k++)
      chain.push(point(1, 0, from + ((finish[1] - from) * k) / count));
    chain.push(...exit);
    const path = chain.filter(
      (p, k) => k === 0 || dist(p, chain[k - 1]) > 0.0001,
    );
    if (path.length === 1) path.push(finish);
    return forward ? path : path.reverse();
  }
  let raw = route(pos, target);
  // Give the last stretch of a flight its own composition, checking every chord.
  if (
    i > 0 &&
    i < 9 &&
    !(wing(...pos) === i && hypot(...pos) > 29) &&
    dist(pos, target) > 24 &&
    raw.length
  ) {
    const arc = [];
    if (i === 5) {
      for (let j = 0; j <= 14; j++) {
        const a = (pi * 0.95 * j) / 14;
        arc.push(point(5, sin(a) * 5.3, 76 - cos(a) * 5.3));
      }
    } else if (i === 4 || i === 7) {
      for (let j = 0; j < 6; j++)
        arc.push(
          point(i, (i === 4 ? -1 : 1) * 2.6 * sin((pi * j) / 6), 64 + j * 1.3),
        );
    } else if (i === 1 || i === 2 || i === 8 || i === 3 || i === 6) {
      const sign = i % 2 === 0 ? -1 : 1;
      arc.push(
        point(i, 0, 31),
        point(i, sign * 1.45, 43),
        point(i, -sign * 0.94, 55),
      );
    }
    if (arc.length) {
      const first = route(pos, arc[0]);
      const tail = [...arc, target];
      if (
        first.length &&
        tail.every((p, j) => !j || clear(tail[j - 1], p, 0.08))
      )
        raw = first.concat(tail.slice(1));
    }
  }
  return raw;
}
