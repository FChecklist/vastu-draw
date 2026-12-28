/* Project VDRW. Version 1.5.0. Change CHG-VDRW-20261228-001. Date 2026-12-28.
   Purpose: switch on the offline copy (sw.js) and tell the user when a newer version is ready.
   Nothing is ever reloaded by itself: the user presses Reload. */
(function () {
  if (!("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker;
  const mine = () => { const m = document.querySelector('meta[name="app-version"]'); return m ? m.content : ""; };
  let hadOne = !!sw.controller;            // false on the very first visit: that is not an update

  function show() {
    if (document.getElementById("new-version")) return;
    const box = document.createElement("div");
    box.id = "new-version";
    box.setAttribute("role", "status");
    box.style.cssText = "position:fixed;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top,0px));z-index:9999;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px;border-radius:12px;background:#14213d;color:#fff;font:16px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.35)";
    const text = document.createElement("span");
    text.textContent = "New version - Reload to use it.";
    text.style.cssText = "flex:1 1 140px";
    const button = (label, id, act) => {
      const b = document.createElement("button");
      b.type = "button"; b.id = id; b.textContent = label;
      b.style.cssText = "min-height:48px;min-width:72px;border:0;border-radius:10px;font:600 16px system-ui,sans-serif;background:#fff;color:#14213d";
      b.addEventListener("click", act);
      return b;
    };
    box.append(text, button("Reload", "new-version-reload", () => location.reload()), button("Later", "new-version-later", () => box.remove()));
    document.body.appendChild(box);
  }
  /* ask the offline copy which version it holds; show the notice only if this page is a different one */
  function ask() {
    if (!sw.controller) return;
    const ch = new MessageChannel();
    ch.port1.onmessage = e => { if (String(e.data).split("+")[0] !== mine()) show(); };
    sw.controller.postMessage({ type: "version" }, [ch.port2]);
  }
  sw.addEventListener("controllerchange", () => { if (hadOne) ask(); hadOne = true; });

  window.addEventListener("load", () => {
    sw.register("sw.js", { updateViaCache: "none" }).then(reg => {
      if (!reg) return;
      const look = () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); };
      document.addEventListener("visibilitychange", look);
      window.addEventListener("online", look);
      sw.ready.then(r => { if (r.active) r.active.postMessage({ type: "warm" }); });
    }).catch(() => { /* private mode or an old browser: the app works as before, only without the offline copy */ });
  });
})();
