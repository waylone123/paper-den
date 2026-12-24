// Share the research desk without loading Three.js or constructing a WebGL context.
(() => {
  const dialog = document.querySelector("dialog");
  const open = researchDesk(dialog);
  open(0, -1);
  dialog.querySelector("small").textContent = "PAPER DEN　/　纯阅读";
  dialog.oncancel = (e) => e.preventDefault();
  dialog.onclick = null;
  const back = dialog.querySelector(".close");
  back.textContent = "进入 3D 馆";
  back.onclick = () => location.assign("./");
})();
