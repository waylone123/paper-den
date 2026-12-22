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
  [-4.05, 8.3],
  [3.05, 6.26],
  [-0.8, 2.92],
  [3.2, 9.7],
  [-4.2, 2.75],
];
for (const obstacle of [
  [3.9, 6.7],
  [3.9, 7.95],
  [-1.02, 4.18],
  [1.25, 4.76],
  [-5.4, 6],
  [-0.81, 6.28],
  [4.98, 4.1],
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
const entrance = [0.16, -0.75];
assert.ok(free.open(...entrance));
assert.ok(!free.open(0, -3.8));
assert.ok(!free.clear([0, 2], [0, 6]));
assert.ok(!free.clear([3.9, 6], [3.9, 9]));
for (const end of anchors) {
  const path = free.route(entrance, end);
  assert.ok(free.distance(path.at(-1), end) < 0.1);
  let prior = entrance;
  for (const point of path) {
    assert.ok(free.clear(prior, point));
    prior = point;
  }
}
console.log("First-person entrance routes and collision tests passed.");
