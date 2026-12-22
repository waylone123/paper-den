// Ground coordinates are x and depth in metres. All bounds include body clearance.
function createFloor(full = false) {
  const { abs, hypot } = Math;
  const sofa = Array.from({ length: 5 }, (_, i) => 0.59 + (i - 2) * 0.355);
  function open(x, y) {
    if (
      y < (full ? -2.65 : 1.49) ||
      y > 10.25 ||
      abs(x) > 5.65 ||
      (!full && abs(x) > 0.88 * (y + 2.68))
    )
      return false;
    if ((x < -4.91 && y > 2.81) || (x > 4.4 && y < 5.73)) return false;
    if (
      (x > 1.94 && x < 5.93 && y > 7.01 && y < 8.88) ||
      hypot(x - 3.9, y - 6.71) < 0.85
    )
      return false;
    if (
      hypot(x - 1.25, y - 4.76) < 1.09 ||
      hypot((x + 1.02) / 1.46, (y - 4.18) / 0.96) < 1
    )
      return false;
    if (
      hypot(x + 5.01, y - 5.95) < 0.78 ||
      hypot(x + 4.92, y - 9.76) < 0.84 ||
      hypot(x - 5.6, y - 9.74) < 0.8 ||
      hypot(x - 5.69, y - 5.98) < 0.8
    )
      return false;
    for (const a of sofa) {
      const u = x + 0.81,
        v = y - 3.53;
      if (
        abs(u * Math.cos(a) + v * Math.sin(a)) < 0.91 &&
        abs(v * Math.cos(a) - u * Math.sin(a) - 2.39) < 0.99
      )
        return false;
    }
    return true;
  }
  const width = 121,
    count = width * 141;
  const point = (i) => [(i % width) / 10 - 6, Math.floor(i / width) / 10 - 3];
  const pass = Uint8Array.from({ length: count }, (_, i) => +open(...point(i)));
  const distance = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);
  function clear(a, b) {
    const n = Math.ceil(distance(a, b) * 30);
    for (let i = 1; i <= n; i++)
      if (!open(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n))
        return false;
    return true;
  }
  function route(from, to) {
    // Flood the connected floor from the nearest visible grid cell, then pull
    // the path tight only where the full segment has clearance.
    let start = -1,
      min = Infinity;
    for (let i = 0; i < count; i++)
      if (pass[i]) {
        const p = point(i),
          d = distance(from, p);
        if (d < min && clear(from, p)) {
          min = d;
          start = i;
        }
      }
    if (start < 0) return [];
    const parent = new Int32Array(count).fill(-1),
      q = [start];
    parent[start] = start;
    let best = start,
      near = Infinity;
    for (let k = 0; k < q.length; k++) {
      const i = q[k],
        p = point(i),
        d = distance(p, to);
      if (d < near) {
        best = i;
        near = d;
        if (d < 0.052) break;
      }
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        if (pass[j] && parent[j] === -1 && clear(p, point(j))) {
          parent[j] = i;
          q.push(j);
        }
      }
    }
    const reverse = [point(best)];
    while (best !== start) {
      best = parent[best];
      reverse.push(point(best));
    }
    const result = [];
    let at = from;
    for (let k = reverse.length - 1; k >= 0;) {
      let j = 0;
      while (j <= k && !clear(at, reverse[j])) j++;
      if (j > k) return [];
      at = reverse[j];
      result.push(at);
      k = j - 1;
    }
    return result;
  }
  return { route, distance, open, clear };
}
