const assert = require("node:assert/strict");
const fs = require("node:fs");
const src = fs.readFileSync(
  require("node:path").join(__dirname, "../app/static/v7/map.js"),
  "utf8",
);
const {
  stop,
  walkable,
  clear,
  navigatorGrid,
  smoothRoute,
  point,
  level,
  tour,
  gate,
} = new Function(
  src +
    ";return {stop,walkable,clear,navigatorGrid,smoothRoute,point,level,tour,gate}",
)();
const route = navigatorGrid();
for (let i = 0; i < 11; i++) {
  assert(walkable(...stop(i)));
  for (let j = 0; j < 11; j++)
    if (j !== i) {
      const path = tour(route, stop(i), j, stop(j));
      assert(path.length > 1, i + " to " + j);
      const trip = smoothRoute(path);
      for (let d = 0; d < trip.length; d += 0.12)
        assert(walkable(...trip.at(d)), i + " to " + j + " at " + d);
      assert.deepEqual(trip.at(trip.length), stop(j));
    }
}
assert(!walkable(0, 0));
assert(!clear(stop(3), point(3, 0, 82)));
assert(!walkable(...point(1, 6, 67)));
assert.equal(level(...stop(6)), 16);
assert.equal(level(...stop(2)), -10);
console.log("110 station routes, floors and collisions passed");
const terrace = point(1, 0, 200);
for (const s of [-1, 1])
  for (let n = 0; n < 35; n++) {
    const d = n < 7 ? 67 + n * 3.1 : 90 + (n - 7) * 4;
    assert(!walkable(...point(1, s * 6, d)));
    const reading = point(1, s * 7, d + 1.5);
    for (const [from, to] of [
      [point(1, 0, d - 1.3), reading],
      [reading, point(1, 0, d + 1.5)],
    ]) {
      const routePoints = route(from, to);
      assert(routePoints.length > 1, "row " + (n + 1) + " side " + s);
      const path = smoothRoute(routePoints);
      for (let step = 0; step < path.length; step += 0.08)
        assert(walkable(...path.at(step)));
    }
  }
for (const [from, to, i] of [
  [stop(0), terrace, 1],
  [terrace, stop(0), 0],
]) {
  const path = smoothRoute(tour(route, from, i, to));
  for (let d = 0; d < path.length; d += 0.1) assert(walkable(...path.at(d)));
  assert.deepEqual(path.at(path.length), to);
}
assert(walkable(...point(1, 0, 204)));
assert(!walkable(5, 203.8));
assert(!walkable(28, 278));
assert(!walkable(-11.7, 266));
assert(!walkable(0, 367));
const climb = smoothRoute(tour(route, stop(10), 0, gate));
let prior = 0;
for (let d = 0; d < climb.length; d += 0.1) {
  const p = climb.at(d);
  assert(walkable(...p));
  const y = level(...p);
  assert(y >= prior && y - prior < 0.05);
  prior = y;
}
assert.equal(level(...climb.at(climb.length)), 7.34);
console.log("Both sides of 35 rows and round trip to terrace passed");
// The camera must be able to reach each numbered row directly along the new bends.
for (let n = 0; n < 35; n++) {
  const d = (n < 7 ? 67 + n * 3.1 : 90 + (n - 7) * 4) - 2.8;
  const destination = point(1, 0, d);
  const trip = smoothRoute(tour(route, stop(1), 1, destination));
  assert(walkable(...destination));
  assert(distFromEnd(trip, destination) < 0.001);
  for (let s = 0; s < trip.length; s += 0.14) assert(walkable(...trip.at(s)));
}
function distFromEnd(trip, p) {
  const end = trip.at(trip.length);
  return Math.hypot(p[0] - end[0], p[1] - end[1]);
}
console.log("All 35 winding aisle destinations passed");
