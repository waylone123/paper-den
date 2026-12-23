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
} = new Function(
  src +
    ";return {stop,walkable,clear,navigatorGrid,smoothRoute,point,level,tour}",
)();
const route = navigatorGrid();
for (let i = 0; i < 10; i++) {
  assert(walkable(...stop(i)));
  for (let j = 0; j < 10; j++)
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
console.log("90 station routes, floors and collisions passed");
