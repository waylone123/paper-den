// The hall and the reading desk share one recording and one playback position.
const libraryMusic = (() => {
  const audio = document.querySelector("#atrium-track");
  const toggle = document.querySelector("#music");
  const volume = document.querySelector("#music-volume");
  const status = document.querySelector("#music-status");
  const key = "paper-den:music-volume";
  let deskToggle, deskVolume, deskStatus;

  try {
    const saved = localStorage.getItem(key);
    if (saved !== null) volume.value = saved;
  } catch {} // Storage is optional in embedded previews.
  audio.volume = Number(volume.value) / 100;

  function render() {
    const playing = !audio.paused;
    const label = (playing ? "暂停音乐" : "播放音乐") + " · Atrium Ripples";
    for (const button of [toggle, deskToggle]) {
      if (!button) continue;
      button.title = label;
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-pressed", String(playing));
      button.querySelector("span").textContent = playing ? "暂停" : "音乐";
    }
  }

  async function changePlayback() {
    status.textContent = "";
    if (deskStatus) deskStatus.textContent = "";
    if (!audio.paused) return audio.pause();
    try {
      if (audio.error) audio.load();
      await audio.play();
    } catch (error) {
      if (error.name === "AbortError") return; // Paused while loading.
      const message = document.querySelector("#desk[open]") ? deskStatus : status;
      message.textContent = "音乐暂时无法播放，请再试一次。";
      render();
    }
  }

  function setVolume(event) {
    const value = event.target.value;
    volume.value = value;
    if (deskVolume) deskVolume.value = value;
    audio.volume = Number(value) / 100;
    try {
      localStorage.setItem(key, value);
    } catch {}
  }

  toggle.onclick = changePlayback;
  volume.oninput = setVolume;
  audio.addEventListener("play", render);
  audio.addEventListener("pause", render);
  window.addEventListener("pagehide", () => audio.pause());
  render();

  return {
    pause: () => audio.pause(),
    attach(header) {
      deskToggle = toggle.cloneNode(true);
      deskToggle.removeAttribute("id");
      deskToggle.onclick = changePlayback;
      deskVolume = volume.cloneNode();
      deskVolume.removeAttribute("id");
      deskVolume.value = volume.value;
      deskVolume.oninput = setVolume;
      const controls = document.createElement("section");
      controls.className = "desk-music";
      controls.append(deskToggle, deskVolume);
      header.insertBefore(controls, header.children[1]);
      deskStatus = document.createElement("span");
      deskStatus.setAttribute("role", "status");
      deskStatus.className = "music-error";
      header.append(deskStatus);
    },
  };
})();
