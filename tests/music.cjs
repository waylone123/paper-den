// Run with node tests/music.cjs. Exercise the shared player without a sound device.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");
const dir = __dirname + "/../app/static/v7/";
const source = fs.readFileSync(dir + "music.js", "utf8");

function control() {
  const label = {};
  return {
    value: "38",
    children: [],
    setAttribute(key, value) { this[key] = value; },
    removeAttribute(key) { delete this[key]; },
    cloneNode: control,
    querySelector: () => label,
    append(...items) { this.children.push(...items); },
    insertBefore(item) { this.children.unshift(item); },
  };
}

function setup(storage = new Map()) {
  const audio = Object.assign(new EventTarget(), {
    paused: true,
    currentTime: 0,
    play() {
      this.paused = false;
      this.dispatchEvent(new Event("play"));
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event("pause"));
    },
  });
  const toggle = control(), volume = control(), header = control(), status = control();
  const elements = {
    "#atrium-track": audio, "#music": toggle, "#music-volume": volume, "#music-status": status,
  };
  const window = new EventTarget();
  const library = vm.runInNewContext(source + ";libraryMusic", {
    document: { querySelector: (key) => elements[key], createElement: control },
    window,
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });
  library.attach(header);
  const [deskToggle, deskVolume] = header.children[0].children;
  return { library, audio, toggle, volume, deskToggle, deskVolume, window, status };
}

test("the bundled track is opt-in and shared across the desk and hall", async () => {
  const html = fs.readFileSync(dir + "index.html", "utf8");
  const tag = html.match(/<audio\b[^>]+>/)[0];
  assert.match(tag, /loop preload="none"/);
  assert.doesNotMatch(tag, /autoplay/);
  assert.ok(fs.statSync(dir + tag.match(/src="([^"]+)"/)[1]).size > 0);
  const { library, audio, toggle, deskToggle, window } = setup();
  assert.ok(audio.paused);
  await toggle.onclick();
  assert.equal(deskToggle["aria-pressed"], "true");
  audio.currentTime = 23;
  await deskToggle.onclick();
  assert.equal(toggle["aria-pressed"], "false");
  await deskToggle.onclick();
  assert.equal(audio.currentTime, 23);
  library.pause();
  assert.ok(audio.paused);
  await toggle.onclick();
  window.dispatchEvent(new Event("pagehide"));
  assert.ok(audio.paused);
});

test("both volume sliders stay in sync, including zero after reload", () => {
  const storage = new Map();
  const { audio, volume, deskVolume } = setup(storage);
  assert.equal(audio.volume, 0.38);
  volume.value = "56";
  volume.oninput({ target: volume });
  assert.equal(deskVolume.value, "56");
  deskVolume.value = "0";
  deskVolume.oninput({ target: deskVolume });
  assert.equal(volume.value, "0");
  assert.equal(setup(storage).audio.volume, 0);
});

test("a rejected play request allows retry", async () => {
  const { toggle, audio, status } = setup();
  const play = audio.play;
  audio.play = () => Promise.reject(new Error("blocked"));
  await toggle.onclick();
  assert.ok(status.textContent);
  assert.equal(toggle["aria-pressed"], "false");
  audio.play = play;
  await toggle.onclick();
  assert.equal(status.textContent, "");
  assert.equal(toggle["aria-pressed"], "true");
});
