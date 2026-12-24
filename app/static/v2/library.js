(() => {
  "use strict";
  const PD = window.PD,
    root = document.querySelector("#den-space");
  const list = document.querySelector("#den-list");
  const tr = (zh, en) => (PD.state.lang === "zh" ? zh : en);
  let mode;
  const modes = document.createElement("div");
  modes.className = "modes";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "box";
  back.dataset.action = "gallery";
  back.onclick = () => PD.app.navigate("library");
  modes.append(back);
  root.append(modes);
  // The new hall owns its camera and keyboard. Mount it only on first entry,
  // then keep its position and unsaved research drafts when switching views.
  let gallery, destination;
  function syncGallery() {
    const hall = gallery?.contentWindow?.paperDenHall;
    if (!hall) return;
    const active = PD.state.view === "library" && mode === "gallery";
    hall.visible(active);
    if (!active) return;
    if (PD.state.library) hall.sync(PD.state.library);
    if (destination) {
      const next = destination;
      destination = null;
      hall.open(next);
    }
  }
  function mountGallery() {
    if (gallery) return;
    gallery = document.createElement("iframe");
    gallery.id = "den-gallery";
    gallery.title = tr(
      "环廊图书馆与研究台",
      "Paper Den · Library and research desk",
    );
    gallery.src = "/v7/";
    gallery.addEventListener("load", () => {
      syncGallery();
      if (
        PD.state.view === "library" &&
        mode === "gallery" &&
        !PD.views.isSheetOpen()
      )
        gallery.focus({ preventScroll: true });
    });
    gallery.addEventListener("den-comparison", (e) => {
      const c = e.detail;
      const current = PD.state.compare;
      if (current.a === c.paper_a && current.b === c.paper_b) {
        Object.assign(current, {
          id: c.id,
          dimension: c.dimension,
          note: c.note,
        });
      }
    });
    gallery.addEventListener("den-change", () => PD.app.refreshLibrary());
    gallery.addEventListener("den-record", (e) =>
      PD.app.openPaper(e.detail, gallery),
    );
    gallery.addEventListener("den-search", (e) =>
      PD.app.loadStoredSearch(e.detail),
    );
    gallery.addEventListener("den-mode", (e) => {
      if (e.detail === "list") location.hash = "#/library/list";
    });
    root.append(gallery);
  }
  function showGallery(next) {
    destination = next;
    PD.app.navigate("library");
  }

  PD.studio = {
    refresh: syncGallery,
    showGallery,
    openShelf() {
      if (PD.state.view !== "library" || mode !== "gallery") return false;
      destination = { shelf: true };
      syncGallery();
      return true;
    },
    leave() {
      destination = null;
      mode = null;
      gallery?.contentWindow?.paperDenHall?.visible(false);
    },
    render() {
      if (PD.state.view !== "library") return;
      const returning = mode !== "gallery" && !!gallery;
      mode = location.hash === "#/library/list" ? "list" : "gallery";
      root.dataset.mode = mode;
      list.hidden = mode !== "list";
      modes.hidden = list.hidden;
      back.textContent = tr("← 返回环廊图书馆", "← Back to 3D library");
      if (mode === "gallery") {
        mountGallery();
        // Restore keyboard input when a cached hall becomes visible again.
        if (returning && !PD.views.isSheetOpen())
          gallery.focus({ preventScroll: true });
      }
      syncGallery();
    },
  };
})();
