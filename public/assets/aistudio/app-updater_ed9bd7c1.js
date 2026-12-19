// =========================================================
// MOBILE CLINIC — IN-APP "UPGRADE AVAILABLE" BANNER
// Safe 1-tap reload: preserves all Supabase & localStorage data
// =========================================================
(function initMobileClinicUpdater() {
  if (!("serviceWorker" in navigator)) return;

  let waitingWorker = null;
  let refreshing = false;

  // Reload once the new Service Worker takes over
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  function showUpgradeBanner(worker) {
    waitingWorker = worker;
    if (document.getElementById("mc-upgrade-banner")) return;

    const banner = document.createElement("div");
    banner.id = "mc-upgrade-banner";
    banner.style.cssText =
      "position:fixed; top:14px; left:50%; transform:translateX(-50%); z-index:10090; width:min(94vw, 440px); background:linear-gradient(135deg,#0f172a,#1e293b); color:#fff; border-radius:18px; padding:13px 16px; box-shadow:0 18px 40px rgba(15,23,42,0.42); border:1px solid rgba(99,102,241,0.45); display:flex; align-items:center; justify-content:space-between; gap:12px; font-family:inherit;";

    banner.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px;">
        <span style="font-size:22px;">🚀</span>
        <div>
          <div style="font-size:13.5px; font-weight:900; letter-spacing:0.01em;">New App Update Available</div>
          <div style="font-size:11.5px; color:#cbd5e1;">New features & fixes ready. Your data stays safe.</div>
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
        <button type="button" id="mc-upgrade-now-btn"
          style="border:none; padding:8px 13px; border-radius:11px; background:linear-gradient(135deg,#10b981,#059669); color:#fff; font-weight:900; font-size:12px; cursor:pointer; box-shadow:0 4px 12px rgba(16,185,129,0.35);">
          Upgrade
        </button>
        <button type="button" id="mc-upgrade-later-btn" title="Later"
          style="border:none; background:rgba(255,255,255,0.12); color:#cbd5e1; width:26px; height:26px; border-radius:50%; cursor:pointer; font-size:12px;">
          ✕
        </button>
      </div>
    `;

    document.body.appendChild(banner);

    document.getElementById("mc-upgrade-now-btn").onclick = () => {
      const btn = document.getElementById("mc-upgrade-now-btn");
      if (btn) btn.textContent = "Updating...";
      if (waitingWorker) {
        waitingWorker.postMessage({ type: "SKIP_WAITING" });
      } else {
        window.location.reload();
      }
    };

    document.getElementById("mc-upgrade-later-btn").onclick = () => {
      banner.remove();
    };
  }

  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js", {
        updateViaCache: "none"
      });

      // If an update was already downloaded earlier and is waiting
      if (reg.waiting) {
        showUpgradeBanner(reg.waiting);
      }

      // Detect newly deployed updates
      reg.addEventListener("updatefound", () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            showUpgradeBanner(newWorker);
          }
        });
      });

      // Check for updates automatically every 30 mins and when user returns to app
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          reg.update().catch(() => {});
        }
      });
    } catch (err) {
      console.warn("Service Worker registration skipped:", err);
    }
  });
})();