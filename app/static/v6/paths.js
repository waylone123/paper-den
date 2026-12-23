// Ground coordinates are x and depth in metres. All bounds include body clearance.
function createFloor(full = false) {
  const { abs, hypot } = Math;
  const sofa = Array.from({ length: 5 }, (_, i) => 0.59 + (i - 2) * 0.355);
  function open(x, y) {
    if (y < (full ? -10.5 : -4.2) || y > 17.63 || abs(x) > 11.68) return false;
    if (
      (x < -11.08 && y > 6.06 && y < 14.2) ||
      (x > 9.18 && y > 1.1 && y < 8.05)
    )
      return false;
    if (x < -10.13 && y > 8.4 && y < 12.6) return false;
    if (
      (x > 5.59 && x < 9.58 && y > 11.66 && y < 13.53) ||
      hypot(x - 7.55, y - 11.36) < 0.85
    )
      return false;
    if (
      hypot(x - 0.1, y - 6.21) < 1.09 ||
      hypot((x + 2.17) / 1.46, (y - 5.63) / 0.96) < 1
    )
      return false;
    if (
      hypot(x + 10.81, y - 9.2) < 0.78 ||
      hypot(x + 10.72, y - 13.01) < 0.84 ||
      hypot(x - 9.25, y - 14.39) < 0.8 ||
      hypot(x - 9.34, y - 10.63) < 0.8
    )
      return false;
    for (const a of sofa) {
      const u = x + 1.96,
        v = y - 4.98;
      if (
        abs(u * Math.cos(a) + v * Math.sin(a)) < 0.91 &&
        abs(v * Math.cos(a) - u * Math.sin(a) - 2.39) < 0.99
      )
        return false;
    }
    return true;
  }
  const width = 121,
    count = width * 147;
  const point = (i) => [(i % width) / 5 - 12, Math.floor(i / width) / 5 - 11];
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
    if (open(...to) && clear(from, to)) return [to.slice()];
    let start = -1,
      min = Infinity;
    const nearest =
      Math.round((from[1] + 11) * 5) * width + Math.round((from[0] + 12) * 5);
    if (pass[nearest] && clear(from, point(nearest))) start = nearest;
    else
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
    const reverse =
      open(...to) && clear(point(best), to)
        ? [to.slice(), point(best)]
        : [point(best)];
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
