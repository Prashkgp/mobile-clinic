// =========================================================
// MOBILE CLINIC — ADMIN RBAC, REMOTE DEVICE LOCK,
// PURCHASE & SALE BILLING LEDGER & PAYMENT APP IMPORTER
// =========================================================
(function () {
  const MC_LOCAL_TX_KEY = "mc_bills_transactions_cache_v1";
  const MC_SALER_UPI_MAP_KEY = "mc_saler_upi_ids_v1";
  const MC_DEMO_BILLS_SEEDED_KEY = "mc_demo_bills_seeded_v1";

  let activeBillMode = "purchase"; // "purchase" | "sale"
  let activeTxFilter = "all"; // "all" | "purchase" | "sale" | "udhar" | "petty"
  let activeTxSort = "latest"; // "latest" | "oldest" | "party"
  let activeTxParty = "ALL";
  let activeTxDateIso = ""; // "" = All dates | "YYYY-MM-DD"
  let showOldStockBills = false;
  let draftLineItems = [{ name: "", qty: 1, rate: 0, category: "Folder" }];
  let txSearchQuery = "";
  let billBuilderOpen = false;
  let billSyncStockChecked = true;

  function isAutoStockEntryTx(tx) {
    if (!tx) return false;
    const pLow = String(tx.partyName || "").trim().toLowerCase();
    if (
      pLow === "shop stock entry" ||
      pLow === "shop stock restock" ||
      pLow === "shop folder entry" ||
      pLow === "opening stock" ||
      pLow === "old stock"
    ) {
      return true;
    }
    const notes = String(tx.notes || "").trim();
    if (/^(auto-created from add new item|auto-created from stock restock|shop folder\s*·|folder finder\s*·)/i.test(notes)) {
      return true;
    }
    return Boolean(tx.isOpeningStock || tx.source === "stock_entry");
  }

  function getTodayIsoLocal() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function shiftIsoLocal(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function normalizeTxDateToIso(raw) {
    if (!raw) return "";
    const s = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    return "";
  }

  function isoToDmyLocal(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtInr(amount) {
    return "₹" + Math.round(Number(amount) || 0).toLocaleString("en-IN");
  }

  function isDark() {
    return typeof window.isDarkModeActive === "function"
      ? window.isDarkModeActive()
      : document.body.classList.contains("dark-mode");
  }

  function toast(msg, isError = false) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast(msg, isError);
    }
  }

  function getSalerUpiMap() {
    try {
      return JSON.parse(localStorage.getItem(MC_SALER_UPI_MAP_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveSalerUpiId(salerName, upiId) {
    const key = String(salerName || "").trim().toLowerCase();
    const val = String(upiId || "").trim();
    if (!key || !val) return;
    const map = getSalerUpiMap();
    map[key] = val;
    localStorage.setItem(MC_SALER_UPI_MAP_KEY, JSON.stringify(map));
  }

  function getCachedTransactions() {
    try {
      return JSON.parse(localStorage.getItem(MC_LOCAL_TX_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function setCachedTransactions(list) {
    try {
      localStorage.setItem(MC_LOCAL_TX_KEY, JSON.stringify(list.slice(0, 120)));
    } catch {
      // ignore storage quota errors
    }
  }

  function purgeDemoBillsIfPresent() {
    try {
      const existing = getCachedTransactions();
      const cleaned = existing.filter((t) => !String(t?.id || "").startsWith("demo_bill_"));
      if (cleaned.length !== existing.length) {
        setCachedTransactions(cleaned);
      }
      localStorage.setItem(MC_DEMO_BILLS_SEEDED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }

  function getEffectiveTransactions() {
    purgeDemoBillsIfPresent();
    const fb = window.mcFirebase?.getState?.();
    const cloud = fb && Array.isArray(fb.transactions) ? fb.transactions : [];
    const local = getCachedTransactions().filter((t) => !String(t?.id || "").startsWith("demo_bill_"));
    if (!fb || !fb.user) return local;
    const seen = new Set(cloud.map((t) => t.billNumber));
    return [...cloud, ...local.filter((t) => t._localOnly && !seen.has(t.billNumber))];
  }

  function getActivePermissions() {
    const fb = window.mcFirebase?.getState?.();
    if (!fb) {
      return {
        sectionMobile: true,
        sectionParts: true,
        sectionFolders: true,
        sectionKhata: true,
        allowSellPopup: true,
        khata: true,
        folders: true,
        stock: true,
        delhi: true,
        restock: true,
        secondhand: true,
        bills: true,
        viewCostPrice: true,
        canDelete: true,
      };
    }
    return fb.permissions;
  }

  window.mcGetEffectivePermissions = getActivePermissions;
  window.mcIsShopAdmin = function () {
    const fb = window.mcFirebase?.getState?.();
    return Boolean(fb && fb.isAdmin && !fb.previewWorkerId);
  };

  // =========================================================
  // 1. REMOTE WORKER LOCK SCREEN & PERMISSION ENFORCEMENT
  // =========================================================
  function renderRemoteLockOverlay(fbState) {
    const existing = document.getElementById("mc-remote-lock-overlay");
    if (!fbState || !fbState.isLocked) {
      if (existing) existing.remove();
      document.body.classList.remove("mc-remotely-locked");
      return;
    }

    document.body.classList.add("mc-remotely-locked");
    let overlay = existing;
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "mc-remote-lock-overlay";
      document.body.appendChild(overlay);
    }

    const reason =
      fbState.lockReason ||
      "Your access to Mobile Clinic has been locked by the Shop Owner / Admin.";
    const userEmail = fbState.user?.email || "";

    overlay.style.cssText =
      "position:fixed; inset:0; z-index:2147483640; background:#090d16; color:#f8fafc; display:flex; align-items:center; justify-content:center; padding:24px; text-align:center;";
    overlay.innerHTML = `
      <div style="max-width:400px; width:100%; background:#111827; border:1px solid #334155; border-radius:20px; padding:32px 24px; box-shadow:0 24px 60px rgba(0,0,0,0.65);">
        <div style="width:64px; height:64px; margin:0 auto 16px; border-radius:16px; background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.35); display:flex; align-items:center; justify-content:center; font-size:28px;">🔒</div>
        <h2 style="margin:0 0 8px; font-size:20px; font-weight:800; color:#f8fafc;">App Locked by Admin</h2>
        <p style="margin:0 0 18px; font-size:13.5px; line-height:1.55; color:#94a3b8;">${esc(reason)}</p>
        ${
          userEmail
            ? `<div style="font-size:12px; color:#cbd5e1; background:#1e293b; padding:8px 12px; border-radius:10px; margin-bottom:18px;">Signed in: <strong>${esc(userEmail)}</strong></div>`
            : ""
        }
        <div style="display:flex; flex-direction:column; gap:10px;">
          <button type="button" id="mc-remote-lock-switch-btn"
            style="width:100%; min-height:44px; border-radius:12px; border:1px solid #334155; background:#1e293b; color:#f8fafc; font-weight:700; font-size:13.5px; cursor:pointer;">
            Switch Account / Owner Sign In
          </button>
          <button type="button" id="mc-remote-lock-recheck-btn"
            style="width:100%; min-height:44px; border-radius:12px; border:none; background:#2563eb; color:#ffffff; font-weight:700; font-size:13.5px; cursor:pointer;">
            Recheck Unlock Status
          </button>
        </div>
      </div>
    `;

    document.getElementById("mc-remote-lock-switch-btn").onclick = async () => {
      try {
        await window.mcFirebase?.signOut?.();
        await window.mcFirebase?.signInWithGoogle?.();
      } catch (err) {
        toast(err?.message || "Sign-in cancelled", true);
      }
    };
    document.getElementById("mc-remote-lock-recheck-btn").onclick = () => {
      window.location.reload();
    };
  }

  function hasAnyMoreToolAccess(perms, isAdminActual, isPreviewingWorker) {
    return (
      perms.delhi !== false ||
      perms.restock !== false ||
      perms.secondhand !== false ||
      (isAdminActual && !isPreviewingWorker)
    );
  }

  function applyRolePermissionsToUi() {
    const fb = window.mcFirebase?.getState?.();
    const perms = getActivePermissions();
    const isAdminActual = Boolean(fb && fb.isAdmin);
    const isPreviewingWorker = Boolean(fb && fb.isAdmin && fb.previewWorkerId);
    const showAdminUi = isAdminActual && !isPreviewingWorker;

    document.body.classList.toggle("mc-hide-cost-prices", !perms.viewCostPrice);
    const khataAllowed = showAdminUi;
    document.body.classList.toggle("mc-block-delete", !perms.canDelete);
    document.body.classList.toggle("mc-hide-restock", !perms.restock);
    document.body.classList.toggle("mc-is-admin", showAdminUi);
    document.body.classList.toggle("mc-hide-khata", !khataAllowed);

    // Ensure strict hiding CSS is active (never merely blur or gray out locked items)
    let st = document.getElementById("mc-rbac-css");
    if (!st) {
      st = document.createElement("style");
      st.id = "mc-rbac-css";
      document.head.appendChild(st);
    }
    st.textContent = `
      body.mc-remotely-locked > *:not(#mc-remote-lock-overlay) { display:none !important; }
      body.mc-signin-required > *:not(#mc-signin-gate-overlay):not(#mc-toast-banner):not(#mc-alert-modal) { visibility:hidden !important; }
      body.mc-block-delete .delete-btn,
      body.mc-block-delete button[onclick*="deleteSecondHandRecord"],
      body.mc-block-delete button[onclick*="mcDeleteFolderCard"],
      body.mc-block-delete button[onclick*="deleteCustomerRecord"],
      body.mc-block-delete button[onclick*="deleteItem"],
      body.mc-block-delete #mc-edit-del-btn,
      body.mc-block-delete .mc-admin-delete-only {
        display: none !important;
      }
      body.mc-hide-cost-prices .mc-cost-sensitive,
      body.mc-hide-cost-prices #delhi-budget,
      body.mc-hide-cost-prices #buy-price,
      body.mc-hide-cost-prices .mc-sh-profit-box,
      body.mc-hide-cost-prices .mc-purchase-cost-block {
        display: none !important;
      }
      body.mc-hide-restock #add-item-form,
      body.mc-hide-restock #add-form {
        display: none !important;
      }
      body.mc-hide-khata #view-customers,
      body.mc-hide-khata .mc-more-item-btn[data-tab="khata"],
      body.mc-hide-khata .mc-dock-tab[data-mc-tab="khata"] {
        display: none !important;
      }
      body:not(.mc-is-admin) #mc-qs-admin,
      body:not(.mc-is-admin) .mc-more-item-btn[data-tab="admin"] {
        display: none !important;
      }
    `;

    // Hide scanner buttons if worker cannot access stock, khata, or secondhand
    const canScan = perms.stock !== false || khataAllowed || perms.secondhand !== false;
    document.querySelectorAll(".scan-header-btn, .dock-scan-fab").forEach((el) => {
      el.style.display = canScan ? "" : "none";
    });

    // Update dock visibility based on permissions (hide locked tabs & hide More if empty)
    const dock = document.getElementById("mc-app-dock");
    if (dock) {
      dock.querySelectorAll(".mc-dock-tab").forEach((btn) => {
        const tabId = btn.dataset.mcTab;
        if (tabId === "more") {
          btn.style.display = hasAnyMoreToolAccess(perms, isAdminActual, isPreviewingWorker)
            ? "flex"
            : "none";
          return;
        }
        if (tabId === "admin") {
          btn.style.display = showAdminUi ? "flex" : "none";
          return;
        }
        if (tabId === "khata") {
          btn.style.display = khataAllowed ? "flex" : "none";
          return;
        }
        const allowed = perms[tabId] !== false;
        btn.style.display = allowed ? "flex" : "none";
      });

      const currentTab = sessionStorage.getItem("mc_active_workspace_tab") || "stock";
      if (fb && fb.user && fb.roleResolved) {
        const hasAnySection =
          perms.sectionMobile !== false ||
          perms.sectionParts !== false ||
          perms.sectionFolders !== false ||
          khataAllowed;
        const allAllowed = ["stock", "bills", "folders", "secondhand", "delhi", "restock", ...(khataAllowed ? ["khata"] : [])].filter(
          (id) => (id === "khata" ? khataAllowed : perms[id] !== false)
        );
        if (currentTab === "admin" && !showAdminUi) {
          if (allAllowed.length > 0 && typeof window.switchIsolatedWorkspace === "function") {
            window.switchIsolatedWorkspace(allAllowed[0], { silent: true });
          }
        } else if (currentTab === "khata" && !khataAllowed) {
          if (allAllowed.length > 0 && typeof window.switchIsolatedWorkspace === "function") {
            window.switchIsolatedWorkspace(allAllowed[0], { silent: true });
          }
        } else if (currentTab !== "admin" && perms[currentTab] === false) {
          if (allAllowed.length > 0 && typeof window.switchIsolatedWorkspace === "function") {
            window.switchIsolatedWorkspace(allAllowed[0], { silent: true });
          }
        }
        renderNoAccessOverlay(fb, showAdminUi, hasAnySection && allAllowed.length > 0);
      } else {
        document.getElementById("mc-no-access-overlay")?.remove();
      }
    }

    renderHeaderAccountPill(fb);
    renderWorkerPreviewBanner(fb, isPreviewingWorker);
  }

  function renderNoAccessOverlay(fb, showAdminUi, hasAnyTab) {
    const old = document.getElementById("mc-no-access-overlay");
    if (!fb || !fb.user || !fb.roleResolved || showAdminUi || hasAnyTab) {
      if (old) old.remove();
      return;
    }
    const dark = isDark();
    const overlay = old || document.createElement("div");
    overlay.id = "mc-no-access-overlay";
    overlay.style.cssText =
      "position:fixed; inset:0; z-index:10120; display:flex; align-items:center; justify-content:center; padding:24px; background:" +
      (dark ? "#0f172a" : "#f8fafc") +
      "; color:" +
      (dark ? "#f8fafc" : "#0f172a") +
      "; text-align:center;";
    overlay.innerHTML = `
      <div style="max-width:380px; width:100%; background:${dark ? "#111827" : "#ffffff"}; border:1px solid ${dark ? "#1f2937" : "#e2e8f0"}; border-radius:18px; padding:24px;">
        <h2 style="margin:0 0 8px; font-size:18px; font-weight:700;">No features enabled yet</h2>
        <p style="margin:0 0 16px; font-size:13.5px; line-height:1.5; color:${dark ? "#94a3b8" : "#64748b"};">
          Ask the Admin to enable sections for <strong>${esc(fb.user.email || "your account")}</strong>.
        </p>
        <div style="display:flex; gap:8px; justify-content:center;">
          <button type="button" id="mc-na-account-btn" style="flex:1; min-height:42px; border-radius:10px; border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:transparent; color:inherit; font-weight:600; font-size:13px; cursor:pointer;">Account / Code</button>
          <button type="button" id="mc-na-signout-btn" style="flex:1; min-height:42px; border-radius:10px; border:none; background:#dc2626; color:#fff; font-weight:700; font-size:13px; cursor:pointer;">Sign Out</button>
        </div>
      </div>`;
    if (!old) document.body.appendChild(overlay);
    document.getElementById("mc-na-account-btn").onclick = () => openAccountMenuModal(fb);
    document.getElementById("mc-na-signout-btn").onclick = async () => {
      sessionStorage.removeItem("mc_role_landed");
      await window.mcFirebase?.signOut?.();
    };
  }

  function renderSignInGateOverlay(fb) {
    const existing = document.getElementById("mc-signin-gate-overlay");
    if (!fb || fb.user || !fb.authReady) {
      if (existing) existing.remove();
      document.body.classList.remove("mc-signin-required");
      return;
    }

    document.body.classList.add("mc-signin-required");
    if (existing) return;

    const dark = isDark();
    const cardBg = dark ? "#111827" : "#ffffff";
    const fg = dark ? "#f8fafc" : "#0f172a";
    const muted = dark ? "#94a3b8" : "#64748b";
    const border = dark ? "#1f2937" : "#e2e8f0";
    const savedHint = localStorage.getItem("mc_last_email_hint") || "";

    const overlay = document.createElement("div");
    overlay.id = "mc-signin-gate-overlay";
    overlay.style.cssText =
      "position:fixed; inset:0; z-index:10170; display:flex; align-items:center; justify-content:center; padding:18px; background:" +
      (dark ? "#0b1120" : "#f1f5f9") +
      "; color:" +
      fg +
      "; overflow-y:auto;";
    overlay.innerHTML = `
      <div style="max-width:400px; width:100%; background:${cardBg}; border:1px solid ${border}; border-radius:20px; padding:26px 22px; box-shadow:0 20px 50px rgba(15,23,42,0.16); text-align:center;">
        <img src="/logo.png" alt="Mobile Clinic" style="width:60px; height:60px; border-radius:14px; object-fit:contain; margin:0 auto 12px; display:block;" />
        <h1 style="margin:0 0 6px; font-size:20px; font-weight:800; letter-spacing:-0.02em;">Mobile Clinic</h1>
        <p style="margin:0 0 18px; font-size:13px; line-height:1.45; color:${muted};">
          Enter your email ID and sign in with Google to open your workspace.
        </p>

        <form id="mc-gate-signin-form" style="display:flex; flex-direction:column; gap:10px; text-align:left;">
          <label for="mc-gate-email" style="font-size:12px; font-weight:600; color:${muted};">Email ID (Gmail)</label>
          <input type="email" id="mc-gate-email" value="${esc(savedHint)}" placeholder="you@gmail.com" autocomplete="email"
            style="width:100%; box-sizing:border-box; min-height:44px; padding:10px 12px; border-radius:11px; border:1px solid ${border}; background:${dark ? "#0f172a" : "#f8fafc"}; color:${fg}; font-size:14px;" />
          <div id="mc-gate-error" style="display:none; font-size:12px; font-weight:600; color:#dc2626; background:rgba(220,38,38,0.08); padding:8px 10px; border-radius:9px;"></div>
          <button type="submit" id="mc-gate-submit-btn"
            style="width:100%; min-height:46px; margin-top:4px; border:none; border-radius:11px; background:#0f766e; color:#fff; font-size:14px; font-weight:700; cursor:pointer;">
            Continue with Google
          </button>
        </form>

        <div style="margin-top:14px; font-size:11.5px; color:${muted}; line-height:1.4;">
          Admin &amp; staff access is verified securely through Google sign-in.
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const form = document.getElementById("mc-gate-signin-form");
    const emailInp = document.getElementById("mc-gate-email");
    const errEl = document.getElementById("mc-gate-error");
    const submitBtn = document.getElementById("mc-gate-submit-btn");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.style.display = "none";
      const email = String(emailInp.value || "").trim().toLowerCase();
      if (email) {
        try { localStorage.setItem("mc_last_email_hint", email); } catch {}
      }
      if (!window.mcFirebase?.signInWithGoogle) {
        errEl.textContent = "Sign-in is still loading. Please wait a second and try again.";
        errEl.style.display = "block";
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = "Opening Google Sign-In...";
      try {
        await window.mcFirebase.signInWithGoogle(email);
      } catch (err) {
        errEl.textContent = err?.message || "Google sign-in failed. Please try again.";
        errEl.style.display = "block";
        submitBtn.disabled = false;
        submitBtn.textContent = "Continue with Google";
      }
    });
  }

  function handleFirstLandingRedirect(fb) {
    if (!fb || !fb.authReady || !fb.user || !fb.roleResolved) return;
    if (sessionStorage.getItem("mc_role_landed")) return;

    const showAdminUi = Boolean(fb.isAdmin && !fb.previewWorkerId);
    sessionStorage.setItem("mc_role_landed", showAdminUi ? "admin" : "staff");
    if (typeof window.mcOpenSectionsHub === "function") {
      window.mcOpenSectionsHub(false);
    } else {
      const perms = fb.permissions || {};
      const firstAllowed =
        ["khata", "stock", "bills", "folders", "secondhand", "delhi", "restock"].find(
          (id) => perms[id] !== false
        ) || "stock";
      if (typeof window.switchIsolatedWorkspace === "function") {
        window.switchIsolatedWorkspace(firstAllowed);
      }
    }
    return;
  }

  function renderHeaderAccountPill(fb) {
    const actionsEl = document.querySelector(".header-actions");
    if (!actionsEl) return;

    let accountWrap = document.getElementById("mc-auth-status-btn");
    if (!accountWrap) {
      accountWrap = document.createElement("button");
      accountWrap.type = "button";
      accountWrap.id = "mc-auth-status-btn";
      accountWrap.className = "theme-btn";
      actionsEl.insertBefore(accountWrap, actionsEl.firstChild);
    }

    if (!fb || !fb.authReady) {
      accountWrap.textContent = "Sign In";
      accountWrap.onclick = () => {};
      return;
    }

    if (!fb.user) {
      accountWrap.textContent = "Sign In";
      accountWrap.title = "Sign in with Google";
      accountWrap.onclick = () => renderSignInGateOverlay(fb);
      return;
    }

    const showAdminUi = Boolean(fb.isAdmin && !fb.previewWorkerId);
    const shortName = String(fb.workerDoc?.name || fb.user.displayName || "Account").split(" ")[0];
    const label = fb.isAdmin
      ? fb.previewWorkerId
        ? "Preview"
        : "Admin"
      : fb.isRegisteredWorker
      ? shortName
      : "Account";

    accountWrap.textContent = label;
    accountWrap.title = fb.user.email || "Account";
    accountWrap.onclick = () => {
      if (showAdminUi && typeof window.switchIsolatedWorkspace === "function") {
        window.switchIsolatedWorkspace("admin");
      } else {
        openAccountMenuModal(fb);
      }
    };
  }

  function renderWorkerPreviewBanner(fb, isPreviewingWorker) {
    const old = document.getElementById("mc-worker-preview-banner");
    if (!isPreviewingWorker) {
      if (old) old.remove();
      return;
    }
    const target = fb.workers.find((w) => w.id === fb.previewWorkerId);
    const bar = old || document.createElement("div");
    bar.id = "mc-worker-preview-banner";
    bar.style.cssText =
      "max-width:1080px; margin:0 auto 12px; padding:10px 14px; border-radius:12px; background:#fef3c7; color:#92400e; border:1px solid #f59e0b; display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:12.5px; font-weight:700;";
    bar.innerHTML = `
      <span>👁️ Previewing Worker View: <strong>${esc(target?.name || "Worker")}</strong> (restricted features active)</span>
      <button type="button" id="mc-exit-worker-preview" style="border:none; background:#92400e; color:#fff; padding:6px 12px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">Exit Preview</button>
    `;
    if (!old) {
      const header = document.querySelector("header.top-bar");
      if (header && header.parentNode) {
        header.parentNode.insertBefore(bar, header.nextSibling);
      }
    }
    document.getElementById("mc-exit-worker-preview").onclick = () => {
      window.mcFirebase?.setPreviewWorker?.(null);
      if (typeof window.switchIsolatedWorkspace === "function") {
        window.switchIsolatedWorkspace("admin");
      }
    };
  }

  function openAccountMenuModal(fb) {
    const old = document.getElementById("mc-account-modal");
    if (old) old.remove();
    const dark = isDark();
    const modal = document.createElement("div");
    modal.id = "mc-account-modal";
    modal.style.cssText =
      "position:fixed; inset:0; z-index:10150; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.68); backdrop-filter:blur(6px); padding:16px;";
    modal.innerHTML = `
      <div style="max-width:380px; width:100%; background:${dark ? "#111827" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:16px; padding:20px; border:1px solid ${dark ? "#1f2937" : "#e2e8f0"}; box-shadow:0 20px 50px rgba(0,0,0,0.35);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <h3 style="margin:0; font-size:16px; font-weight:800;">Account Status</h3>
          <button type="button" onclick="this.closest('#mc-account-modal').remove()" style="border:none; background:${dark ? "#1e293b" : "#f1f5f9"}; color:inherit; width:30px; height:30px; border-radius:8px; cursor:pointer; font-weight:700;">✕</button>
        </div>
        <div style="font-size:13px; line-height:1.6; padding:12px; border-radius:12px; background:${dark ? "#0f172a" : "#f8fafc"}; border:1px solid ${dark ? "#1e293b" : "#e2e8f0"}; margin-bottom:14px;">
          <div><strong>Name:</strong> ${esc(fb.user?.displayName || "User")}</div>
          <div><strong>Email:</strong> ${esc(fb.user?.email || "—")}</div>
          <div><strong>Role:</strong> ${
            fb.isAdmin
              ? "Shop Owner / Admin (Full Access)"
              : fb.isRegisteredWorker
              ? `Staff Worker (${fb.workerDoc?.name || "Active"})`
              : "Unlinked Google Account (Ask Admin to add your email)"
          }</div>
        </div>
        ${
          !fb.isAdmin
            ? `<details style="margin-bottom:12px; text-align:left; border-top:1px solid ${dark ? "#1f2937" : "#e2e8f0"}; padding-top:10px;">
                <summary style="font-size:12px; font-weight:600; color:${dark ? "#94a3b8" : "#64748b"}; cursor:pointer;">Have a 1-time Admin setup code?</summary>
                <div style="display:flex; gap:6px; margin-top:8px;">
                  <input type="text" id="mc-acc-invite-input" placeholder="MC-XXXX-XXXX" value="${esc(fb.pendingInviteCode || "")}"
                    style="flex:1; min-width:0; padding:9px 10px; border-radius:9px; border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#0f172a" : "#f8fafc"}; color:inherit; font-family:monospace; font-size:13px; text-transform:uppercase;" />
                  <button type="button" id="mc-acc-invite-btn" style="border:none; padding:9px 12px; border-radius:9px; background:#0f766e; color:#fff; font-weight:700; font-size:12.5px; cursor:pointer;">Activate</button>
                </div>
              </details>`
            : ""
        }
        <button type="button" id="mc-acc-signout-btn" style="width:100%; min-height:44px; border:none; border-radius:10px; background:#ef4444; color:#fff; font-weight:700; cursor:pointer;">Sign Out</button>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });
    const invBtn = document.getElementById("mc-acc-invite-btn");
    if (invBtn) {
      invBtn.onclick = async () => {
        const code = String(document.getElementById("mc-acc-invite-input")?.value || "").trim().toUpperCase();
        if (!code) return toast("Enter the setup code first.", true);
        try {
          invBtn.disabled = true;
          invBtn.textContent = "...";
          await window.mcFirebase?.redeemAdminInviteCode?.(code);
          modal.remove();
          sessionStorage.setItem("mc_role_landed", "admin");
          if (typeof window.switchIsolatedWorkspace === "function") {
            window.switchIsolatedWorkspace("admin");
          }
          toast("Admin access activated!");
        } catch (err) {
          invBtn.disabled = false;
          invBtn.textContent = "Activate";
          toast(err?.message || "Invalid or expired setup code.", true);
        }
      };
    }
    document.getElementById("mc-acc-signout-btn").onclick = async () => {
      sessionStorage.removeItem("mc_role_landed");
      await window.mcFirebase?.signOut?.();
      modal.remove();
    };
  }

  // =========================================================
  // 2. ADMIN WORKER MANAGEMENT & LOCK CONSOLE
  // =========================================================
  const PERMISSION_META = [
    { key: "sectionMobile", label: "Mobile Phones Section" },
    { key: "sectionParts", label: "Parts & Accessories" },
    { key: "sectionFolders", label: "Folders & Displays" },
    { key: "allowSellPopup", label: "Item Sell Popup (Admin only by default)" },
    { key: "restock", label: "Add & Restock Stock" },
    { key: "bills", label: "Purchase & Sale Bills" },
    { key: "viewCostPrice", label: "View Buy Prices" },
    { key: "canDelete", label: "Allow Delete" },
  ];

  const openWorkerDetailIds = new Set();
  let adminAddDrawerOpen = false;
  let addWorkerFormOpen = false;

  function renderAdminWorkspace() {
    const view = document.getElementById("mc-admin-view");
    if (!view) return;
    const prevScrollY = window.scrollY;
    const existingAdmDrawer = document.getElementById("mc-adm-add-drawer");
    if (existingAdmDrawer) adminAddDrawerOpen = existingAdmDrawer.open;
    const existingWrkForm = document.getElementById("mc-add-worker-form");
    if (existingWrkForm) addWorkerFormOpen = existingWrkForm.style.display !== "none";
    view.querySelectorAll("details.mc-wrk-details[data-wid]").forEach((el) => {
      if (el.open) openWorkerDetailIds.add(String(el.dataset.wid));
      else openWorkerDetailIds.delete(String(el.dataset.wid));
    });

    const fb = window.mcFirebase?.getState?.();
    const dark = isDark();
    const cardBg = dark ? "#111827" : "#ffffff";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const borderCol = dark ? "#1f2937" : "#e2e8f0";
    const mutedCol = dark ? "#94a3b8" : "#64748b";

    if (!fb || !fb.user) {
      const hasFirebase = typeof window.mcFirebase?.signInWithGoogle === "function";
      const pendingCode = fb?.pendingInviteCode || "";
      view.innerHTML = `
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:18px; padding:26px 20px; text-align:center; max-width:460px; margin:0 auto;">
          <div style="width:52px; height:52px; margin:0 auto 12px; border-radius:16px; background:rgba(15,118,110,0.12); display:flex; align-items:center; justify-content:center; font-size:26px;">👑</div>
          <h2 style="margin:0 0 8px; font-size:19px; font-weight:800;">Shop Admin Sign-In</h2>
          <p style="margin:0 0 18px; color:${mutedCol}; font-size:13.5px; line-height:1.5;">
            ${
              pendingCode
                ? `Setup code <strong>${esc(pendingCode)}</strong> is ready. Sign in with Google to activate Admin access.`
                : "Sign in with Google to manage admin accounts, staff access, and app lock."
            }
          </p>
          <button type="button" id="mc-admin-signin-btn" style="width:100%; max-width:280px; min-height:46px; padding:11px 22px; border-radius:12px; border:none; background:#0f766e; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">
            ${hasFirebase ? "Continue with Google" : "Loading Google Sign-In..."}
          </button>
          <p style="margin:14px 0 0; color:${mutedCol}; font-size:11.5px; line-height:1.45;">
            You can link additional Admin Gmail accounts using a one-time setup code inside.
          </p>
        </div>
      `;
      document.getElementById("mc-admin-signin-btn").onclick = () => {
        if (!window.mcFirebase?.signInWithGoogle) {
          toast("Google sign-in is still loading. Try again in a moment.", true);
          return;
        }
        Promise.resolve(window.mcFirebase.signInWithGoogle()).catch((err) => {
          toast(err?.message || "Google sign-in failed", true);
        });
      };
      return;
    }

    if (!fb.isAdmin && fb.canClaimOwner) {
      view.innerHTML = `
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:18px; padding:24px; text-align:center; max-width:460px; margin:0 auto;">
          <h2 style="margin:0 0 8px; font-size:19px; font-weight:800;">👑 Activate Shop Owner</h2>
          <p style="margin:0 0 16px; color:${mutedCol}; font-size:13.5px; line-height:1.55;">
            Signed in as <strong>${esc(fb.user.email)}</strong>. Confirm to activate full Admin access.
          </p>
          <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
            <button type="button" id="mc-claim-owner-btn" style="min-height:44px; padding:10px 20px; border-radius:12px; border:none; background:#0f766e; color:#fff; font-weight:800; font-size:13.5px; cursor:pointer;">Activate Admin</button>
            <button type="button" id="mc-adm-switch-btn" style="min-height:44px; padding:10px 18px; border-radius:12px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; font-size:13.5px; cursor:pointer;">Switch Gmail</button>
          </div>
        </div>
      `;
      document.getElementById("mc-claim-owner-btn").onclick = async () => {
        const btn = document.getElementById("mc-claim-owner-btn");
        if (btn) btn.disabled = true;
        try {
          await window.mcFirebase?.claimShopOwnership?.();
          toast("✅ Admin access activated!");
        } catch (err) {
          toast(err?.message || "Could not activate owner access", true);
          if (btn) btn.disabled = false;
        }
      };
      document.getElementById("mc-adm-switch-btn").onclick = async () => {
        await window.mcFirebase?.signOut?.();
        await window.mcFirebase?.signInWithGoogle?.();
      };
      return;
    }

    if (!fb.isAdmin) {
      const pendingCode = fb.pendingInviteCode || "";
      view.innerHTML = `
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:18px; padding:24px 20px; max-width:460px; margin:0 auto;">
          <div style="text-align:center; margin-bottom:16px;">
            <h2 style="margin:0 0 6px; font-size:18px; font-weight:800;">🔑 One-Time Admin Setup</h2>
            <p style="margin:0; color:${mutedCol}; font-size:13px; line-height:1.5;">
              Signed in as <strong>${esc(fb.user.email)}</strong>.<br/>
              Enter the one-time setup code below to link this Gmail permanently as Admin.
            </p>
          </div>
          <form id="mc-redeem-code-form" style="display:flex; flex-direction:column; gap:10px; margin-bottom:14px;">
            <input type="text" id="mc-redeem-code-input" value="${esc(pendingCode)}" placeholder="Enter setup code (e.g. MC-ABCD-1234)" autocomplete="off"
              style="width:100%; padding:11px 13px; border-radius:12px; border:1.5px solid #0f766e; background:${subBg}; color:inherit; font-size:15px; font-weight:800; text-transform:uppercase; letter-spacing:0.06em; text-align:center; box-sizing:border-box;" />
            <button type="submit" id="mc-redeem-code-btn" style="min-height:44px; border-radius:12px; border:none; background:#0f766e; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">Activate Admin for This Gmail</button>
          </form>
          <div id="mc-redeem-err" style="display:none; padding:9px 11px; border-radius:10px; background:rgba(239,68,68,0.12); color:#dc2626; font-size:12px; font-weight:700; margin-bottom:12px; text-align:center;"></div>
          <div style="display:flex; gap:8px;">
            <button type="button" id="mc-adm-switch-btn2" style="flex:1; min-height:40px; padding:8px 14px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; font-size:12.5px; cursor:pointer;">Switch Gmail</button>
            <button type="button" id="mc-adm-signout-guest" style="flex:1; min-height:40px; padding:8px 14px; border-radius:10px; border:1px solid ${borderCol}; background:transparent; color:inherit; font-weight:700; font-size:12.5px; cursor:pointer;">Sign Out</button>
          </div>
        </div>
      `;
      document.getElementById("mc-redeem-code-form").onsubmit = async (e) => {
        e.preventDefault();
        const input = document.getElementById("mc-redeem-code-input");
        const btn = document.getElementById("mc-redeem-code-btn");
        const errEl = document.getElementById("mc-redeem-err");
        const code = (input?.value || "").trim().toUpperCase();
        errEl.style.display = "none";
        if (!code) {
          errEl.textContent = "Please enter the setup code.";
          errEl.style.display = "block";
          return;
        }
        btn.disabled = true;
        btn.textContent = "Verifying...";
        try {
          await window.mcFirebase?.redeemAdminInviteCode?.(code);
          toast("✅ This Gmail is now permanently linked as Admin!");
        } catch (err) {
          btn.disabled = false;
          btn.textContent = "Activate Admin for This Gmail";
          errEl.textContent = err?.message || "Invalid or expired setup code.";
          errEl.style.display = "block";
        }
      };
      document.getElementById("mc-adm-switch-btn2").onclick = async () => {
        await window.mcFirebase?.signOut?.();
        await window.mcFirebase?.signInWithGoogle?.();
      };
      document.getElementById("mc-adm-signout-guest").onclick = () => window.mcFirebase?.signOut?.();
      return;
    }

    const workers = fb.workers || [];
    const admins = fb.admins || [];
    const pendingOwnerEmails = fb.pendingOwnerEmails || [];
    const adminInvites = fb.adminInvites || [];

    const avatarPalette = ["#0f766e", "#1d4ed8", "#7c3aed", "#b45309", "#be123c", "#0369a1"];
    const nameFromEmail = (email) => {
      const local = String(email || "User").split("@")[0].replace(/[._-]+/g, " ").trim();
      return local ? local.replace(/\b\w/g, (m) => m.toUpperCase()) : "User";
    };
    const renderAvatar = (label, email, photoUrl, size = 38) => {
      const cleanLabel = String(label || nameFromEmail(email) || "U").trim();
      const initials = cleanLabel
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0] || "")
        .join("")
        .toUpperCase() || "U";
      const hash = Array.from(String(email || cleanLabel)).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const bg = avatarPalette[hash % avatarPalette.length];
      if (photoUrl) {
        return `<span title="${esc(email || cleanLabel)}" style="position:relative; display:inline-flex; align-items:center; justify-content:center; width:${size}px; height:${size}px; border-radius:50%; background:${bg}; color:#fff; font-weight:800; font-size:${Math.round(size * 0.38)}px; flex-shrink:0; overflow:hidden; border:2px solid ${cardBg}; box-shadow:0 1px 4px rgba(0,0,0,0.12);">
          <img src="${esc(photoUrl)}" alt="${esc(cleanLabel)}" referrerpolicy="no-referrer" style="width:100%; height:100%; object-fit:cover; display:block;" onerror="this.remove();" />
        </span>`;
      }
      return `<span title="${esc(email || cleanLabel)}" style="display:inline-flex; align-items:center; justify-content:center; width:${size}px; height:${size}px; border-radius:50%; background:${bg}; color:#fff; font-weight:800; font-size:${Math.round(size * 0.38)}px; flex-shrink:0; border:2px solid ${cardBg}; box-shadow:0 1px 4px rgba(0,0,0,0.12);">${esc(initials)}</span>`;
    };

    const currentAdminDoc = admins.find((a) => a.uid === fb.user.uid);
    const currentAdminName =
      (currentAdminDoc && currentAdminDoc.displayName && currentAdminDoc.displayName !== "Shop Owner" && currentAdminDoc.displayName !== "Shop Admin"
        ? currentAdminDoc.displayName
        : fb.user.displayName) || nameFromEmail(fb.user.email);

    view.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:12px; max-width:680px; margin:0 auto;">
        <!-- SIMPLE ADMIN HEADER -->
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:18px; padding:14px 16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; align-items:center; gap:11px; min-width:0;">
            ${renderAvatar(currentAdminName, fb.user.email, fb.user.photoURL, 42)}
            <div style="min-width:0;">
              <h2 style="margin:0; font-size:17px; font-weight:800; line-height:1.2;">${esc(currentAdminName)}</h2>
              <div style="font-size:12px; color:#059669; font-weight:700; margin-top:2px;">Admin</div>
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <button type="button" id="mc-adm-open-sections" style="min-height:40px; padding:8px 16px; border-radius:11px; border:none; background:#0f766e; color:#fff; font-weight:800; font-size:13px; cursor:pointer;">Open Sections</button>
            ${
              fb.previewWorkerId
                ? `<button type="button" id="mc-adm-exit-preview" style="min-height:40px; padding:8px 12px; border-radius:11px; border:none; background:#f59e0b; color:#fff; font-weight:700; font-size:12.5px; cursor:pointer;">Exit Preview</button>`
                : ""
            }
            <button type="button" id="mc-adm-signout" style="min-height:40px; padding:8px 12px; border-radius:11px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; font-size:12.5px; cursor:pointer;">Lock</button>
          </div>
        </div>

        <!-- LINKED ADMINS (AVATARS, NO LONG EMAIL WALL) -->
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:18px; padding:15px 16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <strong style="font-size:14.5px; font-weight:800;">Shop Admins (${admins.length || 1})</strong>
            <button type="button" id="mc-adm-toggle-add-admin" style="border:1px solid rgba(15,118,110,0.3); background:rgba(15,118,110,0.08); color:#0f766e; padding:5px 11px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">+ Add Admin</button>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            ${
              admins.length === 0
                ? `<div style="display:flex; align-items:center; gap:9px; padding:7px 12px 7px 7px; border-radius:999px; background:${subBg}; border:1px solid ${borderCol};">
                    ${renderAvatar(currentAdminName, fb.user.email, fb.user.photoURL, 32)}
                    <span style="font-size:13px; font-weight:700;">${esc(currentAdminName.split(" ")[0])} <span style="color:#059669;">(You)</span></span>
                  </div>`
                : admins
                    .map((a) => {
                      const isSelf = a.uid === fb.user.uid;
                      const label =
                        a.displayName && a.displayName !== "Shop Owner" && a.displayName !== "Shop Admin"
                          ? a.displayName
                          : isSelf
                          ? currentAdminName
                          : nameFromEmail(a.email);
                      const shortLabel = label.split(/\s+/)[0] || "Admin";
                      return `
                        <div title="${esc(a.email)}" style="display:inline-flex; align-items:center; gap:8px; padding:5px 11px 5px 5px; border-radius:999px; background:${subBg}; border:1px solid ${borderCol};">
                          ${renderAvatar(label, a.email, isSelf ? fb.user.photoURL : "", 32)}
                          <span style="font-size:12.5px; font-weight:700; white-space:nowrap;">${esc(shortLabel)}${isSelf ? ` <span style="color:#059669;">(You)</span>` : ""}</span>
                          ${
                            !isSelf
                              ? `<button type="button" class="mc-rm-admin-btn" data-uid="${esc(a.uid)}" title="Remove ${esc(a.email)}" style="border:none; background:rgba(220,38,38,0.1); color:#dc2626; width:22px; height:22px; border-radius:50%; font-weight:800; font-size:12px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; padding:0;">✕</button>`
                              : ""
                          }
                        </div>`;
                    })
                    .join("")
            }
          </div>

          <!-- COLLAPSIBLE ADD ADMIN / SETUP CODE DRAWER -->
          <details id="mc-adm-add-drawer" ${adminAddDrawerOpen ? "open" : ""} style="margin-top:12px;">
            <summary style="cursor:pointer; font-size:12px; font-weight:700; color:${mutedCol}; list-style:none;">Setup code &amp; pre-approved Gmail ▾</summary>
            <div style="margin-top:10px; display:flex; flex-direction:column; gap:10px;">
              <div style="padding:11px 12px; border-radius:12px; background:rgba(15,118,110,0.06); border:1px solid rgba(15,118,110,0.2);">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                  <strong style="font-size:12.5px; color:#0f766e;">1-Time Setup Code</strong>
                  <button type="button" id="mc-create-invite-btn" style="border:none; padding:6px 11px; border-radius:8px; background:#0f766e; color:#fff; font-weight:800; font-size:11.5px; cursor:pointer;">+ New Code</button>
                </div>
                ${
                  adminInvites.length === 0
                    ? `<div style="font-size:12px; color:${mutedCol};">Tap <strong>+ New Code</strong> to share on WhatsApp.</div>`
                    : `<div style="display:flex; flex-direction:column; gap:7px;">
                        ${adminInvites
                          .map((inv) => {
                            const used = Number(inv.usedCount || 0);
                            const max = Number(inv.maxUses || 2);
                            const done = !inv.active || used >= max;
                            const setupUrl = `${window.location.origin}${window.location.pathname}?admin_setup=${encodeURIComponent(inv.code)}`;
                            return `
                              <div style="padding:9px 10px; border-radius:10px; background:${cardBg}; border:1px solid ${borderCol}; display:flex; flex-direction:column; gap:6px;">
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                                  <span style="font-family:monospace; font-size:15px; font-weight:900; letter-spacing:0.05em;">${esc(inv.code)}</span>
                                  <span style="font-size:11px; font-weight:800; color:${done ? mutedCol : "#059669"};">${used}/${max} used</span>
                                </div>
                                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                  <button type="button" class="mc-inv-copy-code" data-code="${esc(inv.code)}" style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; padding:5px 9px; border-radius:7px; font-size:11.5px; font-weight:700; cursor:pointer;">Copy</button>
                                  <a href="https://wa.me/?text=${encodeURIComponent(`Mobile Clinic Admin Code: ${inv.code}\nOpen: ${setupUrl}`)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none; background:#16a34a; color:#fff; padding:5px 9px; border-radius:7px; font-size:11.5px; font-weight:800;">WhatsApp</a>
                                  <button type="button" class="mc-inv-copy-link" data-url="${esc(setupUrl)}" style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; padding:5px 9px; border-radius:7px; font-size:11.5px; font-weight:700; cursor:pointer;">Link</button>
                                  <button type="button" class="mc-inv-del" data-code="${esc(inv.code)}" style="border:none; background:transparent; color:#dc2626; padding:5px 7px; font-size:11.5px; font-weight:700; cursor:pointer; margin-left:auto;">Delete</button>
                                </div>
                              </div>
                            `;
                          })
                          .join("")}
                      </div>`
                }
              </div>

              <form id="mc-preapprove-form" style="display:flex; gap:7px; flex-wrap:wrap;">
                <input type="text" id="mc-preapprove-input" value="${esc(pendingOwnerEmails.join(", "))}" placeholder="Pre-approve Gmail (comma separated)"
                  style="flex:1; min-width:190px; padding:9px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-size:12.5px;" />
                <button type="submit" style="min-height:38px; padding:7px 13px; border-radius:10px; border:none; background:#1d4ed8; color:#fff; font-weight:700; font-size:12px; cursor:pointer;">Save</button>
              </form>
            </div>
          </details>
        </div>

        <!-- STAFF WORKERS (SIMPLE AVATAR CARDS, PERMISSIONS COLLAPSIBLE) -->
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:18px; padding:15px 16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <strong style="font-size:14.5px; font-weight:800;">Staff Workers (${workers.length})</strong>
            <button type="button" id="mc-adm-toggle-add-wrk" style="border:1px solid rgba(15,118,110,0.3); background:rgba(15,118,110,0.08); color:#0f766e; padding:5px 11px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">+ Add Staff</button>
          </div>

          <form id="mc-add-worker-form" style="display:${workers.length === 0 || addWorkerFormOpen ? "grid" : "none"}; margin-bottom:12px; padding:12px; border-radius:12px; background:${subBg}; border:1px solid ${borderCol}; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:8px;">
            <input type="text" id="wrk-name" required placeholder="Staff Name" />
            <input type="email" id="wrk-email" required placeholder="Staff Gmail" />
            <input type="tel" id="wrk-phone" maxlength="15" placeholder="Phone (optional)" />
            <button type="submit" style="min-height:40px; border-radius:10px; border:none; background:#0f766e; color:#fff; font-weight:700; cursor:pointer;">Save Staff</button>
          </form>

          ${
            workers.length === 0
              ? `<div style="padding:14px; text-align:center; color:${mutedCol}; border:1px dashed ${borderCol}; border-radius:12px; font-size:12.5px;">No staff added yet.</div>`
              : `<div style="display:flex; flex-direction:column; gap:9px;">
                  ${workers
                    .map((w) => {
                      const locked = Boolean(w.locked);
                      const perms = { ...(window.mcFirebase?.DEFAULT_WORKER_PERMISSIONS || {}), ...(w.permissions || {}) };
                      return `
                        <div class="mc-worker-card" data-wid="${esc(w.id)}" style="padding:11px 12px; border-radius:13px; border:1px solid ${locked ? "rgba(239,68,68,0.45)" : borderCol}; background:${subBg};">
                          <div style="display:flex; justify-content:space-between; align-items:center; gap:9px; flex-wrap:wrap;">
                            <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                              ${renderAvatar(w.name, w.email, "", 38)}
                              <div style="min-width:0;">
                                <div style="font-size:14.5px; font-weight:800; line-height:1.2;">${esc(w.name)}</div>
                                <div style="font-size:11.5px; font-weight:700; color:${locked ? "#dc2626" : "#059669"}; margin-top:2px;">
                                  ${locked ? "● Locked" : "● Active"}${w.phone ? ` · <span style="color:${mutedCol}; font-weight:600;">${esc(w.phone)}</span>` : ""}
                                </div>
                              </div>
                            </div>
                            <div style="display:flex; gap:6px; flex-shrink:0;">
                              <button type="button" class="mc-wrk-preview-btn" data-wid="${esc(w.id)}" style="min-height:36px; padding:5px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:12px; font-weight:700; cursor:pointer;">View</button>
                              <button type="button" class="mc-wrk-lock-btn" data-wid="${esc(w.id)}" data-locked="${locked ? "1" : "0"}" style="min-height:36px; padding:5px 12px; border-radius:9px; border:none; background:${locked ? "#059669" : "#dc2626"}; color:#fff; font-size:12px; font-weight:800; cursor:pointer;">${locked ? "Unlock" : "Lock"}</button>
                            </div>
                          </div>

                          <details class="mc-wrk-details" data-wid="${esc(w.id)}" ${openWorkerDetailIds.has(String(w.id)) ? "open" : ""} style="margin-top:9px; border-top:1px solid ${borderCol}; padding-top:7px;">
                            <summary style="cursor:pointer; font-size:12px; font-weight:700; color:${mutedCol}; list-style:none; display:flex; justify-content:space-between; align-items:center;">
                              <span>Access &amp; Settings</span>
                              <span>▾</span>
                            </summary>
                            <div style="margin-top:8px; display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:6px;">
                              ${PERMISSION_META.map(
                                (pm) => `
                                <label style="display:flex; align-items:center; gap:7px; padding:7px 9px; border-radius:9px; background:${cardBg}; border:1px solid ${borderCol}; font-size:12px; font-weight:600; cursor:pointer;">
                                  <input type="checkbox" class="mc-wrk-perm-chk" data-wid="${esc(w.id)}" data-perm="${pm.key}" ${perms[pm.key] ? "checked" : ""} style="width:15px; height:15px; accent-color:#0f766e;" />
                                  <span>${pm.label}</span>
                                </label>`
                              ).join("")}
                            </div>
                            <div style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                              <span style="font-size:11.5px; color:${mutedCol}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(w.email)}</span>
                              <button type="button" class="mc-wrk-del-btn" data-wid="${esc(w.id)}" style="border:none; background:transparent; color:#dc2626; font-size:12px; font-weight:700; cursor:pointer; flex-shrink:0;">Remove Staff</button>
                            </div>
                          </details>
                        </div>`;
                    })
                    .join("")}
                </div>`
          }
        </div>
      </div>
    `;

    document.getElementById("mc-adm-add-drawer")?.addEventListener("toggle", (e) => {
      adminAddDrawerOpen = Boolean(e.currentTarget.open);
    });
    view.querySelectorAll("details.mc-wrk-details[data-wid]").forEach((det) => {
      det.addEventListener("toggle", () => {
        const wid = String(det.dataset.wid || "");
        if (!wid) return;
        if (det.open) openWorkerDetailIds.add(wid);
        else openWorkerDetailIds.delete(wid);
      });
    });

    document.getElementById("mc-adm-toggle-add-admin")?.addEventListener("click", () => {
      const dr = document.getElementById("mc-adm-add-drawer");
      if (dr) {
        dr.open = !dr.open;
        adminAddDrawerOpen = dr.open;
      }
    });
    document.getElementById("mc-adm-toggle-add-wrk")?.addEventListener("click", () => {
      const wf = document.getElementById("mc-add-worker-form");
      if (wf) {
        const willOpen = wf.style.display === "none";
        wf.style.display = willOpen ? "grid" : "none";
        addWorkerFormOpen = willOpen;
      }
    });

    const openSecBtn = document.getElementById("mc-adm-open-sections");
    if (openSecBtn) {
      openSecBtn.onclick = () => {
        if (typeof window.mcOpenSectionsHub === "function") window.mcOpenSectionsHub(true);
      };
    }
    const exitPrevBtn = document.getElementById("mc-adm-exit-preview");
    if (exitPrevBtn) {
      exitPrevBtn.onclick = () => window.mcFirebase?.setPreviewWorker?.(null);
    }
    document.getElementById("mc-adm-signout").onclick = () => {
      if (typeof window.lockMobileClinicNow === "function") {
        window.lockMobileClinicNow();
      } else {
        window.mcFirebase?.signOut?.();
      }
    };

    document.getElementById("mc-create-invite-btn")?.addEventListener("click", async () => {
      try {
        const res = await window.mcFirebase?.createAdminInviteCode?.(2, "Admin 2 Gmail Accounts");
        if (res?.code) {
          try { await navigator.clipboard.writeText(res.code); } catch {}
          toast(`✅ Setup code ${res.code} created & copied!`);
        }
      } catch (err) {
        toast(err?.message || "Could not create setup code", true);
      }
    });

    view.querySelectorAll(".mc-inv-copy-code").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.code);
          toast(`📋 Copied code: ${btn.dataset.code}`);
        } catch {
          toast(btn.dataset.code);
        }
      };
    });

    view.querySelectorAll(".mc-inv-copy-link").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.url);
          toast("🔗 Setup link copied!");
        } catch {
          toast("Could not copy link", true);
        }
      };
    });

    view.querySelectorAll(".mc-inv-del").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await window.mcFirebase?.revokeAdminInvite?.(btn.dataset.code);
          toast("Setup code removed.");
        } catch (err) {
          toast(err?.message || "Could not delete code", true);
        }
      };
    });

    document.getElementById("mc-preapprove-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const raw = document.getElementById("mc-preapprove-input")?.value || "";
      const list = raw
        .split(/[\s,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      try {
        const saved = await window.mcFirebase?.savePreapprovedAdminEmails?.(list);
        toast(
          saved && saved.length
            ? `✅ Saved ${saved.length} pre-approved Gmail(s)!`
            : "Pre-approved Gmail list cleared."
        );
      } catch (err) {
        toast(err?.message || "Could not save Gmail list", true);
      }
    });

    view.querySelectorAll(".mc-rm-admin-btn").forEach((btn) => {
      btn.onclick = async () => {
        const ok =
          typeof window.mcConfirmAction === "function"
            ? await window.mcConfirmAction("Remove this admin Gmail account?")
            : confirm("Remove admin account?");
        if (!ok) return;
        try {
          await window.mcFirebase?.removeAdminMember?.(btn.dataset.uid);
          toast("Admin account removed.");
        } catch (err) {
          toast(err?.message || "Could not remove admin", true);
        }
      };
    });

    document.getElementById("mc-add-worker-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!window.mcFirebase?.addOrUpdateWorker) {
        toast("Cloud sync is not connected in this build.", true);
        return;
      }
      const name = document.getElementById("wrk-name").value.trim();
      const email = document.getElementById("wrk-email").value.trim().toLowerCase();
      const phone = document.getElementById("wrk-phone").value.trim();
      if (!name || !email) return;
      try {
        await window.mcFirebase.addOrUpdateWorker({ name, email, phone });
        toast(`Worker "${name}" added!`);
        document.getElementById("mc-add-worker-form").reset();
      } catch (err) {
        toast(err?.message || "Failed to add worker", true);
      }
    });

    view.querySelectorAll(".mc-wrk-lock-btn").forEach((btn) => {
      btn.onclick = async () => {
        if (!window.mcFirebase?.setWorkerLock) {
          toast("Cloud sync is not connected in this build.", true);
          return;
        }
        const wid = btn.dataset.wid;
        const currentlyLocked = btn.dataset.locked === "1";
        try {
          await window.mcFirebase.setWorkerLock(
            wid,
            !currentlyLocked,
            !currentlyLocked ? "App locked by Shop Admin." : ""
          );
          toast(!currentlyLocked ? "🔒 Worker app locked!" : "🔓 Worker app unlocked!");
        } catch (err) {
          toast(err?.message || "Could not update lock state", true);
        }
      };
    });

    view.querySelectorAll(".mc-wrk-preview-btn").forEach((btn) => {
      btn.onclick = () => {
        window.mcFirebase?.setPreviewWorker?.(btn.dataset.wid);
        if (typeof window.mcOpenSectionsHub === "function") {
          window.mcOpenSectionsHub(true);
        } else if (typeof window.switchIsolatedWorkspace === "function") {
          window.switchIsolatedWorkspace("stock");
        }
      };
    });

    view.querySelectorAll(".mc-wrk-del-btn").forEach((btn) => {
      btn.onclick = async () => {
        if (!window.mcFirebase?.deleteWorker) {
          toast("Cloud sync is not connected in this build.", true);
          return;
        }
        const wid = btn.dataset.wid;
        const ok =
          typeof window.mcConfirmAction === "function"
            ? await window.mcConfirmAction("Remove this worker and revoke their access?")
            : confirm("Remove worker?");
        if (!ok) return;
        try {
          await window.mcFirebase.deleteWorker(wid);
          toast("Worker removed.");
        } catch (err) {
          toast(err?.message || "Failed to remove worker", true);
        }
      };
    });

    view.querySelectorAll(".mc-wrk-perm-chk").forEach((chk) => {
      chk.onchange = async () => {
        if (!window.mcFirebase?.updateWorkerPermissions) {
          toast("Cloud sync is not connected in this build.", true);
          chk.checked = !chk.checked;
          return;
        }
        const wid = chk.dataset.wid;
        const w = workers.find((item) => item.id === wid);
        if (!w) return;
        // Keep this worker's Access & Settings open while Firestore re-renders
        openWorkerDetailIds.add(String(wid));
        const prevPerms = { ...(w.permissions || {}) };
        const nextPerms = { ...(window.mcFirebase?.DEFAULT_WORKER_PERMISSIONS || {}), ...prevPerms };
        nextPerms[chk.dataset.perm] = chk.checked;
        if (chk.dataset.perm === "sectionKhata") {
          nextPerms.khata = chk.checked;
        }
        // Optimistic local update so rapid multi-checkbox clicks never overwrite each other
        w.permissions = nextPerms;
        try {
          await window.mcFirebase.updateWorkerPermissions(wid, nextPerms);
          toast("Permissions updated");
        } catch (err) {
          w.permissions = prevPerms;
          toast(err?.message || "Permission update failed", true);
          chk.checked = !chk.checked;
        }
      };
    });

    if (prevScrollY > 0) {
      requestAnimationFrame(() => window.scrollTo(0, prevScrollY));
    }
  }

  // =========================================================
  // 3. PAYMENT APP RECEIPT PARSER & UPI DEEP-LINK IMPORTER
  // =========================================================
  const NON_UPI_EMAIL_DOMAINS = new Set([
    "gmail.com", "googlemail.com", "yahoo.com", "yahoo.in", "ymail.com",
    "outlook.com", "hotmail.com", "live.com", "icloud.com", "me.com",
    "protonmail.com", "proton.me", "aol.com", "rediffmail.com", "example.com"
  ]);
  const KNOWN_UPI_HANDLES = new Set([
    "okaxis", "okhdfcbank", "okicici", "oksbi", "ybl", "ibl", "axl",
    "paytm", "upi", "apl", "fbl", "sbi", "hdfcbank", "icici", "kotak",
    "idfcbank", "pnb", "barodampay", "federal", "indus", "rbl", "yesbank",
    "airtel", "airtelpaymentsbank", "jio", "slice", "cred", "jupiter",
    "freecharge", "mobikwik", "postbank", "naviaxis", "ptyes", "ptaxis",
    "ptsbi", "pthdfc", "waicici", "wahdfcbank", "wasbi", "waaxis", "citi",
    "hsbc", "dbs", "boi", "cnrb", "unionbank", "axisbank", "axisb", "kbl",
    "indianbank", "allbank", "mahb", "uco", "sc", "sib", "tmb", "kvb",
    "bandhan", "equitas", "aubank", "fi", "niyo", "fam", "fampay", "pingpay"
  ]);

  function extractUpiIdFromText(rawText) {
    const txt = String(rawText || "").trim();
    if (!txt) return "";

    // Check upi://pay?pa=... URI first
    if (/upi:\/\//i.test(txt)) {
      try {
        const uriMatch = txt.match(/upi:\/\/pay\?[^\s"'<>]+/i);
        if (uriMatch) {
          const url = new URL(uriMatch[0]);
          const pa = (url.searchParams.get("pa") || "").trim();
          if (pa && pa.includes("@")) return pa.toLowerCase();
        }
      } catch {}
      const paMatch = txt.match(/[?&]pa=([^&\s"'<>]+)/i);
      if (paMatch && paMatch[1]) {
        const decoded = decodeURIComponent(paMatch[1]).trim();
        if (decoded.includes("@")) return decoded.toLowerCase();
      }
    }

    // OCR sometimes inserts spaces around '@' — normalize lightly before scanning
    const normalized = txt.replace(/\s*@\s*/g, "@");
    const candidates = normalized.match(/[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z][a-zA-Z0-9]{1,30}/g) || [];
    let fallback = "";
    for (const raw of candidates) {
      const clean = raw.replace(/[.,;:]+$/, "").toLowerCase();
      const parts = clean.split("@");
      if (parts.length !== 2) continue;
      const handle = parts[1];
      if (NON_UPI_EMAIL_DOMAINS.has(handle)) continue;
      if (handle.includes(".")) continue; // UPI handles have no dots
      if (KNOWN_UPI_HANDLES.has(handle)) return clean;
      if (!fallback && handle.length >= 2 && handle.length <= 20) fallback = clean;
    }
    return fallback;
  }

  function parseUpiUri(uriText) {
    const txt = String(uriText || "").trim();
    if (!txt) return null;
    if (/^upi:\/\//i.test(txt) || /[?&]pa=/i.test(txt)) {
      try {
        const normalizedUri = /^upi:\/\//i.test(txt) ? txt : `upi://pay?${txt.replace(/^\?/, "")}`;
        const url = new URL(normalizedUri);
        const pa = (url.searchParams.get("pa") || "").trim();
        const pn = (url.searchParams.get("pn") || "").trim();
        const amRaw = parseFloat(url.searchParams.get("am") || "0");
        const tr = (url.searchParams.get("tr") || url.searchParams.get("tid") || "").trim();
        const tn = (url.searchParams.get("tn") || "").trim();
        if (pa && pa.includes("@")) {
          return {
            upiId: pa.toLowerCase(),
            partyName: pn,
            amount: Number.isFinite(amRaw) && amRaw > 0 ? amRaw : 0,
            upiRef: tr,
            appSource: "UPI",
            suggestedType: "purchase",
            rawSummary: tn || `QR UPI: ${pa}`,
            fromQr: true,
          };
        }
      } catch {}
    }
    const directVpa = extractUpiIdFromText(txt);
    if (directVpa && txt.length < 120) {
      return {
        upiId: directVpa,
        partyName: "",
        amount: 0,
        upiRef: "",
        appSource: "UPI",
        suggestedType: "purchase",
        rawSummary: `QR UPI: ${directVpa}`,
        fromQr: true,
      };
    }
    return null;
  }

  function parsePaymentAppReceiptText(rawText) {
    const txt = String(rawText || "").replace(/\s+/g, " ").trim();
    if (!txt) return null;

    // Detect payment app source
    let appSource = "UPI";
    if (/phonepe/i.test(txt)) appSource = "PhonePe";
    else if (/google\s*pay|gpay|tez/i.test(txt)) appSource = "GPay";
    else if (/paytm/i.test(txt)) appSource = "Paytm";
    else if (/bhim/i.test(txt)) appSource = "BHIM UPI";

    // Extract UPI ID (VPA)
    const upiId = extractUpiIdFromText(txt);

    // Extract Amount (Rs. / INR / ₹)
    let amount = 0;
    const amtMatches = [
      txt.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i),
      txt.match(/paid\s+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i),
      txt.match(/debited\s+(?:by|for|with)?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i),
      txt.match(/received\s+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i),
      txt.match(/sent\s+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i),
    ];
    for (const m of amtMatches) {
      if (m && m[1]) {
        const val = parseFloat(m[1].replace(/,/g, ""));
        if (Number.isFinite(val) && val > 0) {
          amount = val;
          break;
        }
      }
    }

    // Extract 12-digit UPI Ref / UTR
    let upiRef = "";
    const refMatch =
      txt.match(/(?:utr|upi\s*ref(?:\s*no\.?)?|txn\s*id|transaction\s*id|ref\s*(?:no\.?|id)?)\s*[:#\-]?\s*([A-Z0-9]{8,24})/i) ||
      txt.match(/\b(\d{12})\b/);
    if (refMatch && refMatch[1]) {
      upiRef = refMatch[1].trim();
    }

    // Extract Payee / Saler name ("Paid to X", "Sent to X", "To: X", "From X")
    let partyName = "";
    const partyMatch =
      txt.match(/(?:paid\s+to|sent\s+to|transferred\s+to|to)\s+([A-Za-z][A-Za-z0-9\s&.'-]{1,42}?)(?=\s+(?:on|via|using|upi|ref|utr|txnid|at|for|rs|inr|₹|\d{2}[\/\-]|$))/i) ||
      txt.match(/(?:from|by)\s+([A-Za-z][A-Za-z0-9\s&.'-]{1,42}?)(?=\s+(?:on|via|upi|ref|at|rs|inr|₹|$))/i);
    if (partyMatch && partyMatch[1]) {
      partyName = partyMatch[1].trim();
    }

    // Detect if received (sale) or paid (purchase)
    const suggestedType = /(?:received\s+from|credited\s+to\s+your)/i.test(txt) ? "sale" : "purchase";

    return {
      upiId,
      amount,
      upiRef,
      appSource,
      partyName,
      suggestedType,
      rawSummary: txt.slice(0, 240),
    };
  }

  async function scanPaymentImageForUpiAndReceipt(file, onProgress) {
    let qrParsed = null;
    // 1. Try QR decode first (instant for seller QR & payment screenshots containing a QR)
    if (window.Html5Qrcode) {
      let tempId = "reader-hidden-temp";
      let tempEl = document.getElementById(tempId);
      if (!tempEl) {
        tempEl = document.createElement("div");
        tempEl.id = tempId;
        tempEl.style.cssText = "position:fixed; left:-9999px; width:300px; height:300px;";
        document.body.appendChild(tempEl);
      }
      let qrScanner = null;
      try {
        if (onProgress) onProgress("Checking image for QR code...");
        qrScanner = new window.Html5Qrcode(tempId, false);
        const decoded = await qrScanner.scanFile(file, false);
        if (decoded) qrParsed = parseUpiUri(decoded);
      } catch {
        // Not a QR image — fall through to OCR
      } finally {
        if (qrScanner) {
          try { qrScanner.clear(); } catch {}
        }
      }
    }

    // If QR already gave UPI ID (and we just need to pay, or it also has amount/ref),
    // only run OCR if we're missing amount/ref from a receipt.
    let ocrText = "";
    let ocrParsed = null;
    const needsOcr = !qrParsed || (!qrParsed.amount && !qrParsed.upiRef);
    if (needsOcr && window.Tesseract) {
      try {
        if (onProgress) onProgress(qrParsed ? "QR found! Reading amount & details..." : "Reading screenshot for UPI ID & amount...");
        const { data } = await window.Tesseract.recognize(file, "eng");
        ocrText = data?.text || "";
        ocrParsed = parsePaymentAppReceiptText(ocrText);
      } catch {}
    }

    const merged = {
      upiId: qrParsed?.upiId || ocrParsed?.upiId || "",
      amount: qrParsed?.amount || ocrParsed?.amount || 0,
      upiRef: qrParsed?.upiRef || ocrParsed?.upiRef || "",
      partyName: qrParsed?.partyName || ocrParsed?.partyName || "",
      appSource: (ocrParsed?.appSource && ocrParsed.appSource !== "UPI") ? ocrParsed.appSource : (qrParsed?.appSource || ocrParsed?.appSource || "UPI"),
      suggestedType: ocrParsed?.suggestedType || qrParsed?.suggestedType || "purchase",
      rawSummary: ocrParsed?.rawSummary || qrParsed?.rawSummary || "",
      fromQr: Boolean(qrParsed?.fromQr),
    };
    return { parsed: merged, ocrText, hasScanner: Boolean(window.Html5Qrcode || window.Tesseract) };
  }

  window.mcOpenPaymentAppImportModal = function (preloadedFile) {
    const old = document.getElementById("mc-pay-import-modal");
    if (old) old.remove();
    const dark = isDark();
    const cardBg = dark ? "#111827" : "#ffffff";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const borderCol = dark ? "#1f2937" : "#e2e8f0";
    const mutedCol = dark ? "#94a3b8" : "#64748b";
    const textCol = dark ? "#f8fafc" : "#0f172a";

    const currentParty = document.getElementById("bill-party-name")?.value?.trim() || "";
    const savedUpiMap = getSalerUpiMap();
    const savedUpi = currentParty ? savedUpiMap[currentParty.toLowerCase()] || "" : "";
    const currentTotal = draftLineItems.reduce(
      (s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0),
      0
    );

    let lastParsed = null;

    const modal = document.createElement("div");
    modal.id = "mc-pay-import-modal";
    modal.style.cssText =
      "position:fixed; inset:0; z-index:10140; display:flex; align-items:flex-start; justify-content:center; background:rgba(15,23,42,0.56); backdrop-filter:blur(5px); padding:max(18px, 6vh) 12px 18px; overflow-y:auto;";
    modal.innerHTML = `
      <div role="dialog" aria-modal="true" aria-label="UPI Payment and Auto-Fill"
        style="max-width:440px; width:100%; max-height:88vh; overflow-y:auto; background:${cardBg}; color:${textCol}; border-radius:18px; padding:18px; border:1px solid ${borderCol}; box-shadow:0 20px 50px rgba(0,0,0,0.28);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0; font-size:17.5px; font-weight:700; letter-spacing:-0.015em;">UPI Payment &amp; Auto-Fill</h3>
            <div style="margin-top:3px; font-size:12.5px; color:${mutedCol}; line-height:1.4;">
              Upload a seller QR or payment screenshot to read the UPI ID, amount &amp; Ref.
            </div>
          </div>
          <button type="button" id="mc-pay-close-btn" aria-label="Close"
            style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; width:34px; height:34px; border-radius:9px; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <label for="mc-pay-screenshot-input"
          style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; width:100%; min-height:88px; padding:14px 12px; border-radius:12px; border:1.5px dashed ${dark ? "#334155" : "#94a3b8"}; background:${subBg}; color:${textCol}; text-align:center; cursor:pointer; margin-bottom:10px; box-sizing:border-box;">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f766e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          <span style="font-size:13.5px; font-weight:700; color:#0f766e;">Upload screenshot or QR image</span>
          <span style="font-size:11.5px; color:${mutedCol};">PhonePe, GPay, Paytm, or shop QR · paste or share directly</span>
          <input type="file" id="mc-pay-screenshot-input" accept="image/*" style="display:none;" />
        </label>

        <div id="mc-pay-ocr-status" style="display:none; font-size:12.5px; font-weight:600; line-height:1.4; padding:9px 11px; border-radius:10px; margin-bottom:12px;"></div>

        <div style="display:grid; grid-template-columns:1.45fr 1fr; gap:10px; margin-bottom:12px;">
          <div style="min-width:0;">
            <label for="mc-upi-vpa" style="display:block; font-size:11.5px; font-weight:600; color:${mutedCol}; margin-bottom:4px;">Saler UPI ID</label>
            <input type="text" id="mc-upi-vpa" value="${esc(savedUpi)}" placeholder="name@upi" autocomplete="off"
              style="width:100%; min-width:0; box-sizing:border-box; min-height:42px; padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:13.5px;" />
          </div>
          <div style="min-width:0;">
            <label for="mc-upi-amt" style="display:block; font-size:11.5px; font-weight:600; color:${mutedCol}; margin-bottom:4px;">Amount (₹)</label>
            <input type="number" id="mc-upi-amt" value="${currentTotal > 0 ? currentTotal : ""}" placeholder="0" min="1" inputmode="decimal"
              style="width:100%; min-width:0; box-sizing:border-box; min-height:42px; padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:13.5px;" />
          </div>
        </div>

        <div id="mc-pay-found-meta" style="display:none; font-size:12px; color:${mutedCol}; padding:8px 0 10px; border-top:1px solid ${borderCol}; margin-bottom:4px;"></div>

        <div style="display:flex; gap:8px; margin-bottom:12px;">
          <button type="button" id="mc-launch-upi-btn"
            style="flex:1.25; min-height:44px; border:none; border-radius:10px; background:#0f766e; color:#fff; font-weight:700; font-size:13.5px; cursor:pointer;">
            Open UPI App to Pay
          </button>
          <button type="button" id="mc-pay-apply-btn"
            style="flex:1; min-height:44px; border:1px solid ${borderCol}; border-radius:10px; background:${subBg}; color:${textCol}; font-weight:600; font-size:13px; cursor:pointer; display:none;">
            Apply to Bill
          </button>
        </div>

        <details id="mc-pay-sms-details" style="border-top:1px solid ${borderCol}; padding-top:10px;">
          <summary style="font-size:12.5px; font-weight:600; color:${mutedCol}; cursor:pointer; list-style:none;">
            Paste SMS or receipt text instead
          </summary>
          <div style="margin-top:8px;">
            <textarea id="mc-pay-sms-text" rows="3" placeholder="e.g. Paid Rs.4500 to Durgaji Ateli (shop@okaxis) UTR 435189123456"
              style="width:100%; box-sizing:border-box; padding:10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-size:12.5px; margin-bottom:8px;"></textarea>
            <button type="button" id="mc-pay-parse-btn"
              style="width:100%; min-height:40px; border:1px solid ${borderCol}; border-radius:10px; background:${cardBg}; color:${textCol}; font-weight:600; font-size:13px; cursor:pointer;">
              Read text &amp; auto-fill
            </button>
          </div>
        </details>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });
    document.getElementById("mc-pay-close-btn").onclick = () => modal.remove();

    const statusEl = document.getElementById("mc-pay-ocr-status");
    const foundMetaEl = document.getElementById("mc-pay-found-meta");
    const vpaInput = document.getElementById("mc-upi-vpa");
    const amtInput = document.getElementById("mc-upi-amt");
    const applyBtn = document.getElementById("mc-pay-apply-btn");

    const setStatus = (msg, tone) => {
      statusEl.style.display = msg ? "block" : "none";
      statusEl.textContent = msg;
      if (tone === "ok") {
        statusEl.style.background = dark ? "rgba(16,185,129,0.16)" : "#ecfdf5";
        statusEl.style.color = dark ? "#6ee7b7" : "#047857";
      } else if (tone === "err") {
        statusEl.style.background = dark ? "rgba(239,68,68,0.16)" : "#fef2f2";
        statusEl.style.color = dark ? "#fca5a5" : "#b91c1c";
      } else {
        statusEl.style.background = subBg;
        statusEl.style.color = mutedCol;
      }
    };

    const showParsedPreview = (parsed) => {
      if (!parsed) return;
      lastParsed = parsed;
      if (parsed.upiId) {
        vpaInput.value = parsed.upiId;
        if (parsed.partyName || currentParty) {
          saveSalerUpiId(parsed.partyName || currentParty, parsed.upiId);
        }
      }
      if (parsed.amount > 0) {
        amtInput.value = String(parsed.amount);
      }
      const bits = [];
      if (parsed.upiId) bits.push(`UPI: ${parsed.upiId}`);
      if (parsed.amount > 0) bits.push(fmtInr(parsed.amount));
      if (parsed.partyName) bits.push(parsed.partyName);
      if (parsed.upiRef) bits.push(`Ref ${parsed.upiRef}`);

      if (bits.length) {
        setStatus(`Found — ${bits.join(" · ")}`, "ok");
        foundMetaEl.style.display = "block";
        foundMetaEl.textContent = parsed.fromQr
          ? "Scanned directly from QR code. Tap Open UPI App to pay or Apply to Bill."
          : "Extracted from screenshot. Check values below, then tap Open UPI App or Apply to Bill.";
        applyBtn.style.display = "block";
      } else {
        setStatus("Could not find a UPI ID or amount in that image. Try pasting the SMS text below.", "err");
        document.getElementById("mc-pay-sms-details").open = true;
      }
    };

    const applyParsedToBill = (parsed) => {
      const effective = parsed || {
        upiId: vpaInput.value.trim(),
        amount: Number(amtInput.value || 0),
        upiRef: "",
        appSource: "UPI",
        partyName: "",
        suggestedType: "purchase",
        rawSummary: "",
      };
      if (!effective.amount && !effective.upiRef && !effective.partyName && !effective.upiId) {
        toast("Scan a screenshot or enter a UPI ID / amount first.", true);
        return;
      }
      if (effective.suggestedType) {
        activeBillMode = effective.suggestedType;
      }
      if (effective.upiId && (effective.partyName || currentParty)) {
        saveSalerUpiId(effective.partyName || currentParty, effective.upiId);
      }
      if (effective.amount > 0) {
        if (draftLineItems.length === 1 && !draftLineItems[0].name && !draftLineItems[0].rate) {
          draftLineItems[0] = {
            name: `${effective.appSource || "UPI"} Purchase Stock`,
            qty: 1,
            rate: effective.amount,
          };
        } else {
          draftLineItems.push({
            name: `${effective.appSource || "UPI"} Payment Item`,
            qty: 1,
            rate: effective.amount,
          });
        }
      }
      modal.remove();
      billBuilderOpen = true;
      renderBillsWorkspace({
        partyName: effective.partyName || undefined,
        paymentMethod: ["GPay", "PhonePe", "Paytm"].includes(effective.appSource) ? effective.appSource : "UPI",
        upiRef: effective.upiRef || "",
        paymentAppSource: effective.appSource || "UPI",
        notes: effective.upiId
          ? `UPI ID: ${effective.upiId}${effective.rawSummary && !effective.fromQr ? ` · ${effective.rawSummary}` : ""}`
          : (effective.rawSummary ? `Imported from ${effective.appSource}: ${effective.rawSummary}` : ""),
      });
      toast(`Applied ${effective.upiId || (effective.amount ? fmtInr(effective.amount) : "payment details")} to bill.`);
    };

    const handleImageFile = async (file) => {
      if (!file) return;
      setStatus("Scanning image...", "info");
      const { parsed, ocrText, hasScanner } = await scanPaymentImageForUpiAndReceipt(file, (msg) => setStatus(msg, "info"));
      if (ocrText) {
        const ta = document.getElementById("mc-pay-sms-text");
        if (ta) ta.value = ocrText;
      }
      if (!hasScanner) {
        setStatus("Scanner unavailable offline. Enter the UPI ID or paste SMS text below.", "err");
        document.getElementById("mc-pay-sms-details").open = true;
        return;
      }
      showParsedPreview(parsed);
    };

    document.getElementById("mc-pay-screenshot-input").onchange = (e) => {
      handleImageFile(e.target.files?.[0]);
    };

    // Support direct paste of a screenshot (Ctrl+V / clipboard paste) while modal is open
    const pasteHandler = (e) => {
      if (!document.getElementById("mc-pay-import-modal")) {
        document.removeEventListener("paste", pasteHandler);
        return;
      }
      const items = e.clipboardData?.items || [];
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) {
            e.preventDefault();
            handleImageFile(f);
            return;
          }
        }
      }
    };
    document.addEventListener("paste", pasteHandler);

    document.getElementById("mc-pay-parse-btn").onclick = () => {
      const text = document.getElementById("mc-pay-sms-text").value;
      const parsed = parsePaymentAppReceiptText(text);
      if (!parsed || (!parsed.upiId && !parsed.amount && !parsed.upiRef && !parsed.partyName)) {
        setStatus("Could not detect a UPI ID, amount, or Ref in that text.", "err");
        return;
      }
      showParsedPreview(parsed);
    };

    applyBtn.onclick = () => applyParsedToBill(lastParsed);

    document.getElementById("mc-launch-upi-btn").onclick = () => {
      const vpa = vpaInput.value.trim();
      const amt = Number(amtInput.value || 0);
      const party = lastParsed?.partyName || currentParty || "Supplier";
      if (!vpa || !vpa.includes("@")) {
        toast("Enter a valid UPI ID (e.g. name@upi) or upload a screenshot.", true);
        vpaInput.focus();
        return;
      }
      if (party && party !== "Supplier") saveSalerUpiId(party, vpa);
      const params = new URLSearchParams({
        pa: vpa,
        pn: party,
        tn: "Mobile Clinic Bill",
        cu: "INR",
      });
      if (amt > 0) params.set("am", String(amt));
      const a = document.createElement("a");
      a.href = `upi://pay?${params.toString()}`;
      a.click();

      const pmSel = document.getElementById("bill-pay-method");
      if (pmSel) pmSel.value = "UPI";
      const notesEl = document.getElementById("bill-notes");
      if (notesEl && !notesEl.value) notesEl.value = `Paid to UPI ID: ${vpa}`;
      toast("UPI app opened. Save the UTR / Ref # after payment.");
    };

    if (typeof Blob !== "undefined" && preloadedFile instanceof Blob) {
      handleImageFile(preloadedFile);
    }
  };
  // =========================================================
  // 4. PURCHASE & SALE BILLS WORKSPACE
  // =========================================================
  function parseTxTimestamp(tx) {
    let dayMs = 0;
    const raw = String(tx?.txDate || "").trim();
    const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    const ymd = raw.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (dmy) {
      dayMs = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])).getTime();
    } else if (ymd) {
      dayMs = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])).getTime();
    }
    let timeMs = 0;
    const ca = tx?.createdAt;
    if (ca && typeof ca.toMillis === "function") timeMs = ca.toMillis();
    else if (ca && typeof ca.seconds === "number") timeMs = ca.seconds * 1000;
    else if (typeof ca === "number") timeMs = ca;
    else if (typeof tx?.id === "string" && /^tx_\d+/.test(tx.id)) {
      const num = Number(tx.id.replace(/^tx_/, "").slice(0, 13));
      if (Number.isFinite(num) && num > 1000000000000) timeMs = num;
    }
    if (dayMs > 0) {
      const intraDay = timeMs > 0 ? (timeMs % 86400000) : 0;
      return dayMs + intraDay;
    }
    return timeMs || 0;
  }

  function normalizeDateToDmy(val) {
    const s = String(val || "").trim();
    const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) {
      return `${String(ymd[3]).padStart(2, "0")}/${String(ymd[2]).padStart(2, "0")}/${ymd[1]}`;
    }
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      return `${String(dmy[1]).padStart(2, "0")}/${String(dmy[2]).padStart(2, "0")}/${dmy[3]}`;
    }
    const now = new Date();
    return `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
  }

  function dmyToIso(val) {
    const s = String(val || "").trim();
    const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) {
      return `${ymd[1]}-${String(ymd[2]).padStart(2, "0")}-${String(ymd[3]).padStart(2, "0")}`;
    }
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      return `${dmy[3]}-${String(dmy[2]).padStart(2, "0")}-${String(dmy[1]).padStart(2, "0")}`;
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function isPettyTx(tx) {
    return (
      tx?.paymentAppSource === "PettyCash" ||
      /^(EXP|RCV)-/i.test(String(tx?.billNumber || ""))
    );
  }

  function getTxDueInfo(tx) {
    const total = Math.max(0, Number(tx?.totalAmount) || 0);
    const notes = String(tx?.notes || "");
    const pm = String(tx?.paymentMethod || "").toLowerCase();
    if (/\bpaid\s*full\b|\budhar\s*settled\b/i.test(notes)) {
      return { isUdhar: false, paid: total, due: 0 };
    }
    const balMatch = notes.match(/(?:balance\s*due|kist\s*due|udhar\s*due)\s*[:\-]?\s*₹?\s*([\d,]+(?:\.\d+)?)/i);
    if (balMatch) {
      const due = Math.max(0, Number(balMatch[1].replace(/,/g, "")) || 0);
      if (due > 0) return { isUdhar: true, paid: Math.max(0, total - due), due };
    }
    const paidMatch = notes.match(/(?:^|[·,\s])(?:paid|down)\s*[:\-]?\s*₹?\s*([\d,]+(?:\.\d+)?)/i);
    if (
      pm.includes("udhar") ||
      pm.includes("credit") ||
      pm.includes("account") ||
      pm.includes("kist") ||
      pm.includes("khata")
    ) {
      const paid = paidMatch ? Math.max(0, Number(paidMatch[1].replace(/,/g, "")) || 0) : 0;
      const due = Math.max(0, total - paid);
      return { isUdhar: due > 0, paid, due };
    }
    return { isUdhar: false, paid: total, due: 0 };
  }

  function openPettyCashModal() {
    document.getElementById("mc-petty-modal")?.remove();
    const dark = isDark();
    const cardBg = dark ? "#111827" : "#ffffff";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const borderCol = dark ? "#1f2937" : "#e2e8f0";
    const mutedCol = dark ? "#94a3b8" : "#64748b";
    let mode = "expense"; // "expense" (Given / Kharcha) | "income" (Received)
    const _now = new Date();
    const todayIso = `${_now.getFullYear()}-${String(_now.getMonth() + 1).padStart(2, "0")}-${String(_now.getDate()).padStart(2, "0")}`;
    const allTxs = getEffectiveTransactions();
    const recentParties = Array.from(
      new Set([
        ...allTxs.filter(isPettyTx).map((t) => String(t.partyName || "").trim()),
        ...(typeof window.getAllSalersList === "function" ? window.getAllSalersList() : [])
      ].filter(Boolean))
    ).slice(0, 30);

    const chips = ["Chai / Tea", "Snacks", "Neighbor Shop", "Transport", "Recharge", "Repair", "Electricity", "Other"];

    const modal = document.createElement("div");
    modal.id = "mc-petty-modal";
    modal.style.cssText =
      "position:fixed; inset:0; z-index:10160; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.7); backdrop-filter:blur(6px); padding:14px; overflow-y:auto;";
    modal.innerHTML = `
      <div style="max-width:440px; width:100%; background:${cardBg}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:18px; padding:18px; border:1px solid ${borderCol}; box-shadow:0 20px 50px rgba(0,0,0,0.32);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:12px;">
          <div>
            <div style="font-size:11px; font-weight:800; color:#b45309; text-transform:uppercase; letter-spacing:0.05em;">Chotte / Motte Entries</div>
            <h3 style="margin:2px 0 0; font-size:18px; font-weight:800;">Daily Kharcha / Shop</h3>
          </div>
          <button type="button" id="mc-petty-close" aria-label="Close"
            style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; width:34px; height:34px; border-radius:9px; font-weight:800; cursor:pointer;">✕</button>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; background:${subBg}; padding:4px; border-radius:11px; border:1px solid ${borderCol}; gap:4px; margin-bottom:12px;">
          <button type="button" id="mc-petty-exp-btn" style="min-height:38px; border:none; border-radius:8px; font-size:12.5px; font-weight:800; cursor:pointer; background:#b45309; color:#fff;">Given / Kharcha</button>
          <button type="button" id="mc-petty-inc-btn" style="min-height:38px; border:none; border-radius:8px; font-size:12.5px; font-weight:800; cursor:pointer; background:transparent; color:${mutedCol};">Received (+)</button>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px;">
          ${chips
            .map(
              (c) => `<button type="button" class="mc-petty-chip" data-label="${esc(c)}"
                style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; padding:5px 10px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer;">${esc(c)}</button>`
            )
            .join("")}
        </div>

        <form id="mc-petty-form" style="display:flex; flex-direction:column; gap:10px;">
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Reason / Shop Name *</label>
            <input type="text" id="mc-petty-party" list="mc-petty-datalist" required placeholder="e.g. Daily Chai, Sharma Shop" />
            <datalist id="mc-petty-datalist">
              ${recentParties.map((p) => `<option value="${esc(p)}"></option>`).join("")}
            </datalist>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <div>
              <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Amount (₹) *</label>
              <input type="number" id="mc-petty-amt" min="1" step="any" inputmode="decimal" required placeholder="e.g. 50" />
            </div>
            <div>
              <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Payment Mode</label>
              <select id="mc-petty-mode">
                <option value="Cash">Cash</option>
                <option value="PhonePe">PhonePe</option>
                <option value="GPay">GPay</option>
                <option value="Paytm">Paytm</option>
                <option value="Udhar / Account">Udhar / Account</option>
              </select>
            </div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <div>
              <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Date</label>
              <input type="date" id="mc-petty-date" value="${todayIso}" />
            </div>
            <div>
              <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Note (Optional)</label>
              <input type="text" id="mc-petty-note" placeholder="e.g. 2 cups tea" />
            </div>
          </div>
          <button type="submit" id="mc-petty-save" style="min-height:44px; border-radius:10px; border:none; background:#b45309; color:#fff; font-weight:800; font-size:14px; cursor:pointer; margin-top:4px;">
            Save Kharcha Entry
          </button>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    document.getElementById("mc-petty-close").onclick = close;

    const expBtn = document.getElementById("mc-petty-exp-btn");
    const incBtn = document.getElementById("mc-petty-inc-btn");
    const saveBtn = document.getElementById("mc-petty-save");
    const partyInp = document.getElementById("mc-petty-party");

    const syncMode = (next) => {
      mode = next;
      const isExp = mode === "expense";
      expBtn.style.background = isExp ? "#b45309" : "transparent";
      expBtn.style.color = isExp ? "#fff" : mutedCol;
      incBtn.style.background = !isExp ? "#059669" : "transparent";
      incBtn.style.color = !isExp ? "#fff" : mutedCol;
      saveBtn.style.background = isExp ? "#b45309" : "#059669";
      saveBtn.textContent = isExp ? "Save Kharcha Entry" : "Save Received Entry";
    };
    expBtn.onclick = () => syncMode("expense");
    incBtn.onclick = () => syncMode("income");

    modal.querySelectorAll(".mc-petty-chip").forEach((chip) => {
      chip.onclick = () => {
        partyInp.value = chip.dataset.label || "";
        modal.querySelectorAll(".mc-petty-chip").forEach((c) => {
          const active = c === chip;
          c.style.background = active ? "#0f766e" : subBg;
          c.style.color = active ? "#fff" : "inherit";
          c.style.borderColor = active ? "#0f766e" : borderCol;
        });
        document.getElementById("mc-petty-amt").focus();
      };
    });

    document.getElementById("mc-petty-form").onsubmit = async (e) => {
      e.preventDefault();
      const partyName = partyInp.value.trim();
      const amt = Math.max(0, Number(document.getElementById("mc-petty-amt").value) || 0);
      const paymentMethod = document.getElementById("mc-petty-mode").value || "Cash";
      const isoDate = document.getElementById("mc-petty-date").value || todayIso;
      const [yy, mm, dd] = isoDate.split("-");
      const _dn = new Date();
      const txDate = dd && mm && yy ? `${dd.padStart(2, "0")}/${mm.padStart(2, "0")}/${yy}` : `${String(_dn.getDate()).padStart(2, "0")}/${String(_dn.getMonth() + 1).padStart(2, "0")}/${_dn.getFullYear()}`;
      const extraNote = document.getElementById("mc-petty-note").value.trim();
      if (!partyName || amt <= 0) {
        toast("Enter a name and valid amount.", true);
        return;
      }

      const isExp = mode === "expense";
      const d = new Date();
      const billNumber = `${isExp ? "EXP" : "RCV"}-${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, "0")}-${Math.floor(1000 + Math.random() * 9000)}`;
      const isUdhar = paymentMethod === "Udhar / Account";
      const noteParts = [
        isExp ? "Daily Kharcha" : "Petty Received",
        extraNote,
        isUdhar ? `Udhar / Account · Paid: ₹0 · Balance Due: ${fmtInr(amt)}` : "Paid Full"
      ].filter(Boolean);

      const savedTx = {
        id: `tx_${Date.now()}`,
        type: isExp ? "purchase" : "sale",
        billNumber,
        partyName,
        partyPhone: "",
        items: [{ name: extraNote ? `${partyName} (${extraNote})` : partyName, qty: 1, rate: amt, total: amt }],
        totalAmount: amt,
        paymentMethod,
        upiRef: "",
        paymentAppSource: "PettyCash",
        notes: noteParts.join(" · "),
        txDate
      };

      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      const fbNow = window.mcFirebase?.getState?.();
      if (fbNow && fbNow.user) {
        try {
          const newId = await window.mcFirebase.saveTransaction(savedTx);
          savedTx.id = newId;
        } catch {
          savedTx._localOnly = true;
          const cache = getCachedTransactions();
          cache.unshift(savedTx);
          setCachedTransactions(cache);
        }
      } else {
        savedTx._localOnly = true;
        const cache = getCachedTransactions();
        cache.unshift(savedTx);
        setCachedTransactions(cache);
      }

      close();
      activeTxFilter = "petty";
      renderBillsWorkspace();
      toast(`Saved ${partyName} (${fmtInr(amt)})`);
    };
  }
  window.mcOpenPettyCashModal = openPettyCashModal;

  function generateBillNumber(type) {
    const prefix = type === "purchase" ? "PUR" : "SAL";
    const d = new Date();
    const yr = String(d.getFullYear()).slice(-2);
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const rand = String(Math.floor(1000 + Math.random() * 9000));
    return `${prefix}-${yr}${mo}-${rand}`;
  }

  function renderBillsWorkspace(prefill = null) {
    const view = document.getElementById("mc-bills-view");
    if (!view) return;

    const perms = getActivePermissions();
    const fb = window.mcFirebase?.getState?.();
    const dark = isDark();
    const cardBg = dark ? "#111827" : "#ffffff";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const borderCol = dark ? "#1f2937" : "#e2e8f0";
    const mutedCol = dark ? "#94a3b8" : "#64748b";

    const rawTxs = getEffectiveTransactions();
    const oldStockTxs = rawTxs.filter(isAutoStockEntryTx);
    const txs = showOldStockBills ? rawTxs : rawTxs.filter((t) => !isAutoStockEntryTx(t));
    const dateScopedTxs = activeTxDateIso
      ? txs.filter((t) => normalizeTxDateToIso(t.txDate) === activeTxDateIso)
      : txs;
    const totalPurchase = dateScopedTxs
      .filter((t) => t.type === "purchase" && !isPettyTx(t))
      .reduce((s, t) => s + Number(t.totalAmount || 0), 0);
    const totalSales = dateScopedTxs
      .filter((t) => t.type === "sale" && !isPettyTx(t))
      .reduce((s, t) => s + Number(t.totalAmount || 0), 0);
    const udharTxs = txs.filter((t) => getTxDueInfo(t).isUdhar);
    const totalUdharDue = udharTxs.reduce((s, t) => s + getTxDueInfo(t).due, 0);
    const pettyTxs = txs.filter(isPettyTx);
    const pettyGiven = pettyTxs
      .filter((t) => t.type === "purchase")
      .reduce((s, t) => s + Number(t.totalAmount || 0), 0);
    const pettyReceived = pettyTxs
      .filter((t) => t.type === "sale")
      .reduce((s, t) => s + Number(t.totalAmount || 0), 0);

    // Unique parties for Saler / Party filter dropdown
    const partyStatsMap = new Map();
    txs.forEach((t) => {
      const pName = String(t.partyName || "Party").trim();
      const key = pName.toLowerCase();
      if (!partyStatsMap.has(key)) {
        partyStatsMap.set(key, { name: pName, count: 0, purchase: 0, sale: 0, due: 0 });
      }
      const st = partyStatsMap.get(key);
      st.count += 1;
      if (t.type === "purchase") st.purchase += Number(t.totalAmount || 0);
      else st.sale += Number(t.totalAmount || 0);
      st.due += getTxDueInfo(t).due;
    });
    const uniqueParties = Array.from(partyStatsMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    if (activeTxParty !== "ALL" && !partyStatsMap.has(activeTxParty.toLowerCase())) {
      activeTxParty = "ALL";
    }

    const salers = typeof window.getAllSalersList === "function" ? window.getAllSalersList() : [];
    const invItems = typeof window.inventory !== "undefined" && Array.isArray(window.inventory) ? window.inventory : [];
    const finderCards = typeof window.mcGetAllFolderFinderCards === "function" ? window.mcGetAllFolderFinderCards() : [];
    const seenBillNames = new Set(invItems.map((it) => String(it.name || "").trim().toLowerCase()));
    const extraFinderCards = finderCards.filter((c) => {
      const k = String(c.title || "").trim().toLowerCase();
      if (!k || seenBillNames.has(k)) return false;
      seenBillNames.add(k);
      return true;
    });

    const prevPartyName =
      prefill?.partyName !== undefined
        ? prefill.partyName
        : document.getElementById("bill-party-name")?.value || "";
    const prevPartyPhone = document.getElementById("bill-party-phone")?.value || "";
    const prevPayMethod = prefill?.paymentMethod || document.getElementById("bill-pay-method")?.value || "Cash";
    const prevUpiRef = prefill?.upiRef !== undefined ? prefill.upiRef : document.getElementById("bill-upi-ref")?.value || "";
    const prevNotes = prefill?.notes !== undefined ? prefill.notes : document.getElementById("bill-notes")?.value || "";

    const grandTotal = draftLineItems.reduce(
      (sum, it) => sum + Math.max(1, Number(it.qty) || 1) * Math.max(0, Number(it.rate) || 0),
      0
    );

    const filteredTxs = txs
      .filter((t) => {
        if (activeTxDateIso && normalizeTxDateToIso(t.txDate) !== activeTxDateIso) return false;
        if (activeTxFilter === "purchase" && (t.type !== "purchase" || isPettyTx(t))) return false;
        if (activeTxFilter === "sale" && (t.type !== "sale" || isPettyTx(t))) return false;
        if (activeTxFilter === "udhar" && !getTxDueInfo(t).isUdhar) return false;
        if (activeTxFilter === "petty" && !isPettyTx(t)) return false;
        if (activeTxParty !== "ALL" && String(t.partyName || "").trim().toLowerCase() !== activeTxParty.toLowerCase()) {
          return false;
        }
        const q = txSearchQuery.trim();
        if (!q) return true;
        const hay = `${t.partyName || ""} ${t.billNumber || ""} ${t.upiRef || ""} ${t.notes || ""} ${(t.items || []).map((it) => it.name || "").join(" ")}`;
        return typeof window.mcSearchMatchesQuery === "function"
          ? window.mcSearchMatchesQuery(hay, q)
          : hay.toLowerCase().includes(q.toLowerCase());
      })
      .sort((a, b) => {
        if (activeTxSort === "oldest") return parseTxTimestamp(a) - parseTxTimestamp(b);
        if (activeTxSort === "party") {
          const cmp = String(a.partyName || "").localeCompare(String(b.partyName || ""));
          if (cmp !== 0) return cmp;
          return parseTxTimestamp(b) - parseTxTimestamp(a);
        }
        return parseTxTimestamp(b) - parseTxTimestamp(a);
      });

    const selectedPartyStat =
      activeTxParty !== "ALL" ? partyStatsMap.get(activeTxParty.toLowerCase()) || null : null;

    if (prefill && (prefill.partyName || prefill.upiRef || prefill.notes)) {
      billBuilderOpen = true;
    }

    view.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:16px;">
        <!-- CLEAN FINTECH KPI SUMMARY -->
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:16px; padding:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div>
              <h2 style="margin:0; font-size:19px; font-weight:800;">🧾 Bills &amp; Accounts</h2>
              <div style="font-size:12.5px; color:${mutedCol}; margin-top:3px;">
                ${txs.length} entries · ${fb?.user ? "Synced to cloud" : "Tap any bill for PDF / print"}
              </div>
            </div>
            <div style="display:flex; gap:16px; align-items:center; flex-wrap:wrap; font-variant-numeric:tabular-nums;">
              ${
                perms.viewCostPrice
                  ? `<div>
                      <div style="font-size:11px; font-weight:700; color:${mutedCol}; text-transform:uppercase; letter-spacing:0.04em;">Purchases</div>
                      <div style="font-size:17px; font-weight:800; color:#b45309;">${fmtInr(totalPurchase)}</div>
                    </div>`
                  : ""
              }
              <div>
                <div style="font-size:11px; font-weight:700; color:${mutedCol}; text-transform:uppercase; letter-spacing:0.04em;">Sales</div>
                <div style="font-size:17px; font-weight:800; color:#059669;">${fmtInr(totalSales)}</div>
              </div>
              <button type="button" id="mc-kpi-udhar-btn"
                style="text-align:left; border:1px solid ${totalUdharDue > 0 ? "#fca5a5" : borderCol}; background:${totalUdharDue > 0 ? (dark ? "rgba(220,38,38,0.16)" : "#fef2f2") : subBg}; padding:6px 10px; border-radius:10px; cursor:pointer;">
                <div style="font-size:10.5px; font-weight:800; color:${totalUdharDue > 0 ? "#dc2626" : mutedCol}; text-transform:uppercase; letter-spacing:0.04em;">Udhar Due (${udharTxs.length})</div>
                <div style="font-size:16px; font-weight:800; color:${totalUdharDue > 0 ? "#dc2626" : (dark ? "#e2e8f0" : "#0f172a")};">${fmtInr(totalUdharDue)}</div>
              </button>
            </div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:12px;">
            <button type="button" id="mc-toggle-bill-builder-btn"
              style="flex:1 1 130px; min-height:42px; padding:9px 14px; border-radius:10px; border:none; background:#0f766e; color:#fff; font-size:13px; font-weight:800; cursor:pointer;">
              ${billBuilderOpen ? "✕ Close Form" : "➕ New Bill"}
            </button>
            <button type="button" id="mc-open-petty-btn"
              style="flex:1 1 130px; min-height:42px; padding:9px 13px; border-radius:10px; border:none; background:#b45309; color:#fff; font-size:12.5px; font-weight:800; cursor:pointer;">
              + Chai / Petty
            </button>
          </div>
          <div style="margin-top:8px; text-align:right;">
            <button type="button" id="bill-link-payapp-btn"
              style="border:none; background:transparent; color:${dark ? "#5eead4" : "#0f766e"}; font-size:12px; font-weight:700; cursor:pointer; text-decoration:underline; padding:2px 4px;">
              Import from GPay / PhonePe
            </button>
          </div>
        </div>

        <!-- BILL CREATOR CARD (COLLAPSIBLE) -->
        <div id="mc-bill-builder-card" style="display:${billBuilderOpen ? "block" : "none"}; background:${cardBg}; border:1px solid ${borderCol}; border-radius:16px; padding:15px;">
          <div style="display:grid; grid-template-columns:1fr 1fr; background:${subBg}; padding:4px; border-radius:11px; border:1px solid ${borderCol}; gap:4px; margin-bottom:12px;">
            <button type="button" id="bill-mode-purchase"
              style="min-height:38px; padding:6px 10px; border-radius:8px; border:none; font-size:12.5px; font-weight:800; cursor:pointer; background:${activeBillMode === "purchase" ? "#0f766e" : "transparent"}; color:${activeBillMode === "purchase" ? "#fff" : mutedCol};">
              Purchase (Saler)
            </button>
            <button type="button" id="bill-mode-sale"
              style="min-height:38px; padding:6px 10px; border-radius:8px; border:none; font-size:12.5px; font-weight:800; cursor:pointer; background:${activeBillMode === "sale" ? "#1d4ed8" : "transparent"}; color:${activeBillMode === "sale" ? "#fff" : mutedCol};">
              Sale (Customer)
            </button>
          </div>

          <form id="mc-bill-builder-form" style="display:flex; flex-direction:column; gap:11px;">
            <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:9px;">
              <div>
                <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">
                  ${activeBillMode === "purchase" ? "Saler Name *" : "Customer Name *"}
                </label>
                <input type="text" id="bill-party-name" list="mc-bill-party-datalist" required
                  value="${esc(prevPartyName)}"
                  placeholder="${activeBillMode === "purchase" ? "Choose or type saler" : "Enter name"}" />
                <datalist id="mc-bill-party-datalist">
                  ${salers.map((s) => `<option value="${esc(s)}"></option>`).join("")}
                </datalist>
              </div>
              <div>
                <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Phone #</label>
                <input type="tel" id="bill-party-phone" maxlength="15" value="${esc(prevPartyPhone)}" placeholder="Auto-fills if saved" />
              </div>
              <div>
                <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Payment</label>
                <select id="bill-pay-method">
                  ${["Cash", "UPI", "GPay", "PhonePe", "Paytm", "Bank", "Credit"]
                    .map((pm) => `<option value="${pm}" ${prevPayMethod === pm ? "selected" : ""}>${pm}</option>`)
                    .join("")}
                </select>
              </div>
              <div id="mc-bill-upi-wrap" style="display:${prevPayMethod === "Cash" || prevPayMethod === "Credit" ? "none" : "block"};">
                <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Ref / UTR (Optional)</label>
                <input type="text" id="bill-upi-ref" value="${esc(prevUpiRef)}" placeholder="12-digit UTR / Ref" />
              </div>
            </div>

            <!-- MULTI-ITEM LINE ITEMS -->
            <div style="border:1px solid ${borderCol}; border-radius:12px; padding:12px; background:${subBg};">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <strong style="font-size:13px;">Bill Items (${draftLineItems.length})</strong>
                <button type="button" id="mc-add-line-item-btn"
                  style="min-height:36px; padding:5px 12px; border-radius:8px; border:1px dashed #1d4ed8; background:transparent; color:${dark ? "#93c5fd" : "#1d4ed8"}; font-size:12px; font-weight:700; cursor:pointer;">
                  + Add Another Item
                </button>
              </div>
              <datalist id="mc-bill-inv-datalist">
                ${invItems.map((it) => `<option value="${esc(it.name)}">In Stock: ${Number(it.stock || 0)}</option>`).join("")}
                ${extraFinderCards.map((c) => `<option value="${esc(c.title)}">Folder Finder${c.brand ? ` · ${esc(c.brand)}` : ""}${c.defaultBuy ? ` · B:₹${c.defaultBuy}` : ""}</option>`).join("")}
              </datalist>

              <div id="mc-bill-lines-wrap" style="display:flex; flex-direction:column; gap:10px;">
                ${draftLineItems
                  .map((line, idx) => {
                    const qty = Math.max(1, Number(line.qty) || 1);
                    const rate = Math.max(0, Number(line.rate) || 0);
                    const lineTotal = qty * rate;
                    const cleanLineName = String(line.name || "").trim();
                    const stockMatch = cleanLineName
                      ? invItems.find((p) => p.name.toLowerCase() === cleanLineName.toLowerCase())
                      : null;
                    const catOptions = ["Mobile Phones", "Folder", "Body Panel", "Battery", "Cables", "Headphones", "Accessories"];
                    let statusHtml = "";
                    if (cleanLineName) {
                      if (activeBillMode === "purchase") {
                        statusHtml = stockMatch
                          ? `<span style="color:#0f766e; font-weight:700;">↻ Already in Stock (${Number(stockMatch.stock || 0)}) · will restock +${qty}</span>`
                          : `<span style="color:#1d4ed8; font-weight:700;">✨ New item · will add +${qty} to Stock</span>
                             <select class="mc-line-cat" data-idx="${idx}" style="margin-left:6px; padding:3px 8px; border-radius:6px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:11px; font-weight:700;">
                               ${catOptions.map((c) => `<option value="${esc(c)}" ${(line.category || "Folder") === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
                             </select>`;
                      } else if (stockMatch) {
                        statusHtml = `<span style="color:${Number(stockMatch.stock || 0) >= qty ? "#059669" : "#d97706"}; font-weight:700;">📦 In Stock: ${Number(stockMatch.stock || 0)} · will deduct -${qty}</span>`;
                      }
                    }
                    return `
                      <div class="mc-bill-line-row" data-idx="${idx}">
                        <div class="mc-bill-line-grid">
                          <div class="mc-line-field mc-line-field-name">
                            <span class="mc-line-lbl">Item</span>
                            <input type="text" class="mc-line-name" data-idx="${idx}" list="mc-bill-inv-datalist" value="${esc(line.name)}" placeholder="Item / Folder / Phone name *" required />
                          </div>
                          <div class="mc-line-field mc-line-field-qty">
                            <span class="mc-line-lbl">Qty</span>
                            <input type="number" class="mc-line-qty" data-idx="${idx}" min="1" inputmode="numeric" value="${esc(line.qty)}" placeholder="1" required />
                          </div>
                          <div class="mc-line-field mc-line-field-rate">
                            <span class="mc-line-lbl">Rate (₹)</span>
                            <input type="number" class="mc-line-rate" data-idx="${idx}" min="0" inputmode="decimal" value="${esc(line.rate)}" placeholder="0" required />
                          </div>
                          <div class="mc-line-total" data-idx="${idx}">${fmtInr(lineTotal)}</div>
                          <button type="button" class="mc-line-remove" data-idx="${idx}" aria-label="Remove item" ${draftLineItems.length <= 1 ? "disabled" : ""}
                            style="opacity:${draftLineItems.length <= 1 ? "0.35" : "1"};">✕</button>
                        </div>
                        <div class="mc-line-stock-hint" data-idx="${idx}" style="font-size:11.5px; display:flex; align-items:center; flex-wrap:wrap; gap:4px; min-height:${statusHtml ? "20px" : "0"};">
                          ${statusHtml}
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
              <div style="display:flex; flex-direction:column; gap:6px; flex:1; min-width:220px;">
                <input type="text" id="bill-notes" value="${esc(prevNotes)}" placeholder="Notes / Bill remark (Optional)" />
                <label style="display:inline-flex; align-items:center; gap:8px; font-size:12.5px; font-weight:600; color:${mutedCol}; cursor:pointer;">
                  <input type="checkbox" id="bill-sync-stock" ${billSyncStockChecked ? "checked" : ""} style="width:16px; height:16px; accent-color:#0f766e;" />
                  <span>${
                    activeBillMode === "purchase"
                      ? "Auto-add items to Shop Stock"
                      : "Auto-deduct sold qty from Stock"
                  }</span>
                </label>
              </div>
              <div style="text-align:right;">
                <div style="font-size:11px; font-weight:700; color:${mutedCol}; text-transform:uppercase;">Grand Total</div>
                <div id="mc-bill-grand-total" style="font-size:22px; font-weight:800; font-variant-numeric:tabular-nums; color:${activeBillMode === "purchase" ? "#b45309" : "#059669"};">${fmtInr(grandTotal)}</div>
              </div>
            </div>

            <button type="submit" style="min-height:46px; border-radius:10px; border:none; background:${activeBillMode === "purchase" ? "#0f766e" : "#1d4ed8"}; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">
              ✅ Save & Generate ${activeBillMode === "purchase" ? "Purchase" : "Sale"} Bill
            </button>
          </form>
        </div>

        <!-- TRANSACTIONS HISTORY -->
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:16px; padding:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
            <h3 style="margin:0; font-size:16px; font-weight:800;">Transaction History (${filteredTxs.length})</h3>
            <div style="display:flex; flex-wrap:wrap; gap:4px; padding:4px; border-radius:10px; background:${subBg}; border:1px solid ${borderCol};">
              ${[
                { id: "all", label: "All" },
                { id: "purchase", label: "Purchases" },
                { id: "sale", label: "Sales" },
                { id: "udhar", label: `Udhar (${udharTxs.length})` },
                { id: "petty", label: `Chotte/Motte (${pettyTxs.length})` },
              ]
                .map(
                  (f) => `<button type="button" class="mc-tx-filter-btn" data-f="${f.id}"
                    style="padding:6px 10px; border-radius:7px; border:none; font-size:11.5px; font-weight:700; cursor:pointer; background:${activeTxFilter === f.id ? cardBg : "transparent"}; color:${activeTxFilter === f.id ? (f.id === "udhar" ? "#dc2626" : dark ? "#fff" : "#0f172a") : mutedCol};">
                    ${f.label}
                  </button>`
                )
                .join("")}
            </div>
          </div>

          <!-- DATE FILTER SELECTOR -->
          ${(() => {
            const todayIso = getTodayIsoLocal();
            const yestIso = shiftIsoLocal(1);
            const isCustomDate = Boolean(activeTxDateIso && activeTxDateIso !== todayIso && activeTxDateIso !== yestIso);
            const pillSt = (active) =>
              `padding:6px 11px; border-radius:999px; font-size:12px; font-weight:700; cursor:pointer; border:1px solid ${active ? "#0f766e" : borderCol}; background:${active ? "#0f766e" : subBg}; color:${active ? "#fff" : "inherit"}; display:inline-flex; align-items:center; gap:5px;`;
            return `
              <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:10px;">
                <button type="button" class="mc-tx-date-pill" data-iso="" style="${pillSt(!activeTxDateIso)}">All Dates</button>
                <button type="button" class="mc-tx-date-pill" data-iso="${todayIso}" style="${pillSt(activeTxDateIso === todayIso)}">Today</button>
                <button type="button" class="mc-tx-date-pill" data-iso="${yestIso}" style="${pillSt(activeTxDateIso === yestIso)}">Yesterday</button>
                <button type="button" id="mc-tx-pick-date-btn" style="${pillSt(isCustomDate)}">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  <span>${isCustomDate ? isoToDmyLocal(activeTxDateIso) : "Pick Date"}</span>
                </button>
              </div>
            `;
          })()}

          ${
            oldStockTxs.length > 0
              ? `<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; padding:8px 11px; border-radius:11px; margin-bottom:10px; font-size:12px; font-weight:700; background:${dark ? "rgba(217,119,6,0.14)" : "#fffbeb"}; border:1px solid ${dark ? "rgba(251,191,36,0.3)" : "#fde68a"}; color:${dark ? "#fcd34d" : "#92400e"};">
                  <span>${showOldStockBills ? `Showing ${oldStockTxs.length} old stock entry bills` : `${oldStockTxs.length} old stock entry bills hidden`}</span>
                  <span style="display:inline-flex; gap:10px; align-items:center;">
                    <button type="button" id="mc-tx-toggle-old-stock" style="border:none; background:transparent; color:inherit; font-weight:800; text-decoration:underline; cursor:pointer; padding:0;">${showOldStockBills ? "Hide" : "Show"}</button>
                    ${fb?.isAdmin && !fb?.previewWorkerId ? `<button type="button" id="mc-tx-del-old-stock" style="border:none; background:transparent; color:#dc2626; font-weight:800; text-decoration:underline; cursor:pointer; padding:0;">Delete Old</button>` : ""}
                  </span>
                </div>`
              : ""
          }

          ${
            activeTxFilter === "petty"
              ? `<div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:10px; padding:10px; border-radius:12px; background:${subBg}; border:1px solid ${borderCol}; font-variant-numeric:tabular-nums; text-align:center;">
                  <div><div style="font-size:10.5px; font-weight:700; color:${mutedCol};">KHARCHA</div><div style="font-size:15px; font-weight:800; color:#b45309;">${fmtInr(pettyGiven)}</div></div>
                  <div><div style="font-size:10.5px; font-weight:700; color:${mutedCol};">RECEIVED</div><div style="font-size:15px; font-weight:800; color:#059669;">${fmtInr(pettyReceived)}</div></div>
                  <div><div style="font-size:10.5px; font-weight:700; color:${mutedCol};">NET</div><div style="font-size:15px; font-weight:800;">${fmtInr(pettyReceived - pettyGiven)}</div></div>
                </div>`
              : ""
          }

          <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:10px;">
            <div style="display:inline-flex; gap:3px; padding:3px; border-radius:9px; background:${subBg}; border:1px solid ${borderCol};">
              ${[
                { id: "latest", label: "Latest" },
                { id: "oldest", label: "Oldest" },
                { id: "party", label: "Saler-wise" },
              ]
                .map(
                  (s) => `<button type="button" class="mc-tx-sort-btn" data-sort="${s.id}"
                    style="padding:5px 10px; border-radius:6px; border:none; font-size:11.5px; font-weight:800; cursor:pointer; background:${activeTxSort === s.id ? "#0f766e" : "transparent"}; color:${activeTxSort === s.id ? "#fff" : mutedCol};">
                    ${s.label}
                  </button>`
                )
                .join("")}
            </div>
            <select id="mc-tx-party-select" style="flex:1 1 160px; min-height:36px; padding:6px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-size:12.5px; font-weight:700;">
              <option value="ALL" ${activeTxParty === "ALL" ? "selected" : ""}>All Salers / Parties (${uniqueParties.length})</option>
              ${uniqueParties
                .map(
                  (p) => `<option value="${esc(p.name)}" ${activeTxParty.toLowerCase() === p.name.toLowerCase() ? "selected" : ""}>${esc(p.name)} (${p.count})${p.due > 0 ? ` · Due ${fmtInr(p.due)}` : ""}</option>`
                )
                .join("")}
            </select>
          </div>

          ${
            selectedPartyStat
              ? `<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:9px 12px; border-radius:10px; background:${dark ? "rgba(15,118,110,0.16)" : "#f0fdfa"}; border:1px solid ${dark ? "rgba(45,212,191,0.3)" : "#99f6e4"}; margin-bottom:10px; font-size:12px; font-weight:700;">
                  <span><strong>${esc(selectedPartyStat.name)}</strong> · ${selectedPartyStat.count} bills</span>
                  <span style="display:flex; gap:10px; flex-wrap:wrap; font-variant-numeric:tabular-nums;">
                    ${selectedPartyStat.purchase > 0 ? `<span style="color:#b45309;">Pur: ${fmtInr(selectedPartyStat.purchase)}</span>` : ""}
                    ${selectedPartyStat.sale > 0 ? `<span style="color:#059669;">Sale: ${fmtInr(selectedPartyStat.sale)}</span>` : ""}
                    ${selectedPartyStat.due > 0 ? `<span style="color:#dc2626;">Udhar Due: ${fmtInr(selectedPartyStat.due)}</span>` : ""}
                  </span>
                </div>`
              : ""
          }

          <input type="search" id="mc-tx-search-input" value="${esc(txSearchQuery)}" placeholder="🔍 Search by Saler, Customer, Bill #, Item, Chai, or UTR Ref..." style="margin-bottom:12px;" />

          <div style="display:flex; flex-direction:column; gap:8px;">
            ${
              filteredTxs.length === 0
                ? `<div style="padding:24px; text-align:center; color:${mutedCol}; border:1px dashed ${borderCol}; border-radius:12px; font-size:13px;">No matching entries found.</div>`
                : (() => {
                    let lastGroupKey = null;
                    return filteredTxs
                      .map((tx) => {
                        const isPur = tx.type === "purchase";
                        const petty = isPettyTx(tx);
                        const dueInfo = getTxDueInfo(tx);
                        const itemsSummary = (tx.items || [])
                          .map((i) => `${i.name} × ${i.qty}`)
                          .slice(0, 3)
                          .join(", ");
                        const moreCount = (tx.items || []).length > 3 ? ` +${tx.items.length - 3} more` : "";
                        let groupHeader = "";
                        if (activeTxSort === "party" && activeTxParty === "ALL") {
                          const gk = String(tx.partyName || "Party").trim().toLowerCase();
                          if (gk !== lastGroupKey) {
                            lastGroupKey = gk;
                            const pst = partyStatsMap.get(gk);
                            groupHeader = `
                              <div class="mc-tx-party-hdr" data-party="${esc(pst?.name || tx.partyName)}"
                                style="margin-top:6px; padding:7px 11px; border-radius:9px; background:${dark ? "#1e293b" : "#e2e8f0"}; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; font-size:12px; font-weight:800; cursor:pointer;">
                                <span>${esc(pst?.name || tx.partyName)} (${pst?.count || 1})</span>
                                <span style="font-variant-numeric:tabular-nums;">
                                  ${pst && pst.due > 0 ? `<span style="color:#dc2626;">Due: ${fmtInr(pst.due)}</span>` : `${fmtInr((pst?.purchase || 0) + (pst?.sale || 0))}`}
                                </span>
                              </div>`;
                          }
                        }
                        const badgeText = petty ? (isPur ? "KHARCHA" : "RECEIVED") : (isPur ? "PURCHASE" : "SALE");
                        const badgeColor = petty ? (isPur ? "#b45309" : "#059669") : (isPur ? "#b45309" : "#059669");
                        return `${groupHeader}
                          <div class="mc-tx-row" data-txid="${esc(tx.id)}"
                            style="padding:12px 14px; border-radius:12px; border:1px solid ${dueInfo.isUdhar ? "#fca5a5" : borderCol}; background:${subBg}; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; cursor:pointer;">
                            <div style="min-width:0; flex:1 1 180px;">
                              <div style="font-size:14px; font-weight:800; display:flex; align-items:center; flex-wrap:wrap; gap:6px;">
                                <span style="color:${badgeColor}; font-size:11px; font-weight:800; text-transform:uppercase;">${badgeText}</span>
                                <span>${esc(tx.partyName)}</span>
                                ${dueInfo.isUdhar ? `<span style="font-size:10.5px; font-weight:800; padding:2px 7px; border-radius:999px; background:#fee2e2; color:#b91c1c;">DUE ${fmtInr(dueInfo.due)}</span>` : ""}
                              </div>
                              <div style="font-size:12px; color:${mutedCol}; margin-top:2px;">
                                ${(() => {
                                  const is2ndPur = isPur && (/2nd\s*hand/i.test(String(tx.notes || "")) || /2nd\s*hand/i.test(itemsSummary));
                                  const linkedSh = is2ndPur && typeof window.mcFindSecondHandByBill === "function" ? window.mcFindSecondHandByBill(tx) : null;
                                  const displayDate = linkedSh?.date ? linkedSh.date : tx.txDate;
                                  const dateLbl = is2ndPur ? `Bought: ${esc(displayDate)}` : esc(displayDate);
                                  return `${esc(tx.billNumber)} · ${dateLbl} · ${esc(tx.paymentMethod)}${tx.upiRef ? ` · Ref ${esc(tx.upiRef)}` : ""}`;
                                })()}
                              </div>
                              <div style="font-size:12px; margin-top:3px; color:${dark ? "#cbd5e1" : "#334155"};">${esc(itemsSummary)}${esc(moreCount)}</div>
                            </div>
                            <div style="text-align:right;">
                              <div style="font-size:16px; font-weight:800; font-variant-numeric:tabular-nums; color:${badgeColor};">
                                ${fmtInr(tx.totalAmount)}
                              </div>
                              <div style="font-size:11px; color:${mutedCol}; font-weight:700;">Tap for Bill Details →</div>
                            </div>
                          </div>
                        `;
                      })
                      .join("");
                  })()
            }
          </div>
        </div>
      </div>
    `;

    // Wire mode switches & actions
    const toggleBuilderBtn = document.getElementById("mc-toggle-bill-builder-btn");
    if (toggleBuilderBtn) {
      toggleBuilderBtn.onclick = () => {
        billBuilderOpen = !billBuilderOpen;
        renderBillsWorkspace();
      };
    }
    document.getElementById("mc-open-petty-btn")?.addEventListener("click", openPettyCashModal);
    document.getElementById("mc-kpi-udhar-btn")?.addEventListener("click", () => {
      activeTxFilter = activeTxFilter === "udhar" ? "all" : "udhar";
      renderBillsWorkspace();
    });
    document.getElementById("bill-mode-purchase").onclick = () => {
      activeBillMode = "purchase";
      renderBillsWorkspace();
    };
    document.getElementById("bill-mode-sale").onclick = () => {
      activeBillMode = "sale";
      renderBillsWorkspace();
    };
    document.getElementById("bill-link-payapp-btn").onclick = () => window.mcOpenPaymentAppImportModal();
    document.getElementById("bill-daily-pdf-btn")?.addEventListener("click", () => {
      if (typeof window.mcOpenDailyPartyPdfModal === "function") {
        window.mcOpenDailyPartyPdfModal();
      }
    });
    document.getElementById("bill-manage-salers-btn")?.addEventListener("click", () => {
      if (typeof window.mcOpenSalersManager === "function") {
        window.mcOpenSalersManager("mobile", () => renderBillsWorkspace());
      }
    });
    document.getElementById("bill-photo-vault-btn")?.addEventListener("click", () => {
      if (typeof window.mcOpenPhotoVaultModal === "function") {
        window.mcOpenPhotoVaultModal("all");
      } else {
        toast("Bills & Cheques photo vault is loading. Try again in a moment.", true);
      }
    });

    document.getElementById("mc-add-line-item-btn").onclick = () => {
      draftLineItems.push({ name: "", qty: 1, rate: 0, category: "Folder" });
      renderBillsWorkspace();
    };

    const syncChk = document.getElementById("bill-sync-stock");
    if (syncChk) {
      syncChk.onchange = () => {
        billSyncStockChecked = syncChk.checked;
      };
    }

    // Auto-fill Saler/Party phone number immediately when selecting a saved name
    const partyNameEl = document.getElementById("bill-party-name");
    const partyPhoneEl = document.getElementById("bill-party-phone");
    const autoFillPartyPhone = () => {
      if (!partyNameEl || !partyPhoneEl) return;
      const needle = partyNameEl.value.trim().toLowerCase();
      if (!needle) return;
      let foundPhone = "";
      if (typeof window.mcGetSectionSalers === "function") {
        const matchSaler = window.mcGetSectionSalers("all").find(
          (s) => String(s.name || "").trim().toLowerCase() === needle && s.phone
        );
        if (matchSaler) foundPhone = String(matchSaler.phone).trim();
      }
      if (!foundPhone) {
        const prevTx = txs.find(
          (t) => String(t.partyName || "").trim().toLowerCase() === needle && t.partyPhone
        );
        if (prevTx) foundPhone = String(prevTx.partyPhone).trim();
      }
      if (foundPhone) partyPhoneEl.value = foundPhone;
    };
    partyNameEl?.addEventListener("input", autoFillPartyPhone);
    partyNameEl?.addEventListener("change", autoFillPartyPhone);

    // Show Ref / UTR input only for non-Cash/non-Credit payments
    const payMethodEl = document.getElementById("bill-pay-method");
    const upiWrapEl = document.getElementById("mc-bill-upi-wrap");
    if (payMethodEl && upiWrapEl) {
      payMethodEl.addEventListener("change", () => {
        const v = payMethodEl.value;
        upiWrapEl.style.display = v === "Cash" || v === "Credit" ? "none" : "block";
      });
    }

    const recalcGrand = () => {
      const total = draftLineItems.reduce(
        (s, it) => s + Math.max(1, Number(it.qty) || 1) * Math.max(0, Number(it.rate) || 0),
        0
      );
      const gtEl = document.getElementById("mc-bill-grand-total");
      if (gtEl) gtEl.textContent = fmtInr(total);
    };

    const updateLineStockHint = (idx) => {
      const hintEl = view.querySelector(`.mc-line-stock-hint[data-idx="${idx}"]`);
      if (!hintEl) return;
      const line = draftLineItems[idx];
      if (!line) return;
      const cleanName = String(line.name || "").trim();
      const qty = Math.max(1, Number(line.qty) || 1);
      if (!cleanName) {
        hintEl.innerHTML = "";
        hintEl.style.minHeight = "0";
        return;
      }
      const stockMatch = invItems.find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
      const catOptions = ["Mobile Phones", "Folder", "Body Panel", "Battery", "Cables", "Headphones", "Accessories"];
      hintEl.style.minHeight = "20px";
      if (activeBillMode === "purchase") {
        if (stockMatch) {
          hintEl.innerHTML = `<span style="color:#0f766e; font-weight:700;">↻ Already in Stock (${Number(stockMatch.stock || 0)}) · will restock +${qty}</span>`;
        } else {
          hintEl.innerHTML = `<span style="color:#1d4ed8; font-weight:700;">✨ New item · will add +${qty} to Stock</span>
            <select class="mc-line-cat" data-idx="${idx}" style="margin-left:6px; padding:3px 8px; border-radius:6px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:11px; font-weight:700;">
              ${catOptions.map((c) => `<option value="${esc(c)}" ${(line.category || "Folder") === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select>`;
          const catSel = hintEl.querySelector(".mc-line-cat");
          if (catSel) {
            catSel.onchange = () => {
              draftLineItems[idx].category = catSel.value;
            };
          }
        }
      } else if (stockMatch) {
        hintEl.innerHTML = `<span style="color:${Number(stockMatch.stock || 0) >= qty ? "#059669" : "#d97706"}; font-weight:700;">📦 In Stock: ${Number(stockMatch.stock || 0)} · will deduct -${qty}</span>`;
      } else {
        hintEl.innerHTML = "";
        hintEl.style.minHeight = "0";
      }
    };

    view.querySelectorAll(".mc-line-cat").forEach((sel) => {
      sel.onchange = () => {
        draftLineItems[Number(sel.dataset.idx)].category = sel.value;
      };
    });

    view.querySelectorAll(".mc-line-name").forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.idx);
        const lowName = inp.value.trim().toLowerCase();
        draftLineItems[idx].name = inp.value;
        // Auto-suggest price from existing inventory or Folder Finder if rate is empty
        const matched = invItems.find((p) => p.name.toLowerCase() === lowName);
        const finderMatch = !matched
          ? finderCards.find((c) => String(c.title || "").trim().toLowerCase() === lowName)
          : null;
        if ((matched || finderMatch) && !draftLineItems[idx].rate) {
          const suggested = matched
            ? (activeBillMode === "purchase" ? Number(matched.buy_price || 0) : Number(matched.sell_price || 0))
            : (activeBillMode === "purchase" ? Number(finderMatch.defaultBuy || 0) : Number(finderMatch.defaultSell || 0));
          if (finderMatch && !draftLineItems[idx].category) {
            draftLineItems[idx].category = "Folder";
          }
          if (suggested > 0) {
            draftLineItems[idx].rate = suggested;
            const rateInp = view.querySelector(`.mc-line-rate[data-idx="${idx}"]`);
            if (rateInp) rateInp.value = String(suggested);
            const ltEl = view.querySelector(`.mc-line-total[data-idx="${idx}"]`);
            if (ltEl) ltEl.textContent = fmtInr(suggested * (Number(draftLineItems[idx].qty) || 1));
            recalcGrand();
          }
        }
        updateLineStockHint(idx);
      };
    });

    view.querySelectorAll(".mc-line-qty, .mc-line-rate").forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.idx);
        if (inp.classList.contains("mc-line-qty")) {
          draftLineItems[idx].qty = Math.max(1, Number(inp.value) || 1);
          updateLineStockHint(idx);
        } else {
          draftLineItems[idx].rate = Math.max(0, Number(inp.value) || 0);
        }
        const ltEl = view.querySelector(`.mc-line-total[data-idx="${idx}"]`);
        if (ltEl) {
          ltEl.textContent = fmtInr(draftLineItems[idx].qty * draftLineItems[idx].rate);
        }
        recalcGrand();
      };
    });

    view.querySelectorAll(".mc-line-remove").forEach((btn) => {
      btn.onclick = () => {
        if (draftLineItems.length <= 1) return;
        draftLineItems.splice(Number(btn.dataset.idx), 1);
        renderBillsWorkspace();
      };
    });

    view.querySelectorAll(".mc-tx-filter-btn").forEach((btn) => {
      btn.onclick = () => {
        activeTxFilter = btn.dataset.f;
        renderBillsWorkspace();
      };
    });

    view.querySelectorAll(".mc-tx-date-pill").forEach((btn) => {
      btn.onclick = () => {
        activeTxDateIso = btn.dataset.iso || "";
        renderBillsWorkspace();
      };
    });
    document.getElementById("mc-tx-pick-date-btn")?.addEventListener("click", () => {
      if (typeof window.mcOpenCalendarPicker === "function") {
        window.mcOpenCalendarPicker({
          value: activeTxDateIso || getTodayIsoLocal(),
          required: false,
          title: "Filter Bills by Date",
          onSelect: (iso) => {
            activeTxDateIso = iso || "";
            renderBillsWorkspace();
          }
        });
      }
    });
    document.getElementById("mc-tx-toggle-old-stock")?.addEventListener("click", () => {
      showOldStockBills = !showOldStockBills;
      renderBillsWorkspace();
    });
    document.getElementById("mc-tx-del-old-stock")?.addEventListener("click", async () => {
      const ok =
        typeof window.mcConfirmAction === "function"
          ? await window.mcConfirmAction(
              `Delete all ${oldStockTxs.length} old auto-created "Shop Folder Entry" / "Shop Stock Entry" bills?\n\nYour stock items and real party bills will NOT be touched.`,
              "Yes, Delete Old",
              { title: "Clean Old Stock Entry Bills", cancelLabel: "Cancel" }
            )
          : confirm(`Delete ${oldStockTxs.length} old stock entry bills?`);
      if (!ok) return;
      const oldIds = new Set(oldStockTxs.map((t) => String(t.id || "")));
      const oldBills = new Set(oldStockTxs.map((t) => String(t.billNumber || "")));
      try {
        const cached = getCachedTransactions().filter(
          (t) => !oldIds.has(String(t.id || "")) && !oldBills.has(String(t.billNumber || ""))
        );
        setCachedTransactions(cached);
      } catch {}
      let deletedCount = 0;
      for (const t of oldStockTxs) {
        if (t?.id && !t._localOnly && window.mcFirebase?.deleteTransaction) {
          try {
            await window.mcFirebase.deleteTransaction(t.id);
            deletedCount += 1;
          } catch {}
        }
      }
      showOldStockBills = false;
      toast(`Deleted ${deletedCount || oldStockTxs.length} old stock entry bills`);
      renderBillsWorkspace();
    });

    view.querySelectorAll(".mc-tx-sort-btn").forEach((btn) => {
      btn.onclick = () => {
        activeTxSort = btn.dataset.sort;
        renderBillsWorkspace();
      };
    });

    document.getElementById("mc-tx-party-select")?.addEventListener("change", (e) => {
      activeTxParty = e.target.value || "ALL";
      renderBillsWorkspace();
    });

    view.querySelectorAll(".mc-tx-party-hdr").forEach((hdr) => {
      hdr.onclick = () => {
        activeTxParty = hdr.dataset.party || "ALL";
        renderBillsWorkspace();
      };
    });

    document.getElementById("mc-tx-search-input").oninput = (e) => {
      txSearchQuery = e.target.value;
      renderBillsWorkspace();
      const el = document.getElementById("mc-tx-search-input");
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    };

    view.querySelectorAll(".mc-tx-row").forEach((row) => {
      row.onclick = () => {
        const tx = txs.find((t) => t.id === row.dataset.txid);
        if (tx) openTransactionDetailModal(tx);
      };
    });

    document.getElementById("mc-bill-builder-form").onsubmit = async (e) => {
      e.preventDefault();
      const partyName = document.getElementById("bill-party-name").value.trim();
      const partyPhone = document.getElementById("bill-party-phone").value.trim();
      const paymentMethod = document.getElementById("bill-pay-method").value;
      const upiRef = document.getElementById("bill-upi-ref").value.trim();
      const notes = document.getElementById("bill-notes").value.trim();
      const syncStock = document.getElementById("bill-sync-stock").checked;

      const items = draftLineItems
        .map((it) => {
          const qty = Math.max(1, Number(it.qty) || 1);
          const rate = Math.max(0, Number(it.rate) || 0);
          return {
            name: String(it.name || "").trim(),
            qty,
            rate,
            total: qty * rate,
            category: String(it.category || "Accessories").trim() || "Accessories",
          };
        })
        .filter((it) => it.name.length > 0);

      if (!partyName || items.length === 0) {
        toast("Enter party name and at least 1 item.", true);
        return;
      }

      const totalAmount = items.reduce((s, it) => s + it.total, 0);
      const billNumber = generateBillNumber(activeBillMode);
      const _dn2 = new Date();
      const txDate = `${String(_dn2.getDate()).padStart(2, "0")}/${String(_dn2.getMonth() + 1).padStart(2, "0")}/${_dn2.getFullYear()}`;

      if (activeBillMode === "purchase" && typeof window.saveCustomSalerName === "function") {
        try {
          window.saveCustomSalerName(partyName);
        } catch {}
      }

      const txItemsClean = items.map(({ name, qty, rate, total }) => ({ name, qty, rate, total }));
      let savedTx = {
        id: `tx_${Date.now()}`,
        type: activeBillMode,
        billNumber,
        partyName,
        partyPhone,
        items: txItemsClean,
        totalAmount,
        paymentMethod,
        upiRef,
        paymentAppSource: ["GPay", "PhonePe", "Paytm"].includes(paymentMethod) ? paymentMethod : "Manual",
        notes,
        txDate,
      };

      const fbNow = window.mcFirebase?.getState?.();
      if (fbNow && fbNow.user) {
        try {
          const newId = await window.mcFirebase.saveTransaction(savedTx);
          savedTx.id = newId;
        } catch (err) {
          toast(err?.message || "Could not save to cloud; saved locally.", true);
          savedTx._localOnly = true;
          const cache = getCachedTransactions();
          cache.unshift(savedTx);
          setCachedTransactions(cache);
        }
      } else {
        savedTx._localOnly = true;
        const cache = getCachedTransactions();
        cache.unshift(savedTx);
        setCachedTransactions(cache);
      }

      // Auto add new items & restock existing items in Shop Stock (or deduct on Sale)
      let stockNote = "";
      if (syncStock) {
        if (activeBillMode === "purchase" && typeof window.mcSyncPurchaseItemsToStock === "function") {
          try {
            const res = await window.mcSyncPurchaseItemsToStock(items, partyName);
            const parts = [];
            if (res?.restockedCount) parts.push(`restocked ${res.restockedCount}`);
            if (res?.addedCount) parts.push(`added ${res.addedCount} new`);
            if (parts.length) stockNote = ` · Stock: ${parts.join(", ")}`;
          } catch {}
        } else if (activeBillMode === "sale" && typeof window.mcSyncSaleItemsToStock === "function") {
          try {
            const res = await window.mcSyncSaleItemsToStock(items);
            if (res?.deductedCount) stockNote = ` · Stock updated (${res.deductedCount})`;
          } catch {}
        }
      }

      draftLineItems = [{ name: "", qty: 1, rate: 0, category: "Folder" }];
      billBuilderOpen = false;
      renderBillsWorkspace({ partyName: "", paymentMethod: "Cash", upiRef: "", notes: "" });
      openTransactionDetailModal(savedTx);
      toast(`✅ Saved ${billNumber} (${fmtInr(totalAmount)})${stockNote}`);
    };
  }

  function openTransactionDetailModal(tx) {
    const old = document.getElementById("mc-tx-detail-modal");
    if (old) old.remove();
    const dark = isDark();
    const cardBg = dark ? "#111827" : "#ffffff";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const borderCol = dark ? "#1f2937" : "#e2e8f0";
    const isPur = tx.type === "purchase";
    const perms = getActivePermissions();

    const modal = document.createElement("div");
    modal.id = "mc-tx-detail-modal";
    modal.style.cssText =
      "position:fixed; inset:0; z-index:10135; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px; overflow-y:auto;";
    modal.innerHTML = `
      <div id="mc-bill-printable-sheet" style="max-width:480px; width:100%; max-height:90vh; overflow-y:auto; background:${cardBg}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:18px; padding:18px; border:1px solid ${borderCol}; box-shadow:0 20px 50px rgba(0,0,0,0.32);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; border-bottom:1px solid ${borderCol}; padding-bottom:12px; margin-bottom:10px;">
          <div style="min-width:0;">
            <div style="font-size:11px; font-weight:700; color:${isPur ? "#b45309" : "#059669"}; letter-spacing:0.06em; text-transform:uppercase;">
              Mobile Clinic · ${isPur ? "Purchase Voucher" : "Sale Bill"}
            </div>
            <h3 style="margin:3px 0 2px; font-size:18px; font-weight:700; letter-spacing:-0.015em;">${esc(tx.partyName)}</h3>
            <div style="font-size:12px; color:${dark ? "#94a3b8" : "#64748b"}; line-height:1.45; display:flex; align-items:center; flex-wrap:wrap; gap:6px;">
              ${(() => {
                const notesStr = String(tx.notes || "");
                const firstItemStr = String((tx.items && tx.items[0] && tx.items[0].name) || "");
                const is2ndTx = /2nd\s*hand/i.test(notesStr) || /2nd\s*hand/i.test(firstItemStr);
                const linkedSh = is2ndTx && typeof window.mcFindSecondHandByBill === "function" ? window.mcFindSecondHandByBill(tx) : null;
                const shownDate = is2ndTx && linkedSh
                  ? (isPur ? (linkedSh.date || tx.txDate) : (linkedSh.soldDate || tx.txDate))
                  : tx.txDate;
                const datePrefix = is2ndTx ? (isPur ? "Bought: " : "Sold: ") : "";
                const canEditDate = window.mcIsShopAdmin?.() !== false && perms.canDelete;
                return `<span>${esc(tx.billNumber)} · <strong id="mc-tx-shown-date" style="color:${is2ndTx && isPur ? "#b45309" : "inherit"};">${datePrefix}${esc(shownDate)}</strong>${tx.partyPhone ? ` · ${esc(tx.partyPhone)}` : ""}</span>
                  ${canEditDate ? `<button type="button" id="mc-tx-edit-date-btn" style="border:1px solid ${borderCol}; background:${subBg}; color:#0f766e; font-size:11px; font-weight:800; padding:2px 8px; border-radius:7px; cursor:pointer;">Edit Date</button>` : ""}`;
              })()}
            </div>
            <div id="mc-tx-edit-date-row" style="display:none; margin-top:7px; gap:6px; align-items:center; flex-wrap:wrap;">
              <input type="date" id="mc-tx-edit-date-input" style="flex:1 1 140px; min-height:36px; padding:6px 10px; border-radius:9px; border:1.5px solid #0f766e; background:${subBg}; color:inherit; font-size:12.5px; font-weight:700;" />
              <button type="button" id="mc-tx-save-date-btn" style="min-height:36px; padding:6px 12px; border-radius:9px; border:none; background:#0f766e; color:#fff; font-size:12px; font-weight:800; cursor:pointer;">Save Date</button>
              <button type="button" id="mc-tx-cancel-date-btn" style="min-height:36px; padding:6px 10px; border-radius:9px; border:1px solid ${borderCol}; background:transparent; color:inherit; font-size:12px; font-weight:700; cursor:pointer;">Cancel</button>
            </div>
          </div>
          <button type="button" onclick="this.closest('#mc-tx-detail-modal').remove()" aria-label="Close"
            style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; width:34px; height:34px; border-radius:9px; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <table class="mc-voucher-table" style="width:100%; border-collapse:collapse; font-size:13.5px; margin-bottom:12px;">
          <thead>
            <tr style="border-bottom:1px solid ${borderCol}; color:${dark ? "#94a3b8" : "#64748b"}; font-size:11px; text-transform:uppercase;">
              <th style="padding:7px 4px; text-align:left;">Item</th>
              <th class="mc-voucher-num-desktop" style="padding:7px 4px; text-align:right;">Qty</th>
              <th class="mc-voucher-num-desktop" style="padding:7px 4px; text-align:right;">Rate</th>
              <th style="padding:7px 4px; text-align:right;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${(tx.items || [])
              .map(
                (it) => `
              <tr>
                <td class="mc-voucher-item-cell" style="padding:9px 4px; font-weight:600;">
                  <div>${esc(it.name)}</div>
                  <div class="mc-voucher-sub">${Number(it.qty || 1)} × ${fmtInr(it.rate)}</div>
                </td>
                <td class="mc-voucher-num-desktop" style="padding:9px 4px; text-align:right; font-variant-numeric:tabular-nums;">${Number(it.qty || 1)}</td>
                <td class="mc-voucher-num-desktop" style="padding:9px 4px; text-align:right; font-variant-numeric:tabular-nums;">${fmtInr(it.rate)}</td>
                <td class="mc-voucher-amt-cell" style="padding:9px 4px; text-align:right; font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap;">${fmtInr(it.total)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>

        <div style="padding:11px 12px; border-radius:11px; background:${subBg}; display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:12px;">
          <div style="min-width:0;">
            <div style="font-size:12px; color:${dark ? "#94a3b8" : "#64748b"}; line-height:1.35;">
              ${esc(tx.paymentMethod)}${tx.upiRef ? ` · Ref <strong>${esc(tx.upiRef)}</strong>` : ""}
            </div>
            ${tx.notes ? `<div style="font-size:11.5px; color:${dark ? "#94a3b8" : "#64748b"}; margin-top:2px; overflow:hidden; text-overflow:ellipsis;">${esc(tx.notes)}</div>` : ""}
          </div>
          <div style="text-align:right; flex-shrink:0;">
            <div style="font-size:10.5px; color:${dark ? "#94a3b8" : "#64748b"}; font-weight:700; letter-spacing:0.04em;">TOTAL</div>
            <div style="font-size:19px; font-weight:800; font-variant-numeric:tabular-nums; color:${isPur ? "#b45309" : "#059669"};">${fmtInr(tx.totalAmount)}</div>
          </div>
        </div>

        ${(() => {
          const dueInfo = getTxDueInfo(tx);
          if (!dueInfo.isUdhar) return "";
          return `
            <div style="padding:10px 12px; border-radius:11px; background:${dark ? "rgba(220,38,38,0.16)" : "#fef2f2"}; border:1px solid #fca5a5; margin-bottom:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                <span style="font-size:12.5px; font-weight:800; color:#dc2626;">Pending Udhar Due</span>
                <strong style="font-size:16px; color:#dc2626; font-variant-numeric:tabular-nums;">${fmtInr(dueInfo.due)}</strong>
              </div>
              <div style="display:flex; gap:6px; align-items:center;">
                <select id="mc-tx-settle-mode" style="flex:1; min-height:36px; padding:6px 8px; border-radius:8px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:12px; font-weight:700;">
                  <option value="Cash">Cash</option>
                  <option value="PhonePe">PhonePe</option>
                  <option value="GPay">GPay</option>
                  <option value="Paytm">Paytm</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank">Bank</option>
                </select>
                <button type="button" id="mc-tx-settle-btn" style="min-height:36px; padding:6px 12px; border-radius:8px; border:none; background:#15803d; color:#fff; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap;">
                  Mark Paid
                </button>
              </div>
            </div>`;
        })()}

        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px;">
          <button type="button" id="mc-tx-print-btn" style="min-height:40px; border-radius:10px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-weight:600; font-size:13px; cursor:pointer;">Print</button>
          <button type="button" id="mc-tx-pdf-btn" style="min-height:40px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600; font-size:13px; cursor:pointer;">PDF Bill</button>
          <button type="button" id="mc-tx-wa-btn" style="min-height:40px; border-radius:10px; border:none; background:#15803d; color:#fff; font-weight:700; font-size:13px; cursor:pointer;">WhatsApp</button>
        </div>

        ${
          perms.canDelete
            ? `<button type="button" id="mc-tx-del-btn" class="mc-admin-delete-only" style="width:100%; margin-top:10px; min-height:38px; border-radius:10px; border:1px solid rgba(239,68,68,0.3); background:transparent; color:#dc2626; font-weight:600; font-size:12.5px; cursor:pointer;">Delete Transaction</button>`
            : ""
        }
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });

    const editDateBtn = document.getElementById("mc-tx-edit-date-btn");
    const editDateRow = document.getElementById("mc-tx-edit-date-row");
    const editDateInp = document.getElementById("mc-tx-edit-date-input");
    const saveDateBtn = document.getElementById("mc-tx-save-date-btn");
    const cancelDateBtn = document.getElementById("mc-tx-cancel-date-btn");
    if (editDateBtn && editDateRow && editDateInp) {
      const toIso = (dmy) => {
        const s = String(dmy || "").trim();
        const m1 = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m1) return `${m1[1]}-${m1[2]}-${m1[3]}`;
        const m2 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if (m2) return `${m2[3]}-${m2[2].padStart(2, "0")}-${m2[1].padStart(2, "0")}`;
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };
      const is2ndTx = /2nd\s*hand/i.test(String(tx.notes || "")) || /2nd\s*hand/i.test(String((tx.items && tx.items[0] && tx.items[0].name) || ""));
      const linkedSh = is2ndTx && typeof window.mcFindSecondHandByBill === "function" ? window.mcFindSecondHandByBill(tx) : null;
      const curDmy = is2ndTx && linkedSh ? (isPur ? (linkedSh.date || tx.txDate) : (linkedSh.soldDate || tx.txDate)) : tx.txDate;
      editDateInp.value = toIso(curDmy);
      editDateBtn.onclick = () => {
        editDateRow.style.display = "flex";
        editDateBtn.style.display = "none";
      };
      if (cancelDateBtn) {
        cancelDateBtn.onclick = () => {
          editDateRow.style.display = "none";
          editDateBtn.style.display = "";
        };
      }
      if (saveDateBtn) {
        saveDateBtn.onclick = async () => {
          const val = editDateInp.value;
          const m = val && val.match(/^(\d{4})-(\d{2})-(\d{2})$/);
          if (!m) { toast("Select a valid date.", true); return; }
          const newDmy = `${m[3]}/${m[2]}/${m[1]}`;
          saveDateBtn.disabled = true;
          saveDateBtn.textContent = "Saving...";
          try {
            if (typeof window.mcUpdateTransactionDate === "function") {
              await window.mcUpdateTransactionDate(tx.id, newDmy);
            }
            if (is2ndTx && typeof window.mcSyncSecondHandDateFromBill === "function") {
              window.mcSyncSecondHandDateFromBill(tx, newDmy);
            }
            tx.txDate = newDmy;
            const shownEl = document.getElementById("mc-tx-shown-date");
            if (shownEl) shownEl.textContent = `${is2ndTx ? (isPur ? "Bought: " : "Sold: ") : ""}${newDmy}`;
            editDateRow.style.display = "none";
            editDateBtn.style.display = "";
            renderBillsWorkspace();
            toast(`Updated date to ${newDmy}`);
          } catch (err) {
            toast(err?.message || "Could not update date", true);
          } finally {
            saveDateBtn.disabled = false;
            saveDateBtn.textContent = "Save Date";
          }
        };
      }
    }

    const settleBtn = document.getElementById("mc-tx-settle-btn");
    if (settleBtn) {
      settleBtn.onclick = async () => {
        const settleMode = document.getElementById("mc-tx-settle-mode")?.value || "Cash";
        const cleanedNotes = String(tx.notes || "")
          .replace(/(?:udhar\s*\/\s*account\s*[·,\s]*)?(?:paid|down)\s*[:\-]?\s*₹?\s*[\d,]+(?:\.\d+)?\s*[·,\s]*(?:balance\s*due|kist\s*due|udhar\s*due)\s*[:\-]?\s*₹?\s*[\d,]+(?:\.\d+)?/gi, "")
          .replace(/\s*·\s*·\s*/g, " · ")
          .replace(/^[·\s]+|[·\s]+$/g, "");
        const updatedNotes = [cleanedNotes, `Udhar Settled (${settleMode}) · Paid Full`].filter(Boolean).join(" · ");
        const updatedTx = { ...tx, paymentMethod: settleMode, notes: updatedNotes };
        settleBtn.disabled = true;
        settleBtn.textContent = "Saving...";
        const fbNow = window.mcFirebase?.getState?.();
        if (fbNow && fbNow.user && !tx._localOnly) {
          try {
            if (typeof window.mcFirebase?.markTransactionPaid === "function") {
              await window.mcFirebase.markTransactionPaid(tx.id, settleMode, updatedNotes);
            } else {
              await window.mcFirebase.saveTransaction(updatedTx);
            }
          } catch (err) {
            toast(err?.message || "Could not update in cloud", true);
            settleBtn.disabled = false;
            settleBtn.textContent = "Mark Paid";
            return;
          }
        } else {
          const cache = getCachedTransactions().map((t) => (t.id === tx.id ? updatedTx : t));
          setCachedTransactions(cache);
        }
        modal.remove();
        renderBillsWorkspace();
        toast(`Udhar marked paid (${settleMode})!`);
      };
    }

    document.getElementById("mc-tx-print-btn").onclick = () => window.print();

    document.getElementById("mc-tx-pdf-btn").onclick = () => {
      if (!window.jspdf || !window.jspdf.jsPDF) {
        window.print();
        return;
      }
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF();
      doc.setFontSize(16);
      doc.text(`MOBILE CLINIC — ${isPur ? "PURCHASE BILL" : "SALE INVOICE"}`, 14, 18);
      doc.setFontSize(11);
      doc.text(`Bill No: ${tx.billNumber}   |   Date: ${tx.txDate}`, 14, 27);
      doc.text(`${isPur ? "Saler" : "Customer"}: ${tx.partyName}${tx.partyPhone ? ` (${tx.partyPhone})` : ""}`, 14, 34);
      doc.text(`Payment: ${tx.paymentMethod}${tx.upiRef ? ` (Ref: ${tx.upiRef})` : ""}`, 14, 41);

      const rows = (tx.items || []).map((it, idx) => [
        String(idx + 1),
        it.name,
        String(it.qty),
        `Rs. ${Number(it.rate).toLocaleString("en-IN")}`,
        `Rs. ${Number(it.total).toLocaleString("en-IN")}`,
      ]);
      if (typeof doc.autoTable === "function") {
        doc.autoTable({
          startY: 48,
          head: [["#", "Item Description", "Qty", "Rate", "Amount"]],
          body: rows,
        });
      }
      const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 12 : 90;
      doc.setFontSize(13);
      doc.text(`Grand Total: Rs. ${Number(tx.totalAmount).toLocaleString("en-IN")}`, 14, finalY);
      doc.save(`${tx.billNumber}_${tx.partyName.replace(/[^a-z0-9]/gi, "_")}.pdf`);
    };

    document.getElementById("mc-tx-wa-btn").onclick = () => {
      const lines = [
        `*MOBILE CLINIC — ${isPur ? "PURCHASE BILL" : "SALE BILL"}*`,
        `Bill #: ${tx.billNumber} (${tx.txDate})`,
        `${isPur ? "Saler" : "Customer"}: ${tx.partyName}${tx.partyPhone ? ` (${tx.partyPhone})` : ""}`,
        "",
        ...(tx.items || []).map(
          (it, idx) => `${idx + 1}. ${it.name} × ${it.qty} @ Rs.${it.rate} = Rs.${it.total}`
        ),
        "",
        `*Total Amount: Rs. ${Number(tx.totalAmount).toLocaleString("en-IN")}*`,
        `Payment: ${tx.paymentMethod}${tx.upiRef ? ` (Ref: ${tx.upiRef})` : ""}`,
      ];
      if (typeof window.mcOpenWhatsAppShareModal === "function") {
        window.mcOpenWhatsAppShareModal({
          title: `Share Bill ${tx.billNumber}`,
          text: lines.join("\n"),
          phoneNumbers: tx.partyPhone ? [{ label: tx.partyName, phone: tx.partyPhone }] : [],
          filenameBase: tx.billNumber,
        });
      }
    };

    const delBtn = document.getElementById("mc-tx-del-btn");
    if (delBtn) {
      delBtn.onclick = async () => {
        const ok =
          typeof window.mcConfirmAction === "function"
            ? await window.mcConfirmAction(`Delete bill ${tx.billNumber}?`)
            : confirm(`Delete bill ${tx.billNumber}?`);
        if (!ok) return;
        const fbNow = window.mcFirebase?.getState?.();
        if (fbNow && fbNow.user && !tx._localOnly) {
          try {
            await window.mcFirebase.deleteTransaction(tx.id);
          } catch (err) {
            toast(err?.message || "Delete failed", true);
            return;
          }
        } else {
          setCachedTransactions(getCachedTransactions().filter((t) => t.id !== tx.id));
        }
        modal.remove();
        renderBillsWorkspace();
        toast("Transaction deleted");
      };
    }
  }

  // =========================================================
  // 5. HOOK INTO WORKSPACE DOCK & RENDERERS
  // =========================================================
  window.mcAutoCreateBillFromExternal = async function (spec) {
    if (!spec || !Array.isArray(spec.items) || spec.items.length === 0) return null;
    const type = spec.type === "sale" ? "sale" : "purchase";
    const partyName = String(spec.partyName || (type === "purchase" ? "Shop Purchase" : "Walk-in Customer")).trim();
    const partyPhone = String(spec.partyPhone || "").trim();
    const cleanItems = spec.items
      .map((it) => {
        const qty = Math.max(1, Number(it.qty) || 1);
        const rate = Math.max(0, Number(it.rate) || 0);
        return {
          name: String(it.name || "").trim(),
          qty,
          rate,
          total: qty * rate,
        };
      })
      .filter((it) => it.name.length > 0);
    if (cleanItems.length === 0) return null;

    const totalAmount =
      spec.totalAmount !== undefined
        ? Math.max(0, Number(spec.totalAmount) || 0)
        : cleanItems.reduce((s, it) => s + it.total, 0);

    const billNumber = generateBillNumber(type);
    const normalizeDmy = (raw) => {
      const s = String(raw || "").trim();
      const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
      const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
      if (dmy) return `${dmy[1].padStart(2, "0")}/${dmy[2].padStart(2, "0")}/${dmy[3]}`;
      return "";
    };
    const _dn3 = new Date();
    const todayDmy = `${String(_dn3.getDate()).padStart(2, "0")}/${String(_dn3.getMonth() + 1).padStart(2, "0")}/${_dn3.getFullYear()}`;
    const txDate = normalizeDmy(spec.txDate) || todayDmy;
    const savedTx = {
      id: `tx_${Date.now()}`,
      type,
      billNumber,
      partyName,
      partyPhone,
      items: cleanItems,
      totalAmount,
      paymentMethod: String(spec.paymentMethod || "Cash"),
      upiRef: String(spec.upiRef || ""),
      paymentAppSource: "Auto",
      notes: String(spec.notes || ""),
      txDate,
    };

    const fbNow = window.mcFirebase?.getState?.();
    if (fbNow && fbNow.user) {
      try {
        const newId = await window.mcFirebase.saveTransaction(savedTx);
        savedTx.id = newId;
      } catch {
        savedTx._localOnly = true;
        const cache = getCachedTransactions();
        cache.unshift(savedTx);
        setCachedTransactions(cache);
      }
    } else {
      savedTx._localOnly = true;
      const cache = getCachedTransactions();
      cache.unshift(savedTx);
      setCachedTransactions(cache);
    }

    if (sessionStorage.getItem("mc_active_workspace_tab") === "bills") {
      renderBillsWorkspace();
    }
    return savedTx;
  };

  window.mcGetAllTransactionsForRecovery = function () {
    return getEffectiveTransactions();
  };
  window.mcUpdateTransactionDate = async function (txId, newDmy) {
    const cleanId = String(txId || "").trim();
    const cleanDate = String(newDmy || "").trim();
    if (!cleanId || !cleanDate) throw new Error("Invalid bill ID or date.");
    const fbNow = window.mcFirebase?.getState?.();
    if (fbNow && fbNow.user && typeof window.mcFirebase?.updateTransactionDate === "function") {
      try {
        await window.mcFirebase.updateTransactionDate(cleanId, cleanDate);
      } catch (err) {
        const localHit = getCachedTransactions().some((t) => t.id === cleanId);
        if (!localHit) throw err;
      }
    }
    const cache = getCachedTransactions();
    let changed = false;
    const next = cache.map((t) => {
      if (t.id === cleanId) { changed = true; return { ...t, txDate: cleanDate }; }
      return t;
    });
    if (changed) setCachedTransactions(next);
    return true;
  };
  window.renderAdminWorkspace = renderAdminWorkspace;
  window.renderBillsWorkspace = renderBillsWorkspace;
  window.mcApplyRolePermissions = applyRolePermissionsToUi;

  let firebaseSubscribed = false;
  function attachFirebaseSubscription() {
    if (firebaseSubscribed) return true;
    if (window.mcFirebase && typeof window.mcFirebase.subscribe === "function") {
      firebaseSubscribed = true;
      window.mcFirebase.subscribe((fbState) => {
        renderSignInGateOverlay(fbState);
        renderRemoteLockOverlay(fbState);
        applyRolePermissionsToUi();
        handleFirstLandingRedirect(fbState);
        const curTab = sessionStorage.getItem("mc_active_workspace_tab");
        if (curTab === "admin" && fbState.isAdmin && !fbState.previewWorkerId) {
          renderAdminWorkspace();
        }
        if (curTab === "bills" && fbState.permissions?.bills !== false) {
          renderBillsWorkspace();
        }
        if (document.body.classList.contains("mc-hub-open") && typeof window.mcOpenSectionsHub === "function") {
          window.mcOpenSectionsHub(false);
        }
      });
      return true;
    }
    return false;
  }

  async function checkSharedPaymentScreenshot() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("shared_payment") !== "1") return;
      params.delete("shared_payment");
      const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : "") + window.location.hash;
      window.history.replaceState({}, "", cleanUrl);
      if (!("caches" in window)) return;
      const cache = await caches.open("mc-shared-payment");
      const resp = await cache.match("/__shared_payment_image__");
      if (!resp) return;
      const blob = await resp.blob();
      await cache.delete("/__shared_payment_image__");
      if (!blob || !blob.size) return;
      const file = new File([blob], "shared-payment.png", { type: blob.type || "image/png" });
      const billsDockBtn = document.querySelector('#mc-app-dock [data-tab="bills"], #mc-app-dock .mc-dock-item[data-tab-id="bills"]');
      if (typeof window.switchIsolatedWorkspace === "function") {
        window.switchIsolatedWorkspace("bills");
      } else if (billsDockBtn) {
        billsDockBtn.click();
      }
      if (typeof window.mcOpenShareDestinationModal === "function") {
        setTimeout(() => window.mcOpenShareDestinationModal(file), 200);
      } else {
        setTimeout(() => window.mcOpenPaymentAppImportModal(file), 220);
      }
    } catch {}
  }

  function bootAdminBilling() {
    applyRolePermissionsToUi();
    if (!attachFirebaseSubscription()) {
      window.addEventListener("mc-firebase-state", () => attachFirebaseSubscription(), { once: true });
      setTimeout(() => attachFirebaseSubscription(), 300);
      setTimeout(() => attachFirebaseSubscription(), 1200);
    }
    setTimeout(() => checkSharedPaymentScreenshot(), 250);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAdminBilling);
  } else {
    bootAdminBilling();
  }
})();