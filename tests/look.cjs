const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const source = fs.readFileSync(__dirname + "/../app/static/v7/look.js", "utf8");

function setup() {
  const canvas = new EventTarget();
  const button = { setAttribute() {}, querySelector: () => ({}) };
  const sight = { hidden: true };
  const document = Object.assign(new EventTarget(), {
    querySelector: (name) => (name === "#look" ? button : sight),
    exitPointerLock() {
      this.pointerLockElement = null;
      this.dispatchEvent(new Event("pointerlockchange"));
    },
  });
  const mouseLook = vm.runInNewContext(source + ";mouseLook", {
    document,
    innerWidth: 900,
  });
  const moves = [],
    clicks = [];
  const look = mouseLook(
    canvas,
    (...d) => moves.push(d),
    (...d) => clicks.push(d),
    () => {},
  );
  const lock = () => {
    document.pointerLockElement = canvas;
    document.dispatchEvent(new Event("pointerlockchange"));
  };
  function move(x, y) {
    const e = Object.assign(new Event("mousemove"), {
      buttons: 0,
      movementX: x,
      movementY: y,
      clientX: x,
      clientY: y,
    });
    Object.defineProperty(e, "target", { value: canvas });
    document.dispatchEvent(e);
  }
  return { look, canvas, move, lock, document, moves, clicks, sight };
}
{
  const { look, canvas, move, lock, document, moves, clicks, sight } = setup();
  canvas.requestPointerLock = lock;
  move(1, 2);
  look.toggle();
  assert(!sight.hidden);
  move(23, -8);
  canvas.dispatchEvent(Object.assign(new Event("click"), { button: 0 }));
  assert.deepEqual(clicks, [[0, 0]]);
  document.exitPointerLock();
  assert(sight.hidden);
  move(1, 1);
  assert.deepEqual(moves, [[23, -8]]);
}
{
  const { look, canvas, move, moves } = setup();
  canvas.requestPointerLock = () => {
    throw new Error("Blocked in embedded preview");
  };
  look.toggle();
  move(500, 23);
  move(440, 25);
  assert.deepEqual(moves, [[-60, 2]]);
  move(899, 26);
  assert.equal(look.edge(), 1);
  canvas.dispatchEvent(new Event("mouseleave"));
  assert.equal(look.edge(), 0);
  look.stop();
  assert(!look.active());
}
{
  const { look, canvas, lock, document } = setup();
  canvas.requestPointerLock = () => {};
  look.toggle();
  look.stop();
  lock();
  assert(!document.pointerLockElement && !look.active());
}
console.log("Mouse look, release, embedded fallback and late lock passed");
