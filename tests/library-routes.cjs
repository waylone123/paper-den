// Run with node tests/library-routes.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const scope = {};
vm.runInNewContext(
  fs.readFileSync(path.resolve(__dirname, "../app/static/v6/paths.js"), "utf8"),
  scope,
);
const floor = scope.createFloor();
const anchors = [
  [1.62, 2.35],
  [-9.65, 11.55],
  [6.7, 10.91],
  [-1.95, 4.37],
  [10, 16],
  [-10, -3],
];
for (const obstacle of [
  [7.55, 11.36],
  [7.55, 12.6],
  [-2.17, 5.63],
  [0.1, 6.21],
  [-10.75, 10],
  [-3.4, 7],
  [10, 5],
  [-10.72, 13.01],
]) {
  assert.equal(floor.open(...obstacle), false);
}
for (const from of anchors)
  for (const to of anchors) {
    const path = floor.route(from, to);
    assert.ok(path.length);
    assert.ok(floor.distance(path.at(-1), to) < 0.1);
    let prev = from;
    for (const p of path) {
      assert.ok(floor.clear(prev, p));
      prev = p;
    }
  }
console.log("All 36 routes passed.");
const free = scope.createFloor(true);
const entrance = [0.16, -3.35];
assert.ok(free.open(...entrance));
assert.ok(!free.open(0, -10.6));
assert.ok(!free.clear([0, 2], [0, 6]));
assert.ok(!free.clear([7.55, 9], [7.55, 14]));
for (const end of [...anchors, [-11, -10], [11, -10], [0, 17.5]]) {
  const path = free.route(entrance, end);
  assert.ok(free.distance(path.at(-1), end) < 0.1);
  let prior = entrance;
  for (const point of path) {
    assert.ok(free.clear(prior, point));
    prior = point;
  }
}
console.log("First-person entrance routes and collision tests passed.");
