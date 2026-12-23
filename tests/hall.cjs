const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const src = fs.readFileSync(__dirname + "/../app/static/v7/plan.js", "utf8");
const { rooms, bay, routeTo, allowed, step, origin, stairHeight, wrap } =
  vm.runInNewContext(
    src + ";({rooms,bay,routeTo,allowed,step,origin,stairHeight,wrap})",
  );
const locations = rooms.flatMap((floor, f) => floor.map((_, id) => [f, id]));
let count = 0;
for (const [floor, index] of locations) {
  for (const [f, id] of locations) {
    let p = [index * bay, 11.45, floor];
    for (const target of routeTo(p, f, id)) {
      const [a, r, h] = p;
      for (let k = 1; k <= 250; k++) {
        const u = k / 250,
          b = a + (target[0] - a) * u,
          s = r + (target[1] - r) * u;
        p = step(p, b - p[0], s - p[1]);
        assert(
          Math.abs(p[0] - b) < 0.001 && Math.abs(p[1] - s) < 0.001,
          JSON.stringify({ floor, index, f, id, p, target, b, s }),
        );
      }
      assert(Math.abs(p[2] - target[2]) < 0.001);
    }
    assert.equal(p[2], f);
    assert(Math.abs(wrap(p[0] - id * bay)) < 0.001);
    assert.equal(p[1], 11.45);
    count++;
  }
}
assert(!allowed(0.25, 10, 0));
assert(!allowed(0, 13.4, 1));
assert(!allowed(0, 4, 2));
assert(allowed(...origin));
console.log(count, "room routes passed");
