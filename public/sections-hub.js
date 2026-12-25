// =========================================================
// MOBILE CLINIC — 4-SECTION HUB, BACK-BUTTON GUARD,
// SECTION-SCOPED FIXED SALERS MANAGER (NO KYC),
// CUSTOMER VS SALER QUICK-SALE SHEET (ADMIN KHATA/KIST CONTROL)
// & DAILY SALER / PURCHASER PDF STATEMENT GENERATOR
// =========================================================
(function () {
  const MC_SECTION_KEY = "mc_active_section_v1";
  const MC_LOCAL_TX_KEY = "mc_bills_transactions_cache_v1";
  const MC_SECTION_SALERS_KEY = "mc_section_salers_v1";

  // Pre-seeded ONLY for Mobile Phones — Folders & Parts start empty for user to add their own!
  const DEFAULT_MOBILE_SALERS = [
    "Durgaji Ateli",
    "Puranmal & Company",
    "Kailashchand & Brothers",
    "Single Brothers",
    "Shree Vinayak Distribution",
    "Naveen Agency",
    "Mittal Mobile",
    "Laxmi Enterprises",
    "MM Electronics",
    "Deepak Soni Online"
  ];

  let lastBackPressAt = 0;
  let guardInstalled = false;
  let activeSection = localStorage.getItem(MC_SECTION_KEY) || "hub"; // "hub" | "mobile" | "parts" | "folders" | "khata_center"
  const navBackStack = []; // [{ section, dockId }]

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtInr(n) {
    return "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
  }

  function isDark() {
    return typeof window.isDarkModeActive === "function"
      ? window.isDarkModeActive()
      : document.body.classList.contains("dark-mode");
  }

  function getPerms() {
    return typeof window.mcGetEffectivePermissions === "function"
      ? window.mcGetEffectivePermissions()
      : {
          sectionMobile: true,
          sectionParts: true,
          sectionFolders: true,
          sectionKhata: true,
          khata: true,
          folders: true,
          stock: true,
          delhi: true,
          restock: true,
          secondhand: true,
          bills: true,
          viewCostPrice: true,
          canDelete: true
        };
  }

  function isAdmin() {
    return typeof window.mcIsShopAdmin === "function" && window.mcIsShopAdmin();
  }

  // Khata & Kist is strictly Admin-only (never opens on staff phones)
  function canAccessKhata() {
    return isAdmin();
  }
  window.mcCanAccessKhata = canAccessKhata;

  // Item selling popup directly creates bills / Kist entries — Admin-only unless explicitly enabled for staff
  function canOpenSellPopup() {
    if (isAdmin()) return true;
    const p = getPerms();
    return p.allowSellPopup === true;
  }
  window.mcCanOpenSellPopup = canOpenSellPopup;

  function toast(msg, isError = false) {
    if (typeof window.mcShowToast === "function") window.mcShowToast(msg, isError);
  }

  function lockWithPin() {
    if (typeof window.lockMobileClinicNow === "function") {
      window.lockMobileClinicNow();
    } else if (window.mcFirebase?.signOut) {
      window.mcFirebase.signOut();
    }
  }

  // =========================================================
  // 0. SECTION-SCOPED FIXED SALERS STORE (mobile / folders / parts)
  //    Mobile has the 10 pre-seeded salers; Folders & Parts start empty!
  // =========================================================
  function normalizeSalerSection(sec) {
    const s = String(sec || "").toLowerCase();
    if (s.includes("folder") || s.includes("display")) return "folders";
    if (s.includes("part") || s.includes("accessor") || s.includes("panel") || s.includes("battery") || s.includes("cable") || s.includes("headphone")) return "parts";
    return "mobile";
  }

  function loadSalersStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(MC_SECTION_SALERS_KEY) || "null");
      if (raw && typeof raw === "object") {
        return {
          mobile: Array.isArray(raw.mobile) ? raw.mobile : [],
          folders: Array.isArray(raw.folders) ? raw.folders : [],
          parts: Array.isArray(raw.parts) ? raw.parts : []
        };
      }
    } catch {}

    // One-time initialization: seed the 10 fixed salers ONLY in mobile!
    const seeded = {
      mobile: DEFAULT_MOBILE_SALERS.map((name, idx) => ({
        id: `mob_seed_${idx + 1}`,
        name,
        phone: "",
        note: ""
      })),
      folders: [],
      parts: []
    };
    saveSalersStore(seeded);
    return seeded;
  }

  function saveSalersStore(store, skipCloud = false) {
    try {
      localStorage.setItem(MC_SECTION_SALERS_KEY, JSON.stringify(store));
    } catch {}
    if (!skipCloud && window.mcFirebase && typeof window.mcFirebase.saveShopList === "function" && window.mcFirebase.getState?.()?.user) {
      void window.mcFirebase.saveShopList("section_salers", { mapData: store });
    }
  }

  window.mcApplyCloudSectionSalers = function (cloudStore) {
    if (!cloudStore || typeof cloudStore !== "object") return;
    const normalized = {
      mobile: Array.isArray(cloudStore.mobile) ? cloudStore.mobile : [],
      folders: Array.isArray(cloudStore.folders) ? cloudStore.folders : [],
      parts: Array.isArray(cloudStore.parts) ? cloudStore.parts : []
    };
    saveSalersStore(normalized, true);
  };

  function normalizeSalerRole(role) {
    const r = String(role || "").toLowerCase();
    if (r === "purchaser" || r === "buyer") return "purchaser";
    if (r === "both") return "both";
    return "saler";
  }

  function getSectionSalers(section, roleFilter = "all") {
    const store = loadSalersStore();
    const normList = (arr, secKey) =>
      (arr || []).map((e) => ({ ...e, role: normalizeSalerRole(e.role), section: secKey }));
    let result = [];
    if (section === "all") {
      const seen = new Set();
      ["mobile", "folders", "parts"].forEach((k) => {
        normList(store[k], k).forEach((entry) => {
          const key = String(entry.name || "").trim().toLowerCase();
          if (!key || seen.has(key)) return;
          seen.add(key);
          result.push(entry);
        });
      });
    } else {
      const secKey = normalizeSalerSection(section);
      result = normList(store[secKey], secKey);
    }
    if (roleFilter === "saler") {
      return result.filter((e) => e.role === "saler" || e.role === "both");
    }
    if (roleFilter === "purchaser") {
      return result.filter((e) => e.role === "purchaser" || e.role === "both");
    }
    return result;
  }

  function getSectionSalerNames(section, roleFilter = "all") {
    return getSectionSalers(section, roleFilter).map((e) => e.name);
  }

  function addSectionSaler(section, data) {
    const cleanName = String(data?.name || "").trim();
    if (!cleanName) return null;
    const secKey = normalizeSalerSection(section);
    const role = normalizeSalerRole(data?.role);
    const store = loadSalersStore();
    const exists = store[secKey].find((e) => e.name.trim().toLowerCase() === cleanName.toLowerCase());
    if (exists) {
      if (data.phone !== undefined) exists.phone = String(data.phone || "").trim();
      if (data.note !== undefined) exists.note = String(data.note || "").trim();
      if (data.role !== undefined) exists.role = role;
      saveSalersStore(store);
      return exists;
    }
    const entry = {
      id: `${secKey}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: cleanName,
      phone: String(data?.phone || "").trim(),
      note: String(data?.note || "").trim(),
      role
    };
    store[secKey].push(entry);
    saveSalersStore(store);
    return entry;
  }

  function updateSectionSaler(section, id, data) {
    const secKey = normalizeSalerSection(section);
    const store = loadSalersStore();
    const target = store[secKey].find((e) => String(e.id) === String(id));
    if (!target) return null;
    const cleanName = String(data?.name || "").trim();
    if (cleanName) target.name = cleanName;
    target.phone = String(data?.phone || "").trim();
    target.note = String(data?.note || "").trim();
    if (data?.role !== undefined) target.role = normalizeSalerRole(data.role);
    saveSalersStore(store);
    return target;
  }

  function deleteSectionSaler(section, id) {
    const secKey = normalizeSalerSection(section);
    const store = loadSalersStore();
    store[secKey] = store[secKey].filter((e) => String(e.id) !== String(id));
    saveSalersStore(store);
  }

  window.mcGetSectionSalers = getSectionSalers;
  window.mcGetSectionSalerNames = getSectionSalerNames;
  window.mcAddSectionSaler = addSectionSaler;
  window.mcUpdateSectionSaler = updateSectionSaler;
  window.mcDeleteSectionSaler = deleteSectionSaler;

  // Clean Manage Salers & Purchasers modal (separate Salers vs Purchasers tabs, NO confusing nested toggle!)
  window.mcOpenSalersManager = function (initialSection = "mobile", onChanged = null, initialRole = "saler") {
    document.getElementById("mc-salers-manager-modal")?.remove();
    let curSec = normalizeSalerSection(initialSection);
    let activeRole = initialRole === "purchaser" ? "purchaser" : "saler";
    let editingId = null;

    const secLabels = {
      mobile: "Mobile Phones",
      folders: "Folders & Displays",
      parts: "Parts & Accessories"
    };

    const roleMeta = {
      saler: { label: "Saler", plural: "Salers", accent: "#0f766e", bg: "rgba(15,118,110,0.14)", color: "#0f766e" },
      purchaser: { label: "Purchaser", plural: "Purchasers", accent: "#1d4ed8", bg: "rgba(29,78,216,0.14)", color: "#1d4ed8" },
      both: { label: "Both", plural: "Both", accent: "#b45309", bg: "rgba(217,119,6,0.16)", color: "#b45309" }
    };

    const modal = document.createElement("div");
    modal.id = "mc-salers-manager-modal";
    modal.className = "mc-sheet-overlay";
    modal.style.zIndex = "10175";

    const close = () => {
      modal.remove();
      if (typeof onChanged === "function") onChanged();
    };

    function render() {
      const dark = isDark();
      const allSecList = getSectionSalers(curSec, "all");
      const salerCount = allSecList.filter((s) => s.role === "saler" || s.role === "both").length;
      const purchaserCount = allSecList.filter((s) => s.role === "purchaser" || s.role === "both").length;
      const list = getSectionSalers(curSec, activeRole);
      const editingItem = editingId ? allSecList.find((s) => String(s.id) === String(editingId)) : null;
      const rmActive = roleMeta[activeRole];
      const nameLabel = activeRole === "purchaser" ? "Purchaser / Buyer Name *" : "Saler / Shop Name *";
      const namePlaceholder = activeRole === "purchaser" ? "e.g., Rahul Mobile Shop" : "e.g., Sharma Display House";
      const formTitle = editingItem
        ? `Edit ${rmActive.label}`
        : `Add ${rmActive.label}`;
      const listHeading = `${esc(secLabels[curSec])} ${rmActive.plural} (${list.length})`;

      modal.innerHTML = `
        <div class="mc-sheet-card" role="dialog" aria-modal="true" style="max-width:480px; max-height:92vh; overflow-y:auto;">
          <div class="mc-sheet-head">
            <div>
              <h3 class="mc-sheet-title">Salers &amp; Purchasers</h3>
              <p class="mc-sheet-sub">${activeRole === "saler" ? "People you buy stock from." : "Regular buyers you sell stock to."}</p>
            </div>
            <button type="button" class="mc-sheet-close" id="mc-sm-close" aria-label="Close">✕</button>
          </div>

          <!-- Section toggle -->
          <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; padding:4px; border-radius:11px; background:${dark ? "#0f172a" : "#f1f5f9"}; margin-bottom:10px;">
            ${["mobile", "folders", "parts"]
              .map(
                (s) => `
              <button type="button" class="mc-sm-tab" data-sec="${s}" style="border:none; border-radius:8px; padding:8px 6px; font-size:12px; font-weight:800; cursor:pointer; background:${curSec === s ? "#0f766e" : "transparent"}; color:${curSec === s ? "#fff" : "var(--muted)"};">
                ${s === "mobile" ? "Mobile" : s === "folders" ? "Folders" : "Parts"}
              </button>`
              )
              .join("")}
          </div>

          <!-- Role toggle: Salers vs Purchasers only -->
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:12px;">
            ${[
              { key: "saler", label: `Salers · Buy From (${salerCount})` },
              { key: "purchaser", label: `Purchasers · Sell To (${purchaserCount})` }
            ]
              .map(
                (rf) => `
              <button type="button" class="mc-sm-role-filter" data-role="${rf.key}" style="border:1px solid ${activeRole === rf.key ? roleMeta[rf.key].accent : "var(--border-subtle)"}; border-radius:10px; padding:9px 8px; font-size:12px; font-weight:800; cursor:pointer; background:${activeRole === rf.key ? roleMeta[rf.key].accent : "transparent"}; color:${activeRole === rf.key ? "#fff" : "var(--muted)"};">
                ${rf.label}
              </button>`
              )
              .join("")}
          </div>

          <!-- Add / Edit Form -->
          <form id="mc-sm-form" style="display:flex; flex-direction:column; gap:8px; padding:12px; border-radius:12px; background:${dark ? "#0f172a" : "#f8fafc"}; border:none; margin-bottom:14px;">
            <div style="font-size:12.5px; font-weight:800; color:${rmActive.accent};">
              ${formTitle}
            </div>
            <div class="mc-field-row">
              <div class="mc-field">
                <label for="mc-sm-name">${nameLabel}</label>
                <input id="mc-sm-name" type="text" required placeholder="${namePlaceholder}" value="${esc(editingItem?.name || "")}" />
              </div>
              <div class="mc-field">
                <label for="mc-sm-phone">Phone # (optional)</label>
                <input id="mc-sm-phone" type="tel" placeholder="10-digit number" value="${esc(editingItem?.phone || "")}" />
              </div>
            </div>
            <div class="mc-field">
              <label for="mc-sm-note">City / Note (optional)</label>
              <input id="mc-sm-note" type="text" placeholder="e.g., Delhi Karol Bagh / Narnaul" value="${esc(editingItem?.note || "")}" />
            </div>
            <div style="display:flex; gap:8px; justify-content:flex-end;">
              ${editingItem ? `<button type="button" id="mc-sm-cancel-edit" class="mc-btn-secondary" style="padding:8px 14px;">Cancel</button>` : ""}
              <button type="submit" class="mc-btn-primary" style="padding:8px 16px; background:${rmActive.accent};">${editingItem ? "Save Changes" : `Add ${rmActive.label}`}</button>
            </div>
          </form>

          <!-- List -->
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="font-size:12.5px;">${listHeading}</strong>
          </div>
          <div style="display:flex; flex-direction:column; gap:7px; max-height:260px; overflow-y:auto;">
            ${
              list.length === 0
                ? `<div style="padding:18px 12px; text-align:center; border-radius:12px; background:${dark ? "#0f172a" : "#f8fafc"}; color:var(--muted); font-size:12.5px;">
                    No ${rmActive.plural.toLowerCase()} added for ${esc(secLabels[curSec])} yet.<br/>Use the form above to add one.
                  </div>`
                : list
                    .map((s) => {
                      const isBoth = normalizeSalerRole(s.role) === "both";
                      return `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:10px 12px; border-radius:11px; border:1px solid var(--border-subtle); background:${dark ? "#111827" : "#fff"};">
                  <div style="min-width:0;">
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                      <span style="font-size:13.5px; font-weight:800; overflow:hidden; text-overflow:ellipsis;">${esc(s.name)}</span>
                      ${isBoth ? `<span style="font-size:10px; font-weight:800; padding:2px 7px; border-radius:999px; background:${roleMeta.both.bg}; color:${roleMeta.both.color};">Both</span>` : ""}
                    </div>
                    ${s.phone || s.note ? `<div style="font-size:11.5px; color:var(--muted);">${[s.phone, s.note].filter(Boolean).map(esc).join(" · ")}</div>` : ""}
                  </div>
                  <div style="display:flex; gap:6px; flex-shrink:0;">
                    <button type="button" class="mc-sm-edit" data-id="${esc(s.id)}" style="border:1px solid var(--border-subtle); background:var(--input-bg); color:var(--text); padding:5px 10px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer;">Edit</button>
                    <button type="button" class="mc-sm-del" data-id="${esc(s.id)}" style="border:1px solid rgba(220,38,38,0.3); background:transparent; color:#dc2626; padding:5px 9px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer;">Del</button>
                  </div>
                </div>`;
                    })
                    .join("")
            }
          </div>
        </div>
      `;

      modal.querySelector("#mc-sm-close").onclick = close;
      modal.querySelectorAll(".mc-sm-tab").forEach((b) => {
        b.onclick = () => {
          curSec = b.dataset.sec;
          editingId = null;
          render();
        };
      });
      modal.querySelectorAll(".mc-sm-role-filter").forEach((b) => {
        b.onclick = () => {
          activeRole = b.dataset.role === "purchaser" ? "purchaser" : "saler";
          editingId = null;
          render();
        };
      });
      modal.querySelector("#mc-sm-cancel-edit")?.addEventListener("click", () => {
        editingId = null;
        render();
      });
      modal.querySelector("#mc-sm-form").onsubmit = (e) => {
        e.preventDefault();
        const name = modal.querySelector("#mc-sm-name").value.trim();
        const phone = modal.querySelector("#mc-sm-phone").value.trim();
        const note = modal.querySelector("#mc-sm-note").value.trim();
        if (!name) return;
        if (editingId) {
          const existing = getSectionSalers(curSec, "all").find((s) => String(s.id) === String(editingId));
          const preservedRole = existing?.role === "both" ? "both" : activeRole;
          updateSectionSaler(curSec, editingId, { name, phone, note, role: preservedRole });
          toast(`Updated ${rmActive.label.toLowerCase()} "${name}"`);
          editingId = null;
        } else {
          addSectionSaler(curSec, { name, phone, note, role: activeRole });
          toast(`Added "${name}" as ${rmActive.label}`);
        }
        if (typeof onChanged === "function") onChanged();
        render();
      };
      modal.querySelectorAll(".mc-sm-edit").forEach((btn) => {
        btn.onclick = () => {
          editingId = btn.dataset.id;
          render();
          setTimeout(() => modal.querySelector("#mc-sm-name")?.focus(), 40);
        };
      });
      modal.querySelectorAll(".mc-sm-del").forEach((btn) => {
        btn.onclick = async () => {
          const ok =
            typeof window.mcConfirmAction === "function"
              ? await window.mcConfirmAction("Remove this entry from the list?")
              : true;
          if (!ok) return;
          deleteSectionSaler(curSec, btn.dataset.id);
          if (editingId === btn.dataset.id) editingId = null;
          if (typeof onChanged === "function") onChanged();
          render();
        };
      });
    }

    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    document.body.appendChild(modal);
    render();
  };

  // =========================================================
  // 1. HARDWARE / BROWSER BACK BUTTON GUARD
  // =========================================================
  const MODAL_CLOSERS = [
    "#mc-box-picker-modal",
    "#mc-rep-confirm-done",
    "#mc-mark-replace-modal",
    "#mc-replacement-list-modal",
    "#mc-voice-overlay",
    "#mc-live-imei-scanner",
    "#scanner-modal:not(.hidden)",
    "#mc-alert-modal:not(.hidden)",
    "#mc-pv-zoom-modal",
    "#mc-share-dest-modal",
    "#mc-photo-vault-modal",
    "#mc-petty-modal",
    "#mc-confirm-modal",
    "#mc-day-only-cal-modal",
    "#mc-pay-date-cal-modal",
    "#mc-quick-quality-modal",
    "#mc-finder-addstock-modal",
    "#mc-edit-folder-modal",
    "#mc-custom-folder-modal",
    "#mc-sh-edit-modal",
    "#mc-sh-sell-modal",
    "#mc-2nd-form-modal",
    "#mc-sh-docs-modal",
    "#mc-salers-manager-modal",
    "#mc-daily-party-pdf-modal",
    "#mc-quick-sell-modal",
    "#mc-agreement-form-modal",
    "#mc-full-passbook-modal",
    "#mc-fallback-passbook-modal",
    "#mc-kist-modal-overlay",
    "#mc-edit-item-overlay",
    "#mc-tx-detail-modal",
    "#mc-pay-import-modal",
    "#mc-quick-settings-modal",
    "#mc-more-nav-modal",
    "#mc-account-modal",
    "#mc-prompt-sheet-modal",
    "#mc-install-guide-modal",
    "#mc-wa-share-modal",
    "#mc-shop-folder-quick-modal",
    "#mc-add-delhi-shop-modal",
    "#mc-sold-history-modal",
    "#mc-sh-sold-history-modal",
    "#mc-adm-edit-modal",
    "#mc-adm-bill-modal",
    "#mc-pdf-preview-modal",
    "#mc-voice-search-modal",
    "#color-side-panel.open"
  ];

  function closeTopmostModalIfAny() {
    for (const sel of MODAL_CLOSERS) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const computed = window.getComputedStyle(el);
      if (computed.display === "none" || computed.visibility === "hidden") continue;
      if (el.id === "mc-voice-overlay") {
        const stopBtn = el.querySelector("#mc-voice-stop-btn");
        if (stopBtn) stopBtn.click();
        else el.remove();
        return true;
      }
      if (el.id === "mc-live-imei-scanner") {
        const closeBtn = el.querySelector("#mc-close-scanner");
        if (closeBtn) closeBtn.click();
        else el.remove();
        return true;
      }
      if (el.id === "scanner-modal" && typeof window.closeScanner === "function") {
        window.closeScanner();
        return true;
      }
      if (el.id === "mc-alert-modal" && typeof window.closeMcAlert === "function") {
        window.closeMcAlert();
        return true;
      }
      if (el.id === "color-side-panel") {
        el.classList.remove("open");
        return true;
      }
      el.remove();
      return true;
    }
    return false;
  }

  function currentNavSnapshot() {
    return { section: activeSection, dockId: activeSectionDockId || "" };
  }

  function pushBackSnapshot(snap) {
    if (!snap || !snap.section) return;
    const top = navBackStack[navBackStack.length - 1];
    if (top && top.section === snap.section && top.dockId === (snap.dockId || "")) return;
    navBackStack.push({ section: snap.section, dockId: snap.dockId || "" });
    if (navBackStack.length > 25) navBackStack.shift();
  }

  function restoreNavSnapshot(snap) {
    if (!snap || snap.section === "hub") {
      openSectionsHub(false);
      return;
    }
    if (snap.section === "bills_only") {
      activeSection = "bills_only";
      localStorage.setItem(MC_SECTION_KEY, "hub");
      hideHubOverlay();
      renderSectionBarForCustom("Purchase & Sale Bills");
      if (typeof window.switchIsolatedWorkspace === "function") {
        window.switchIsolatedWorkspace("bills");
      }
      renderSectionDock();
      return;
    }
    if (snap.section === "admin_only") {
      if (!isAdmin()) {
        openSectionsHub(false);
        return;
      }
      activeSection = "admin_only";
      hideHubOverlay();
      renderSectionBarForCustom("Admin Setup");
      if (typeof window.switchIsolatedWorkspace === "function") {
        window.switchIsolatedWorkspace("admin");
      }
      renderSectionDock();
      return;
    }
    const p = getPerms();
    const allowedMap = {
      mobile: p.sectionMobile !== false,
      parts: p.sectionParts !== false,
      folders: p.sectionFolders !== false,
      repairing: true,
      khata_center: canAccessKhata()
    };
    if (!SECTION_META[snap.section] || !allowedMap[snap.section]) {
      openSectionsHub(false);
      return;
    }
    activeSection = snap.section;
    localStorage.setItem(MC_SECTION_KEY, snap.section);
    hideHubOverlay();
    renderSectionBar();

    const items = getDockItemsForSection(snap.section);
    if (items.length > 0) {
      const target = items.find((i) => i.id === snap.dockId) || items[0];
      activeSectionDockId = target.id;
      target.run();
    }
    renderSectionDock();
  }

  function isPinLockOverlayVisible() {
    const pinEl = document.getElementById("mc-pin-lock-overlay");
    if (!pinEl) return false;
    const cs = window.getComputedStyle(pinEl);
    return cs.display !== "none" && cs.visibility !== "hidden" && cs.opacity !== "0";
  }

  function pushGuardState(forceTwo = false) {
    try {
      const state = { mcGuard: true, section: activeSection, dockId: activeSectionDockId || "", t: Date.now() };
      window.history.pushState(state, "", window.location.href);
      if (forceTwo) {
        window.history.pushState({ ...state, slot: 2 }, "", window.location.href);
      }
    } catch {}
  }

  function ensureGuardTop() {
    try {
      if (!window.history.state || !window.history.state.mcGuard) {
        pushGuardState(false);
      }
    } catch {}
  }

  function installBackButtonGuard() {
    if (guardInstalled) return;
    guardInstalled = true;
    try {
      window.history.replaceState({ mcRoot: true }, "", window.location.href);
      pushGuardState(true);
    } catch {}

    // Keep guard state active after real user taps so Chrome/Android WebView honors history interception
    document.addEventListener("pointerdown", () => {
      ensureGuardTop();
    }, { passive: true, capture: true });

    window.addEventListener("popstate", () => {
      if (isPinLockOverlayVisible()) {
        pushGuardState(false);
        return;
      }

      if (closeTopmostModalIfAny()) {
        pushGuardState(false);
        return;
      }

      // Step back one interface at a time through navigation history
      while (navBackStack.length > 0) {
        const prev = navBackStack.pop();
        if (prev && (prev.section !== activeSection || (prev.dockId || "") !== (activeSectionDockId || ""))) {
          restoreNavSnapshot(prev);
          pushGuardState(false);
          return;
        }
      }

      const curTab = sessionStorage.getItem("mc_active_workspace_tab");
      const hubVisible = document.getElementById("mc-sections-hub")?.classList.contains("active-hub");
      if (activeSection !== "hub" || (curTab === "admin" && !hubVisible)) {
        openSectionsHub(false);
        pushGuardState(false);
        return;
      }

      const now = Date.now();
      const elapsed = now - lastBackPressAt;
      // Ignore rapid accidental double-fires (< 300ms); allow exit only on intentional 2nd Back (300ms - 2200ms)
      if (elapsed >= 300 && elapsed < 2200) return;
      if (elapsed >= 2200 || lastBackPressAt === 0) {
        lastBackPressAt = now;
        toast("Press Back again to exit Mobile Clinic");
      }
      pushGuardState(false);
    });
  }

  // =========================================================
  // 2. HEADER "SECTIONS" BUTTON, SECTION BAR & HUB
  // =========================================================
  const SECTION_META = {
    mobile: { title: "Mobiles", sub: "New & 2nd Hand" },
    parts: { title: "Parts", sub: "Spares & Accessories" },
    folders: { title: "Folders", sub: "Displays & Models" },
    repairing: { title: "Repairing", sub: "Damaged Phones Log" },
    khata_center: { title: "Khata / Kist", sub: "Admin Ledger" }
  };

  function ensureHeaderSectionsButton() {
    const actionsEl = document.querySelector("header.top-bar .header-actions");
    if (!actionsEl || document.getElementById("mc-header-sections-btn")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "mc-header-sections-btn";
    btn.className = "theme-btn";
    btn.title = "Switch Section";
    btn.textContent = "Sections";
    btn.style.cssText = "font-weight:800; padding:0 11px;";
    btn.onclick = () => openSectionsHub(true);
    actionsEl.insertBefore(btn, actionsEl.firstChild);
  }

  function ensureSectionContainers() {
    const header = document.querySelector("header.top-bar");
    if (!header || !header.parentNode) return {};
    ensureHeaderSectionsButton();

    let bar = document.getElementById("mc-section-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "mc-section-bar";
      bar.className = "mc-section-bar hidden";
      header.parentNode.insertBefore(bar, header.nextSibling);
    }

    let hub = document.getElementById("mc-sections-hub");
    if (!hub) {
      hub = document.createElement("section");
      hub.id = "mc-sections-hub";
      hub.className = "mc-sections-hub hidden";
      bar.parentNode.insertBefore(hub, bar.nextSibling);
    }

    return { bar, hub };
  }

  function renderSectionBar() {
    const { bar } = ensureSectionContainers();
    if (!bar) return;

    if (activeSection === "hub") {
      bar.classList.add("hidden");
      return;
    }

    const meta = SECTION_META[activeSection] || { title: "Mobile Clinic", sub: "" };
    const salerSec = ["mobile", "parts", "folders"].includes(activeSection) ? activeSection : "mobile";
    bar.classList.remove("hidden");
    const earningsTab = ["mobile", "parts", "folders", "repairing"].includes(activeSection) ? activeSection : "all";
    bar.innerHTML = `
      <button type="button" class="mc-sec-back-btn" id="mc-sec-back-hub" aria-label="Back to sections">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        <span>Back</span>
      </button>
      <div class="mc-sec-title-wrap">
        <div class="mc-sec-title">${esc(meta.title)}</div>
        ${meta.sub ? `<div class="mc-sec-sub">${esc(meta.sub)}</div>` : ""}
      </div>
      <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
        <button type="button" class="mc-sec-icon-btn" id="mc-sec-earnings-btn" title="Daily Earnings" aria-label="Daily Earnings">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 16l2 2 4-4"/></svg>
        </button>
        <button type="button" class="mc-sec-icon-btn" id="mc-sec-salers-btn" title="Manage Salers" aria-label="Manage Salers">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        </button>
        <button type="button" class="mc-sec-icon-btn mc-sec-accent" id="mc-sec-daily-pdf-btn" title="Daily Party PDF" aria-label="Daily Party PDF">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>
        </button>
        <button type="button" class="mc-sec-icon-btn mc-sec-danger" id="mc-sec-logout-btn" title="Lock with PIN or Fingerprint" aria-label="Lock app">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        </button>
      </div>
    `;

    document.getElementById("mc-sec-back-hub").onclick = () => openSectionsHub(true);
    document.getElementById("mc-sec-earnings-btn").onclick = () => window.mcOpenDailyEarningsModal?.(earningsTab);
    document.getElementById("mc-sec-salers-btn").onclick = () => window.mcOpenSalersManager(salerSec);
    document.getElementById("mc-sec-daily-pdf-btn").onclick = () => window.mcOpenDailyPartyPdfModal(activeSection);
    document.getElementById("mc-sec-logout-btn").onclick = () => lockWithPin();
  }

  function getHubCounts() {
    const inv = Array.isArray(window.inventory) ? window.inventory : [];
    const bucketFn = typeof window.mcGetItemSectionBucket === "function" ? window.mcGetItemSectionBucket : null;
    let mobile = 0;
    let parts = 0;
    let folders = 0;
    if (bucketFn) {
      inv.forEach((it) => {
        const b = bucketFn(it);
        if (b === "mobile") mobile += 1;
        else if (b === "folders") folders += 1;
        else parts += 1;
      });
    }
    let repairsOpen = 0;
    try {
      const fb = window.mcFirebase?.getState?.();
      const jobs = Array.isArray(fb?.shopLists?.repairing_jobs?.listData)
        ? fb.shopLists.repairing_jobs.listData
        : JSON.parse(localStorage.getItem("mc_repairing_jobs_v1") || "[]");
      repairsOpen = Array.isArray(jobs) ? jobs.filter((j) => j && !j.returned).length : 0;
    } catch {}
    return { mobile, parts, folders, repairsOpen };
  }

  function getHubCardsForPermissions() {
    const p = getPerms();
    const showKhata = canAccessKhata();
    const counts = getHubCounts();
    const cards = [
      {
        id: "mobile",
        show: p.sectionMobile !== false,
        title: "Mobile Phones",
        desc: "New & 2nd hand",
        meta: counts.mobile > 0 ? `${counts.mobile} models · Stock & sales` : (showKhata ? "Stock · Kist" : "Stock & Salers"),
        accent: "#0f766e",
        tint: "linear-gradient(145deg, rgba(15,118,110,0.12), rgba(20,184,166,0.03))",
        wide: false,
        icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M10 18h4"/><circle cx="12" cy="5.5" r="0.6" fill="currentColor" stroke="none"/></svg>`
      },
      {
        id: "parts",
        show: p.sectionParts !== false,
        title: "Parts & Acc.",
        desc: "Spares & panels",
        meta: counts.parts > 0 ? `${counts.parts} items · Own salers` : "Own salers",
        accent: "#1d4ed8",
        tint: "linear-gradient(145deg, rgba(29,78,216,0.11), rgba(59,130,246,0.03))",
        wide: false,
        icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="10" height="10" rx="2"/><rect x="10" y="10" width="4" height="4" rx="0.5"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>`
      },
      {
        id: "folders",
        show: p.sectionFolders !== false,
        title: "Folders",
        desc: "Displays & boxes",
        meta: counts.folders > 0 ? `${counts.folders} cards · Box finder` : "Box & brand finder",
        accent: "#b45309",
        tint: "linear-gradient(145deg, rgba(180,83,9,0.12), rgba(245,158,11,0.03))",
        wide: false,
        icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 21 7.8 12 12.6 3 7.8 12 3"/><polyline points="3 12.2 12 17 21 12.2"/><polyline points="3 16.4 12 21.2 21 16.4"/></svg>`
      },
      {
        id: "repairing",
        show: true,
        title: "Repairing",
        desc: "Damaged phone log",
        meta: counts.repairsOpen > 0 ? `${counts.repairsOpen} pending return` : "Slip & status log",
        accent: "#6d28d9",
        tint: "linear-gradient(145deg, rgba(109,40,217,0.11), rgba(139,92,246,0.03))",
        wide: false,
        icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`
      },
      {
        id: "khata_center",
        show: showKhata,
        title: "Khata & Kist Center",
        desc: "Khatas, bills, cheques & hardbook forms",
        meta: "Admin Ledger",
        accent: "#9a3412",
        tint: "linear-gradient(135deg, rgba(154,52,18,0.11), rgba(234,88,12,0.03))",
        wide: true,
        icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9.5 8h6M9.5 12h4"/></svg>`
      }
    ];
    return cards.filter((c) => c.show);
  }

  function renderSectionsHub() {
    const { hub } = ensureSectionContainers();
    if (!hub) return;
    const p = getPerms();
    const showAdmin = isAdmin();
    const cards = getHubCardsForPermissions();
    const fb = window.mcFirebase?.getState?.();
    const previewWorker =
      fb?.previewWorkerId && Array.isArray(fb?.workers)
        ? fb.workers.find((w) => String(w.id) === String(fb.previewWorkerId))
        : null;
    const activeAdminDoc =
      fb?.user && Array.isArray(fb?.admins)
        ? fb.admins.find((a) => a.uid === fb.user.uid)
        : null;
    const rawName = previewWorker
      ? previewWorker.name
      : fb?.workerDoc?.name
      ? fb.workerDoc.name
      : activeAdminDoc?.displayName &&
        activeAdminDoc.displayName !== "Shop Owner" &&
        activeAdminDoc.displayName !== "Shop Admin"
      ? activeAdminDoc.displayName
      : fb?.user?.displayName || (fb?.user?.email ? String(fb.user.email).split("@")[0] : "");
    const cleanWord = String(rawName || "")
      .replace(/[._-]+/g, " ")
      .trim()
      .split(/\s+/)[0] || "";
    const firstWord = cleanWord ? cleanWord.charAt(0).toUpperCase() + cleanWord.slice(1) : "";

    hub.innerHTML = `
      <div class="mc-hub-head">
        <h2>${firstWord ? `Welcome, ${esc(firstWord)}` : "Choose a section"}</h2>
        <p>Pick a workspace to manage stock, repairs, or bills.</p>
      </div>

      <div class="mc-hub-grid">
        ${
          cards.length === 0
            ? `<div style="grid-column:1/-1; padding:24px; text-align:center; border:1px dashed var(--border-subtle); border-radius:16px; color:var(--muted); font-size:13.5px;">No sections are enabled for your account yet. Ask the Admin to enable access.</div>`
            : cards
                .map(
                  (c) => `
          <button type="button" class="mc-hub-card${c.wide ? " mc-hub-card-wide" : ""}" data-section="${c.id}" style="--hub-accent:${c.accent}; --hub-tint:${c.tint};">
            <span class="mc-hub-icon">${c.icon}</span>
            <span class="mc-hub-card-body">
              <span class="mc-hub-card-title">${esc(c.title)}</span>
              <span class="mc-hub-card-desc">${esc(c.desc)}</span>
              <span class="mc-hub-card-meta">${esc(c.meta)}</span>
            </span>
            ${c.wide ? `<svg class="mc-hub-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>` : ""}
          </button>`
                )
                .join("")
        }
      </div>

      ${(() => {
        const quickTools = [
          ...(p.delhi !== false ? [{
            id: "mc-hub-delhi-btn",
            title: "Delhi List",
            sub: "Restock order",
            accent: "#d97706",
            tint: "#fffbeb",
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`
          }] : []),
          {
            id: "mc-hub-replace-btn",
            title: "Replace List",
            sub: "Damaged returns",
            accent: "#e11d48",
            tint: "#fff1f2",
            badgeSlot: true,
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`
          },
          ...(p.bills !== false ? [{
            id: "mc-hub-bills-btn",
            title: "Bills",
            sub: "Sale & purchase",
            accent: "#059669",
            tint: "#ecfdf5",
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="12" y2="16"/></svg>`
          }] : []),
          {
            id: "mc-hub-salers-btn",
            title: "Manage Salers",
            sub: "Parties & numbers",
            accent: "#2563eb",
            tint: "#eff6ff",
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`
          },
          {
            id: "mc-hub-earnings-btn",
            title: "Daily Earnings",
            sub: "Today & past days",
            accent: "#0f766e",
            tint: "#f0fdfa",
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`
          },
          {
            id: "mc-hub-daily-pdf-btn",
            title: "Daily Party PDF",
            sub: "Export summary",
            accent: "#4f46e5",
            tint: "#eef2ff",
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
          },
          ...(showAdmin ? [{
            id: "mc-hub-admin-btn",
            title: "Admin Setup",
            sub: "Staff, PIN & permissions",
            accent: "#c2410c",
            tint: "#fff7ed",
            extraClass: "mc-hub-admin-btn",
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`
          }] : [])
        ];
        const isOdd = quickTools.length % 2 === 1;
        return `
          <div class="mc-hub-tools-wrap">
            <div class="mc-hub-tools-label">Quick tools</div>
            <div class="mc-hub-tools-grid">
              ${quickTools.map((t, i) => `
                <button type="button" class="mc-hub-util-btn${t.extraClass ? " " + t.extraClass : ""}${isOdd && i === quickTools.length - 1 ? " mc-hub-tool-wide" : ""}" id="${t.id}" style="--tool-accent:${t.accent}; --tool-tint:${t.tint};">
                  <span class="mc-hub-tool-icon">${t.icon}</span>
                  <span class="mc-hub-tool-text">
                    <span class="mc-hub-tool-title">${esc(t.title)}${t.badgeSlot ? ` <span class="mc-hub-tool-badge"></span>` : ""}</span>
                    <span class="mc-hub-tool-sub">${esc(t.sub)}</span>
                  </span>
                </button>
              `).join("")}
            </div>
          </div>
        `;
      })()}
    `;

    hub.querySelectorAll(".mc-hub-card").forEach((btn) => {
      btn.addEventListener("click", () => openSection(btn.dataset.section));
    });

    document.getElementById("mc-hub-delhi-btn")?.addEventListener("click", () => {
      pushBackSnapshot(currentNavSnapshot());
      activeSection = "delhi_only";
      localStorage.setItem(MC_SECTION_KEY, "hub");
      hideHubOverlay();
      renderSectionBarForCustom("Delhi Purchase List");
      activateDelhiListView("all");
      renderSectionDock();
      pushGuardState();
    });

    document.getElementById("mc-hub-replace-btn")?.addEventListener("click", () => {
      if (typeof window.mcOpenReplacementListModal === "function") {
        window.mcOpenReplacementListModal();
      }
    });
    if (typeof window.mcRefreshReplacementIndicators === "function") {
      window.mcRefreshReplacementIndicators();
    }

    document.getElementById("mc-hub-salers-btn")?.addEventListener("click", () => {
      window.mcOpenSalersManager("mobile");
    });

    document.getElementById("mc-hub-earnings-btn")?.addEventListener("click", () => {
      window.mcOpenDailyEarningsModal?.("all");
    });

    document.getElementById("mc-hub-daily-pdf-btn")?.addEventListener("click", () => {
      window.mcOpenDailyPartyPdfModal("all");
    });

    const billsBtn = document.getElementById("mc-hub-bills-btn");
    if (billsBtn) {
      billsBtn.onclick = () => {
        pushBackSnapshot(currentNavSnapshot());
        activeSection = "bills_only";
        localStorage.setItem(MC_SECTION_KEY, "hub");
        hideHubOverlay();
        renderSectionBarForCustom("Purchase & Sale Bills");
        if (typeof window.switchIsolatedWorkspace === "function") {
          window.switchIsolatedWorkspace("bills");
        }
        renderSectionDock();
        pushGuardState();
      };
    }

    const adminBtn = document.getElementById("mc-hub-admin-btn");
    if (adminBtn) {
      adminBtn.onclick = () => {
        pushBackSnapshot(currentNavSnapshot());
        hideHubOverlay();
        activeSection = "admin_only";
        renderSectionBarForCustom("Admin Setup");
        if (typeof window.switchIsolatedWorkspace === "function") {
          window.switchIsolatedWorkspace("admin");
        }
        renderSectionDock();
        pushGuardState();
      };
    }
  }

  function renderSectionBarForCustom(title) {
    const { bar } = ensureSectionContainers();
    if (!bar) return;
    bar.classList.remove("hidden");
    bar.innerHTML = `
      <button type="button" class="mc-sec-back-btn" id="mc-sec-back-hub" aria-label="Back to sections">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="15 18 9 12 15 6"/></svg>
        <span>Sections</span>
      </button>
      <div class="mc-sec-title-wrap">
        <div class="mc-sec-title">${esc(title)}</div>
      </div>
      <button type="button" class="mc-sec-logout-btn" id="mc-sec-logout-btn">Lock</button>
    `;
    document.getElementById("mc-sec-back-hub").onclick = () => openSectionsHub(true);
    document.getElementById("mc-sec-logout-btn").onclick = () => lockWithPin();
  }

  function hideAllWorkspaceViews() {
    document.querySelectorAll("#mc-secondhand-view, #mc-repairing-view, #mc-folder-finder-view, #mc-bills-view, #mc-admin-view").forEach((el) => {
      el.style.display = "none";
    });
    document.querySelectorAll("#view-inventory, #view-customers").forEach((el) => {
      el.classList.add("hidden");
      el.style.display = "";
    });
  }

  function hideHubOverlay() {
    const hub = document.getElementById("mc-sections-hub");
    if (hub) {
      hub.classList.add("hidden");
      hub.classList.remove("active-hub");
      hub.style.display = "none";
    }
    document.body.classList.remove("mc-hub-open");
  }

  function openSectionsHub(pushHistory = true) {
    if (pushHistory) navBackStack.length = 0;
    activeSection = "hub";
    activeSectionDockId = "";
    localStorage.setItem(MC_SECTION_KEY, "hub");
    window.mcActiveStockSectionScope = "all";
    document.body.classList.add("mc-hub-open");
    hideAllWorkspaceViews();

    const { bar, hub } = ensureSectionContainers();
    if (bar) bar.classList.add("hidden");
    if (hub) {
      renderSectionsHub();
      hub.classList.remove("hidden");
      hub.classList.add("active-hub");
      hub.style.display = "block";
    }
    const dock = document.getElementById("mc-app-dock");
    if (dock) dock.style.setProperty("display", "none", "important");
    if (pushHistory) pushGuardState();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.mcOpenSectionsHub = openSectionsHub;

  // =========================================================
  // 3. TAILORED BOTTOM DOCK PER SECTION
  //    (Khata/Kist tabs strictly hidden unless Admin or explicitly allowed!)
  // =========================================================
  function getDockItemsForSection(sec) {
    const p = getPerms();
    const showKhata = canAccessKhata();

    if (sec === "mobile") {
      return [
        { id: "mob_stock", label: "Phones", show: p.sectionMobile !== false, run: () => activateStockView("mobile", "all") },
        { id: "mob_add", label: "Add Stock", show: p.sectionMobile !== false && p.restock !== false, run: () => activateRestockView("mobile") },
        { id: "mob_2nd", label: "2nd Hand", show: p.sectionMobile !== false && p.secondhand !== false, run: () => window.switchIsolatedWorkspace("secondhand") },
        { id: "mob_delhi", label: "Delhi List", show: p.sectionMobile !== false && p.delhi !== false, run: () => activateDelhiListView("mobile") },
        { id: "mob_khata", label: "Khata/Kist", show: showKhata && p.sectionMobile !== false, run: () => activateKhataSection("mobile") }
      ].filter((x) => x.show);
    }
    if (sec === "parts") {
      return [
        { id: "parts_stock", label: "Stock", show: p.sectionParts !== false, run: () => activateStockView("parts", "all") },
        { id: "parts_add", label: "Add Stock", show: p.sectionParts !== false && p.restock !== false, run: () => activateRestockView("parts") },
        { id: "parts_delhi", label: "Delhi List", show: p.sectionParts !== false && p.delhi !== false, run: () => activateDelhiListView("parts") }
      ].filter((x) => x.show);
    }
    if (sec === "folders") {
      return [
        { id: "fld_stock", label: "Folders", show: p.sectionFolders !== false, run: () => activateStockView("folders", "Folder") },
        { id: "fld_finder", label: "Finder", show: p.sectionFolders !== false, run: () => window.switchIsolatedWorkspace("folders") },
        { id: "fld_delhi", label: "Delhi List", show: p.sectionFolders !== false && p.delhi !== false, run: () => activateDelhiListView("folders") }
      ].filter((x) => x.show);
    }
    if (sec === "repairing") {
      return [
        { id: "rpr_all", label: "Jobs", show: true, run: () => activateRepairingView("all") },
        { id: "rpr_add", label: "Add Phone", show: true, run: () => activateRepairingView("add") },
        { id: "rpr_returned", label: "Returned", show: true, run: () => activateRepairingView("returned") }
      ];
    }
    if (sec === "khata_center" && showKhata) {
      return [
        { id: "kc_mobile", label: "Mobile (Kist)", show: true, run: () => activateKhataSection("mobile") },
        { id: "kc_parts", label: "Parts", show: true, run: () => activateKhataSection("parts") },
        { id: "kc_folders", label: "Folders", show: true, run: () => activateKhataSection("folders") },
        { id: "kc_general", label: "General", show: true, run: () => activateKhataSection("general") }
      ];
    }
    return [];
  }

  let activeSectionDockId = "";

  function iconForDockId(id) {
    if (id.includes("khata") || id.startsWith("kc_")) {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
    }
    if (id.includes("delhi")) {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`;
    }
    if (id.includes("bills")) {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`;
    }
    if (id.includes("add")) {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
    }
    if (id.includes("finder")) {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
    }
    if (id.includes("2nd")) {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`;
    }
    if (id === "rpr_returned") {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polyline points="20 6 9 17 4 12"/></svg>`;
    }
    if (id === "rpr_all") {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`;
    }
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`;
  }

  function renderSectionDock() {
    const dock = document.getElementById("mc-app-dock");
    if (!dock) return;

    const items = getDockItemsForSection(activeSection);
    if (activeSection === "hub" || activeSection === "admin_only" || activeSection === "bills_only" || activeSection === "delhi_only" || items.length === 0) {
      dock.style.setProperty("display", "none", "important");
      return;
    }

    dock.style.setProperty("display", "flex", "important");
    dock.innerHTML = items
      .map(
        (it) => `
      <button type="button" class="mc-dock-tab ${activeSectionDockId === it.id ? "active" : ""}" data-sec-dock="${it.id}">
        <span class="mc-dock-icon-pill">${iconForDockId(it.id)}</span>
        <span style="font-size:10.5px; font-weight:600; white-space:nowrap;">${esc(it.label)}</span>
      </button>`
      )
      .join("");

    dock.querySelectorAll("[data-sec-dock]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const match = items.find((i) => i.id === btn.dataset.secDock);
        if (!match) return;
        if (activeSectionDockId !== match.id) {
          pushBackSnapshot(currentNavSnapshot());
          pushGuardState();
        }
        activeSectionDockId = match.id;
        dock.querySelectorAll(".mc-dock-tab").forEach((b) => b.classList.toggle("active", b === btn));
        match.run();
      });
    });
  }

  function activateStockView(sectionScope, catDefault = "all") {
    window.mcActiveStockSectionScope = sectionScope;
    window.mcActiveStockCatFilter = "ALL";
    window.mcActiveStockSubFilter = "";
    const invView = document.getElementById("view-inventory");
    if (invView) { invView.classList.remove("hidden"); invView.style.display = ""; }
    if (typeof window.switchIsolatedWorkspace === "function") {
      window.switchIsolatedWorkspace("stock");
    }
    setTimeout(() => {
      const h = document.querySelector("#view-inventory .mc-inventory-card h2");
      if (h) {
        const map = {
          mobile: "Mobile Phones Stock",
          parts: "Parts & Accessories Stock",
          folders: "Folders & Displays Stock",
          all: "Shop Inventory"
        };
        h.textContent = map[sectionScope] || "Shop Inventory";
      }
      const addCard = document.getElementById("item-form")?.closest(".card");
      const invCard = document.querySelector("#view-inventory .mc-inventory-card");
      if (addCard) addCard.style.setProperty("display", "none", "important");
      if (invCard) invCard.style.setProperty("display", "", "important");

      const ringBar = document.getElementById("mc-stock-ig-rings-bar");
      if (ringBar) ringBar.style.display = sectionScope === "parts" ? "" : "none";
      if (typeof window.setFilter === "function") window.setFilter("all");
      if (typeof window.setCategoryFilter === "function") window.setCategoryFilter("all");
      if (typeof window.renderTable === "function") window.renderTable();
      ensureStockTapHint(sectionScope);
      ensureFoldersQuickAddBtn(sectionScope);
    }, 80);
  }

  function activateDelhiListView(sectionScope = "all") {
    window.mcActiveStockSectionScope = sectionScope;
    window.mcActiveStockCatFilter = "ALL";
    window.mcActiveStockSubFilter = "";
    const invView = document.getElementById("view-inventory");
    if (invView) { invView.classList.remove("hidden"); invView.style.display = ""; }
    if (typeof window.switchIsolatedWorkspace === "function") {
      window.switchIsolatedWorkspace("stock");
    }
    setTimeout(() => {
      const h = document.querySelector("#view-inventory .mc-inventory-card h2");
      if (h) h.textContent = "Delhi Purchase List";
      const addCard = document.getElementById("item-form")?.closest(".card");
      const invCard = document.querySelector("#view-inventory .mc-inventory-card");
      if (addCard) addCard.style.setProperty("display", "none", "important");
      if (invCard) invCard.style.setProperty("display", "", "important");
      const ringBar = document.getElementById("mc-stock-ig-rings-bar");
      if (ringBar) ringBar.style.display = "none";
      if (typeof window.setCategoryFilter === "function") window.setCategoryFilter("all");
      if (typeof window.setFilter === "function") window.setFilter("delhi");
      if (typeof window.renderTable === "function") window.renderTable();
      ensureFoldersQuickAddBtn("delhi");
      const hint = document.getElementById("mc-stock-tap-hint");
      if (hint) {
        hint.style.display = "";
        hint.textContent = "Low-stock items to purchase from Delhi (sorted for quick ordering).";
      }
    }, 80);
  }

  function ensureFoldersQuickAddBtn(sectionScope) {
    const invCard = document.querySelector("#view-inventory .mc-inventory-card");
    if (!invCard) return;
    let btn = document.getElementById("mc-folders-quick-add-btn");
    const h = invCard.querySelector("h2");
    if (sectionScope !== "folders") {
      if (btn) btn.style.display = "none";
      return;
    }
    if (!btn && h && h.parentElement) {
      let row = h.closest(".mc-inv-head-row");
      if (!row) {
        row = document.createElement("div");
        row.className = "mc-inv-head-row";
        row.style.cssText = "display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:8px;";
        h.parentElement.insertBefore(row, h);
        row.appendChild(h);
        h.style.margin = "0";
      }
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "mc-folders-quick-add-btn";
      btn.textContent = "+ Add Folder";
      btn.style.cssText = "border:none; background:#0f766e; color:#fff; padding:9px 14px; border-radius:10px; font-weight:800; font-size:13px; cursor:pointer; white-space:nowrap;";
      btn.onclick = () => {
        if (typeof window.mcOpenShopFolderQuickAddModal === "function") {
          window.mcOpenShopFolderQuickAddModal();
        }
      };
      row.appendChild(btn);
    }
    if (btn) btn.style.display = "";
  }

  function ensureStockTapHint(sectionScope) {
    const invCard = document.querySelector("#view-inventory .mc-inventory-card");
    if (!invCard) return;
    let hint = document.getElementById("mc-stock-tap-hint");
    if (!hint) {
      hint = document.createElement("div");
      hint.id = "mc-stock-tap-hint";
      hint.className = "mc-stock-tap-hint";
      const controls = invCard.querySelector(".table-controls");
      if (controls && controls.parentNode) controls.parentNode.insertBefore(hint, controls.nextSibling);
    }
    if (!canOpenSellPopup()) {
      hint.style.display = "none";
      return;
    }
    hint.style.display = "";
    hint.textContent =
      sectionScope === "folders"
        ? "Tap a folder to sell."
        : sectionScope === "mobile"
        ? "Tap a phone for details & sell."
        : "Tap an item to sell.";
  }

  function activateRestockView(sectionScope) {
    window.mcActiveStockSectionScope = sectionScope;
    const invView = document.getElementById("view-inventory");
    if (invView) { invView.classList.remove("hidden"); invView.style.display = ""; }
    if (typeof window.switchIsolatedWorkspace === "function") {
      window.switchIsolatedWorkspace("restock");
    }
    setTimeout(() => {
      const addCard = document.getElementById("item-form")?.closest(".card");
      const invCard = document.querySelector("#view-inventory .mc-inventory-card");
      if (addCard) addCard.style.setProperty("display", "", "important");
      if (invCard) invCard.style.setProperty("display", "none", "important");

      const heading = addCard?.querySelector("h2");
      if (heading) {
        heading.textContent =
          sectionScope === "mobile"
            ? "Add / Restock Mobile Phone"
            : sectionScope === "folders"
            ? "Add / Restock Folder / Display"
            : "Add / Restock Part or Accessory";
      }

      if (typeof window.mcRenderScopedRestockPills === "function") {
        window.mcRenderScopedRestockPills(true, sectionScope);
      }
      const sel = document.getElementById("item-category");
      const hidden = document.getElementById("mc-restock-cat-sel");
      if (sectionScope === "folders") {
        if (sel) sel.value = "Folder";
        if (hidden) hidden.value = "Folder/Display";
      } else if (sectionScope === "mobile") {
        if (sel) sel.value = "Mobile Phones";
        if (hidden) hidden.value = "Mobile phones";
      } else if (sectionScope === "parts") {
        if (sel && /mobile|folder/i.test(sel.value)) sel.value = "Body Panel";
      }
      if (typeof window.toggleCategoryFields === "function") window.toggleCategoryFields();
    }, 90);
  }

  window.mcOpenSectionAddStock = function (sectionScope) {
    const targetSec = ["mobile", "parts", "folders"].includes(sectionScope) ? sectionScope : activeSection;
    pushBackSnapshot(currentNavSnapshot());
    if (["mobile", "parts", "folders"].includes(targetSec) && activeSection !== targetSec) {
      activeSection = targetSec;
      localStorage.setItem(MC_SECTION_KEY, targetSec);
      hideHubOverlay();
      renderSectionBar();
    }
    const items = getDockItemsForSection(targetSec);
    const addDock = items.find((i) => i.id.includes("_add"));
    if (addDock) activeSectionDockId = addDock.id;
    activateRestockView(targetSec);
    renderSectionDock();
    pushGuardState();
  };

  function activateKhataSection(khataSec, onReady = null) {
    if (!canAccessKhata()) {
      toast("Khata / Kist is available only on the Admin phone.", true);
      return;
    }
    window.mcActiveKhataSection = khataSec;
    const custView = document.getElementById("view-customers");
    if (custView) { custView.classList.remove("hidden"); custView.style.display = ""; }
    if (typeof window.switchIsolatedWorkspace === "function") {
      window.switchIsolatedWorkspace("khata");
    }
    setTimeout(() => {
      if (typeof window.mcApplyKhataSectionMode === "function") window.mcApplyKhataSectionMode();
      if (typeof window.renderCustomerTable === "function") window.renderCustomerTable();
      if (typeof onReady === "function") onReady();
    }, 100);
  }

  window.mcOpenMobileKhataSaleForItem = function (item) {
    if (!canAccessKhata()) {
      toast("Khata / Kist is available only on the Admin phone.", true);
      return;
    }
    if (!item) return;
    if (activeSection !== "mobile") {
      activeSection = "mobile";
      localStorage.setItem(MC_SECTION_KEY, "mobile");
      hideHubOverlay();
      renderSectionBar();
    }
    activeSectionDockId = "mob_khata";
    renderSectionDock();
    activateKhataSection("mobile", () => {
      if (typeof window.mcPrefillKhataNewSale === "function") {
        window.mcPrefillKhataNewSale(item);
      }
    });
    pushGuardState();
  };

  function activateRepairingView(mode = "all") {
    hideAllWorkspaceViews();
    if (typeof window.mcOpenRepairingWorkspace === "function") {
      window.mcOpenRepairingWorkspace(mode);
    }
  }

  function openSection(secId, pushHistory = true) {
    const p = getPerms();
    const allowedMap = {
      mobile: p.sectionMobile !== false,
      parts: p.sectionParts !== false,
      folders: p.sectionFolders !== false,
      repairing: true,
      khata_center: canAccessKhata()
    };
    if (!SECTION_META[secId] || !allowedMap[secId]) {
      openSectionsHub(pushHistory);
      return;
    }
    if (pushHistory && activeSection !== secId) {
      pushBackSnapshot(currentNavSnapshot());
    }
    activeSection = secId;
    localStorage.setItem(MC_SECTION_KEY, secId);
    hideHubOverlay();
    renderSectionBar();

    const items = getDockItemsForSection(secId);
    if (items.length > 0) {
      activeSectionDockId = items[0].id;
      items[0].run();
    }
    renderSectionDock();
    if (pushHistory) pushGuardState();
  }
  window.mcOpenSection = openSection;

  // =========================================================
  // 4. DIRECT ITEM DETAILS & QUICK SALE SHEET
  //    Toggle: [ Regular Customer ] vs [ Fixed Saler ]
  //    - Customer + Mobile: full customer details + IMEI + Kist (if allowed)
  //    - Customer + Folders/Parts: NO KYC / NO forced details!
  //    - Fixed Saler: scoped salers for THAT section (mobile vs folders vs parts)
  //      + inline Add / Edit Salers button, NO KYC, NO Kist!
  // =========================================================
  window.mcOpenItemSellSheet = function (itemId) {
    if (!canOpenSellPopup()) {
      toast("Item selling popup is locked by Admin.", true);
      return;
    }
    const list = Array.isArray(window.inventory) ? window.inventory : [];
    const item = list.find((it) => String(it.id) === String(itemId));
    if (!item) return;

    document.getElementById("mc-quick-sell-modal")?.remove();
    const dark = isDark();
    const perms = getPerms();
    const showKhata = canAccessKhata();
    const section = typeof window.mcGetItemSectionBucket === "function"
      ? window.mcGetItemSectionBucket(item)
      : "parts";
    const isMobile = section === "mobile";
    const isFolder = section === "folders";
    const itemMeta = isFolder && typeof window.mcGetItemMeta === "function" ? window.mcGetItemMeta(item) : {};
    const companyName = itemMeta.company ? String(itemMeta.company).trim() : "";

    const sectionTitle =
      section === "mobile"
        ? "Mobile Phones"
        : section === "folders"
        ? "Folders & Displays"
        : "Parts & Accessories";
    const salerSectionLabel =
      section === "mobile" ? "Mobile Purchaser" : section === "folders" ? "Folder Purchaser" : "Parts Purchaser";

    const currentStock = Number(item.stock || 0);
    const defaultRate = Number(item.sell_price || 0);
    const buyPrice = Number(item.buy_price || 0);
    const canSeeBuy = perms.viewCostPrice !== false;

    let buyerType = "customer"; // "customer" | "saler"

    const modal = document.createElement("div");
    modal.id = "mc-quick-sell-modal";
    modal.className = "mc-sheet-overlay";
    modal.style.zIndex = "10160";

    const now = new Date();
    const curYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    modal.innerHTML = `
      <div class="mc-sheet-card" role="dialog" aria-modal="true">
        <div class="mc-sheet-head">
          <div style="min-width:0;">
            <div style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.04em; color:#0f766e; margin-bottom:2px;">
              ${esc(sectionTitle)}${companyName ? ` · ${esc(companyName)}` : ""}${item.box_serial ? ` · Box #${esc(item.box_serial)}` : ""}
            </div>
            <h3 class="mc-sheet-title" style="overflow:hidden; text-overflow:ellipsis;">${esc(item.name)}</h3>
            <p class="mc-sheet-sub">
              In stock: <strong>${currentStock} pcs</strong>
              ${defaultRate > 0 ? ` · Sell: <strong>${fmtInr(defaultRate)}</strong>` : ""}
              ${canSeeBuy && buyPrice > 0 ? ` · Buy: <strong>${fmtInr(buyPrice)}</strong>` : ""}
            </p>
            ${item.compatible_models ? `<div style="font-size:13px; font-weight:700; color:var(--text); margin-top:3px;">Fits: ${esc(item.compatible_models)}</div>` : ""}
          </div>
          <div style="display:flex; gap:6px; flex-shrink:0;">
            <button type="button" id="mc-qs-edit-item" title="Edit Item" style="border:1px solid var(--border-subtle); background:var(--input-bg); color:var(--text); padding:0 10px; height:34px; border-radius:9px; font-size:12.5px; font-weight:700; cursor:pointer;">Edit</button>
            <button type="button" class="mc-sheet-close" id="mc-qs-close" aria-label="Close">✕</button>
          </div>
        </div>

        <form id="mc-quick-sell-form" class="mc-sheet-form">
          <div class="mc-qs-scroll-body">
          <!-- BUYER TYPE TOGGLE: REGULAR CUSTOMER vs FIXED SALER -->
          <div>
            <div style="font-size:11.5px; font-weight:700; color:var(--muted); margin-bottom:5px;">Selling to:</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; padding:4px; border-radius:11px; background:${dark ? "#0f172a" : "#f1f5f9"}; border:1px solid var(--border-subtle);">
              <button type="button" id="mc-qs-mode-customer" style="border:none; border-radius:8px; padding:9px 8px; font-size:12.5px; font-weight:800; cursor:pointer; background:#0f766e; color:#fff;">
                Regular Customer
              </button>
              <button type="button" id="mc-qs-mode-saler" style="border:none; border-radius:8px; padding:9px 8px; font-size:12.5px; font-weight:800; cursor:pointer; background:transparent; color:var(--muted);">
                Fixed ${esc(salerSectionLabel)}
              </button>
            </div>
          </div>

          <!-- CUSTOMER FIELDS -->
          <div id="mc-qs-customer-wrap">
            ${
              isMobile
                ? `
                <div class="mc-field-row">
                  <div class="mc-field">
                    <label for="mc-qs-cust-name">Customer name *</label>
                    <input id="mc-qs-cust-name" type="text" placeholder="e.g., Rahul Sharma" />
                  </div>
                  <div class="mc-field">
                    <label for="mc-qs-cust-phone">Mobile # (optional)</label>
                    <input id="mc-qs-cust-phone" type="tel" placeholder="10-digit number" />
                  </div>
                </div>
                ${
                  showKhata
                    ? `<div style="font-size:11.5px; color:var(--primary, #0f766e); font-weight:700; margin-top:4px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                         <span>Saving opens Khata / Kist automatically</span>
                         <button type="button" id="mc-qs-jump-khata-now" style="border:none; background:transparent; color:var(--primary, #0f766e); font-size:11.5px; font-weight:800; text-decoration:underline; cursor:pointer; padding:2px 0;">Open Khata →</button>
                       </div>`
                    : ""
                }`
                : `
                <div class="mc-field">
                  <label for="mc-qs-cust-name">Customer name (optional)</label>
                  <input id="mc-qs-cust-name" type="text" placeholder="Leave blank for Walk-in Customer" />
                  <input id="mc-qs-cust-phone" type="hidden" value="" />
                </div>`
            }
          </div>

          <!-- FIXED PURCHASER FIELDS (SCOPED TO THIS SECTION, NO KYC) -->
          <div id="mc-qs-saler-wrap" style="display:none;">
            <div class="mc-field">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                <label for="mc-qs-saler-select" style="margin:0;">Select ${esc(salerSectionLabel)} *</label>
                <button type="button" id="mc-qs-manage-salers-btn" style="border:none; background:transparent; color:#0f766e; font-size:12px; font-weight:800; cursor:pointer; padding:2px 4px;">Edit / Add Purchasers</button>
              </div>
              <select id="mc-qs-saler-select"></select>
              <div id="mc-qs-saler-chips" style="display:flex; flex-wrap:wrap; gap:5px; margin-top:7px;"></div>
              <div id="mc-qs-new-saler-box" style="display:none; flex-direction:column; gap:6px; margin-top:8px; padding:10px; border-radius:10px; background:${dark ? "#0f172a" : "#f8fafc"}; border:1px solid var(--border-subtle);">
                <input id="mc-qs-new-saler-name" type="text" placeholder="New purchaser / buyer name *" />
                <input id="mc-qs-new-saler-phone" type="tel" placeholder="Phone # (optional)" />
              </div>
            </div>
          </div>

          <div class="mc-field-row">
            <div class="mc-field">
              <label for="mc-qs-qty">Qty</label>
              <input id="mc-qs-qty" type="number" min="1" max="${Math.max(1, currentStock || 999)}" value="1" required />
            </div>
            <div class="mc-field">
              <label for="mc-qs-rate">Price (₹ each)</label>
              <input id="mc-qs-rate" type="number" min="0" value="${defaultRate || ""}" placeholder="Enter ₹" required />
            </div>
          </div>

          <div class="mc-field-row">
            <div class="mc-field">
              <label for="mc-qs-paid">Paid today (₹)</label>
              <input id="mc-qs-paid" type="number" min="0" value="${defaultRate || ""}" placeholder="Amount paid now" required />
            </div>
            <div class="mc-field">
              <label for="mc-qs-paymode">Payment mode</label>
              <select id="mc-qs-paymode">
                <option value="Cash">Cash</option>
                <option value="PhonePe">PhonePe</option>
                <option value="GPay">GPay</option>
                <option value="Paytm">Paytm</option>
                <option value="Cheque">Cheque</option>
                <option value="Udhar / Account">Udhar / Account</option>
              </select>
            </div>
          </div>

          ${
            isMobile
              ? `
              <div class="mc-field">
                <label for="mc-qs-imei">IMEI (optional)</label>
                <input id="mc-qs-imei" type="text" value="${esc(item.barcode || "")}" placeholder="15-digit IMEI" />
              </div>`
              : ""
          }

          ${
            isMobile && showKhata
              ? `
              <div id="mc-qs-kist-wrap">
                <label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; cursor:pointer; padding:4px 0;">
                  <input type="checkbox" id="mc-qs-enable-kist" />
                  <span>Sell on Kist (EMI) plan</span>
                </label>
                <div id="mc-qs-kist-fields" style="display:none; background:${dark ? "#0f172a" : "#f8fafc"}; border:1px solid var(--border-subtle); border-radius:12px; padding:10px; gap:8px; flex-direction:column;">
                  <div class="mc-field-row">
                    <div class="mc-field">
                      <label for="mc-qs-interest">Interest %</label>
                      <input id="mc-qs-interest" type="number" min="0" step="0.1" value="0" />
                    </div>
                    <div class="mc-field">
                      <label for="mc-qs-months">Total kists (months)</label>
                      <input id="mc-qs-months" type="number" min="1" value="6" />
                    </div>
                  </div>
                  <div class="mc-field">
                    <label for="mc-qs-start-month">1st kist month</label>
                    <input id="mc-qs-start-month" type="month" value="${curYM}" />
                  </div>
                </div>
              </div>`
              : ""
          }

          <div id="mc-qs-summary" style="font-size:13px; padding:10px 12px; border-radius:11px; background:${dark ? "#0f172a" : "#f0fdfa"}; border:1px solid ${dark ? "#1e293b" : "#99f6e4"}; color:${dark ? "#e2e8f0" : "#115e59"}; font-weight:600;"></div>

          <div id="mc-qs-err" class="mc-sheet-err" style="display:none;"></div>
          </div>

          <div class="mc-sheet-actions">
            <button type="button" class="mc-btn-secondary" id="mc-qs-cancel">Cancel</button>
            <button type="submit" class="mc-btn-primary" id="mc-qs-submit">Save Sale & Create Bill</button>
          </div>
        </form>

        <div id="mc-qs-done" style="display:none; flex-direction:column; gap:10px; padding:16px; overflow-y:auto;"></div>
      </div>
    `;

    document.body.appendChild(modal);

    const close = () => modal.remove();
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    document.getElementById("mc-qs-close").onclick = close;
    document.getElementById("mc-qs-cancel").onclick = close;
    document.getElementById("mc-qs-edit-item").onclick = () => {
      close();
      if (typeof window.editItem === "function") window.editItem(item.id);
    };
    document.getElementById("mc-qs-jump-khata-now")?.addEventListener("click", () => {
      close();
      if (activeSection !== "mobile") openSection("mobile");
      activeSectionDockId = "mob_khata";
      renderSectionDock();
      activateKhataSection("mobile");
    });

    const modeCustBtn = document.getElementById("mc-qs-mode-customer");
    const modeSalerBtn = document.getElementById("mc-qs-mode-saler");
    const custWrap = document.getElementById("mc-qs-customer-wrap");
    const salerWrap = document.getElementById("mc-qs-saler-wrap");
    const kistWrap = document.getElementById("mc-qs-kist-wrap");
    const salerSel = document.getElementById("mc-qs-saler-select");
    const salerChips = document.getElementById("mc-qs-saler-chips");
    const newSalerBox = document.getElementById("mc-qs-new-saler-box");
    const newSalerName = document.getElementById("mc-qs-new-saler-name");
    const newSalerPhone = document.getElementById("mc-qs-new-saler-phone");

    function populateSectionSalers(preselectName = "") {
      const salers = getSectionSalers(section, "purchaser");
      const opts = [
        `<option value="">${salers.length ? `-- Choose ${esc(salerSectionLabel)} --` : `-- No ${esc(salerSectionLabel)} added yet --`}</option>`,
        ...salers.map((s) => `<option value="${esc(s.name)}" ${preselectName && preselectName === s.name ? "selected" : ""}>${esc(s.name)}${s.phone ? ` (${esc(s.phone)})` : ""}</option>`),
        `<option value="__new__">+ Add New ${esc(salerSectionLabel)}...</option>`
      ];
      salerSel.innerHTML = opts.join("");

      if (salers.length === 0) {
        salerSel.value = "__new__";
        newSalerBox.style.display = "flex";
        salerChips.innerHTML = `<div style="font-size:11.5px; color:var(--muted);">No fixed ${esc(salerSectionLabel.toLowerCase())}s yet — enter one below or tap <strong>Edit / Add Purchasers</strong>.</div>`;
      } else {
        newSalerBox.style.display = salerSel.value === "__new__" ? "flex" : "none";
        salerChips.innerHTML = salers
          .slice(0, 6)
          .map(
            (s) =>
              `<button type="button" class="mc-qs-saler-chip" data-name="${esc(s.name)}" style="border:1px solid var(--border-subtle); background:${preselectName === s.name ? "#0f766e" : "var(--input-bg)"}; color:${preselectName === s.name ? "#fff" : "var(--text)"}; padding:4px 9px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer;">${esc(s.name)}</button>`
          )
          .join("");
        salerChips.querySelectorAll(".mc-qs-saler-chip").forEach((chip) => {
          chip.onclick = () => {
            salerSel.value = chip.dataset.name || "";
            newSalerBox.style.display = "none";
            salerChips.querySelectorAll(".mc-qs-saler-chip").forEach((c) => {
              const active = c === chip;
              c.style.background = active ? "#0f766e" : "var(--input-bg)";
              c.style.color = active ? "#fff" : "var(--text)";
              c.style.borderColor = active ? "#0f766e" : "var(--border-subtle)";
            });
          };
        });
      }
    }

    salerSel.addEventListener("change", () => {
      newSalerBox.style.display = salerSel.value === "__new__" ? "flex" : "none";
      if (salerSel.value === "__new__") newSalerName.focus();
    });

    document.getElementById("mc-qs-manage-salers-btn").onclick = () => {
      window.mcOpenSalersManager(section, () => populateSectionSalers(salerSel.value !== "__new__" ? salerSel.value : ""), "purchaser");
    };

    const qtyEl = document.getElementById("mc-qs-qty");
    const rateEl = document.getElementById("mc-qs-rate");
    const paidEl = document.getElementById("mc-qs-paid");
    const payModeEl = document.getElementById("mc-qs-paymode");
    const kistToggle = document.getElementById("mc-qs-enable-kist");
    const kistFields = document.getElementById("mc-qs-kist-fields");
    const interestEl = document.getElementById("mc-qs-interest");
    const monthsEl = document.getElementById("mc-qs-months");
    const sumEl = document.getElementById("mc-qs-summary");
    let paidTouched = false;
    paidEl.addEventListener("input", () => { paidTouched = true; updateSummary(); });
    payModeEl?.addEventListener("change", () => {
      if (payModeEl.value === "Udhar / Account") {
        paidEl.value = "0";
        paidTouched = true;
      } else if (!(kistToggle && kistToggle.checked) && Number(paidEl.value || 0) === 0) {
        paidTouched = false;
      }
      updateSummary();
    });

    function setBuyerMode(nextMode) {
      buyerType = nextMode;
      const isCust = buyerType === "customer";
      modeCustBtn.style.background = isCust ? "#0f766e" : "transparent";
      modeCustBtn.style.color = isCust ? "#fff" : "var(--muted)";
      modeSalerBtn.style.background = !isCust ? "#0f766e" : "transparent";
      modeSalerBtn.style.color = !isCust ? "#fff" : "var(--muted)";
      custWrap.style.display = isCust ? "" : "none";
      salerWrap.style.display = !isCust ? "" : "none";
      if (kistWrap) {
        kistWrap.style.display = isCust ? "" : "none";
        if (!isCust && kistToggle) {
          kistToggle.checked = false;
          if (kistFields) kistFields.style.display = "none";
        }
      }
      if (!isCust) populateSectionSalers();
      updateSummary();
    }

    modeCustBtn.onclick = () => setBuyerMode("customer");
    modeSalerBtn.onclick = () => setBuyerMode("saler");

    function updateSummary() {
      const qty = Math.max(1, Number(qtyEl.value) || 1);
      const rate = Math.max(0, Number(rateEl.value) || 0);
      const baseTotal = qty * rate;
      if (!paidTouched && !(kistToggle && kistToggle.checked)) {
        paidEl.value = baseTotal > 0 ? String(baseTotal) : "";
      }
      const paid = Math.max(0, Number(paidEl.value) || 0);
      const principal = Math.max(0, baseTotal - paid);

      if (buyerType === "customer" && isMobile && showKhata && kistToggle && kistToggle.checked && principal > 0) {
        const ratePct = Math.max(0, Number(interestEl?.value) || 0);
        const months = Math.max(1, Number(monthsEl?.value) || 1);
        const interestAmt = Math.round((principal * ratePct) / 100);
        const totalDue = principal + interestAmt;
        const perMonth = Math.ceil(totalDue / months);
        sumEl.innerHTML = `Total: <strong>${fmtInr(baseTotal + interestAmt)}</strong> · Paid: ${fmtInr(paid)} · <strong>${months} Kists of ${fmtInr(perMonth)}/mo</strong>`;
      } else {
        const isUdharMode = payModeEl?.value === "Udhar / Account";
        sumEl.innerHTML = principal > 0
          ? `Total: <strong>${fmtInr(baseTotal)}</strong> · Paid: ${fmtInr(paid)} · ${isUdharMode ? "Udhar Due" : "Balance Due"}: <strong style="color:#b45309;">${fmtInr(principal)}</strong>`
          : `Total: <strong>${fmtInr(baseTotal)}</strong> · <strong>Paid in Full</strong>`;
      }
    }

    qtyEl.addEventListener("input", updateSummary);
    rateEl.addEventListener("input", updateSummary);
    if (kistToggle) {
      kistToggle.addEventListener("change", () => {
        if (kistFields) kistFields.style.display = kistToggle.checked ? "flex" : "none";
        if (kistToggle.checked && !paidTouched) paidEl.value = "0";
        updateSummary();
      });
    }
    interestEl?.addEventListener("input", updateSummary);
    monthsEl?.addEventListener("input", updateSummary);
    setBuyerMode("customer");

    const form = document.getElementById("mc-quick-sell-form");
    const errEl = document.getElementById("mc-qs-err");
    const submitBtn = document.getElementById("mc-qs-submit");
    const doneEl = document.getElementById("mc-qs-done");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.style.display = "none";

      let partyName = "";
      let partyPhone = "";
      if (buyerType === "saler") {
        if (salerSel.value === "__new__") {
          partyName = newSalerName.value.trim();
          partyPhone = newSalerPhone.value.trim();
          if (!partyName) {
            errEl.textContent = `Please enter the new ${salerSectionLabel.toLowerCase()} name.`;
            errEl.style.display = "block";
            return;
          }
          addSectionSaler(section, { name: partyName, phone: partyPhone, role: "purchaser" });
        } else {
          partyName = salerSel.value.trim();
          if (!partyName) {
            errEl.textContent = `Please select a ${salerSectionLabel.toLowerCase()}.`;
            errEl.style.display = "block";
            return;
          }
          const matched = getSectionSalers(section, "purchaser").find((s) => s.name === partyName);
          partyPhone = matched?.phone || "";
        }
      } else {
        partyName = (document.getElementById("mc-qs-cust-name")?.value || "").trim();
        partyPhone = (document.getElementById("mc-qs-cust-phone")?.value || "").trim();
        if (isMobile && !partyName) {
          errEl.textContent = "Please enter the customer's name.";
          errEl.style.display = "block";
          return;
        }
        if (!partyName) partyName = "Walk-in Customer";
      }

      const qty = Math.max(1, Number(qtyEl.value) || 1);
      const rate = Math.max(0, Number(rateEl.value) || 0);
      const paid = Math.max(0, Number(paidEl.value) || 0);
      const payMode = document.getElementById("mc-qs-paymode").value || "Cash";
      const useKist = Boolean(buyerType === "customer" && isMobile && showKhata && kistToggle && kistToggle.checked);
      const imeiVal = isMobile ? (document.getElementById("mc-qs-imei")?.value || "").trim() : "";

      submitBtn.disabled = true;
      submitBtn.textContent = "Saving...";

      const baseTotal = qty * rate;
      const principal = Math.max(0, baseTotal - paid);
      const interestPct = useKist ? Math.max(0, Number(interestEl?.value) || 0) : 0;
      const interestAmt = useKist ? Math.round((principal * interestPct) / 100) : 0;
      const totalWithInterest = baseTotal + interestAmt;
      const remainingDue = principal + interestAmt;
      const totalKists = useKist ? Math.max(1, Number(monthsEl?.value) || 1) : 1;
      const perMonth = useKist && remainingDue > 0 ? Math.ceil(remainingDue / totalKists) : 0;
      const startMonth = useKist ? (document.getElementById("mc-qs-start-month")?.value || curYM) : null;

      const compatStr = String(item.compatible_models || "").trim();
      const rawItemName = String(item.name || "Item").trim();
      const billItemName =
        compatStr && !rawItemName.toLowerCase().includes(compatStr.toLowerCase())
          ? `${rawItemName} — ${compatStr}`
          : rawItemName;
      const labelName = qty > 1 ? `${billItemName} × ${qty}` : billItemName;

      // 1. Deduct stock
      if (typeof window.changeStock === "function" && currentStock > 0) {
        try { await window.changeStock(item.id, -Math.min(qty, currentStock)); } catch {}
      } else {
        item.stock = Math.max(0, currentStock - qty);
        if (typeof window.renderTable === "function") window.renderTable();
      }

      // 2. Save Khata/Kist record ONLY for actual Mobile Kist plans — Udhar goes strictly to Bills!
      let savedCust = null;
      if (useKist && showKhata && typeof window.mcPersistNewDirectSaleRecord === "function") {
        savedCust = await window.mcPersistNewDirectSaleRecord(
          {
            customer_name: partyName,
            customer_phone: partyPhone,
            item_name: labelName,
            imei: imeiVal,
            sold_price: totalWithInterest,
            kist_remaining: remainingDue,
            interest_rate: interestPct,
            total_kists: totalKists,
            monthly_kist_amount: perMonth,
            start_month: startMonth
          },
          section
        );
      }

      // 3. Auto-create Sale Bill
      let savedTx = null;
      if (typeof window.mcAutoCreateBillFromExternal === "function") {
        try {
          const noteParts = [
            `Section: ${sectionTitle}`,
            buyerType === "saler" ? `Fixed ${salerSectionLabel}` : "Regular Customer",
            companyName ? `Brand: ${companyName}` : "",
            imeiVal ? `IMEI: ${imeiVal}` : "",
            remainingDue > 0
              ? useKist
                ? `Down: ${fmtInr(paid)} · Kist Due: ${fmtInr(remainingDue)}`
                : `Udhar / Account · Paid: ${fmtInr(paid)} · Balance Due: ${fmtInr(remainingDue)}`
              : "Paid Full"
          ].filter(Boolean);
          savedTx = await window.mcAutoCreateBillFromExternal({
            type: "sale",
            partyName,
            partyPhone,
            items: [{ name: billItemName, qty, rate }],
            totalAmount: totalWithInterest,
            paymentMethod: remainingDue > 0 ? (useKist ? "Kist / Khata" : payMode === "Cash" ? "Udhar / Account" : payMode) : payMode,
            notes: noteParts.join(" · ")
          });
        } catch {}
      }

      const meta = {
        custName: partyName,
        phone: partyPhone,
        imei: imeiVal,
        itemName: labelName,
        regularKist: perMonth,
        currentDue: remainingDue
      };
      const billNo = savedTx?.billNumber || "";
      const _nowS = new Date();
      const todayStr = `${String(_nowS.getDate()).padStart(2, "0")}/${String(_nowS.getMonth() + 1).padStart(2, "0")}/${_nowS.getFullYear()}`;
      const showKycDocs = buyerType === "customer" && isMobile && showKhata && useKist;

      form.style.display = "none";
      doneEl.style.display = "flex";
      doneEl.innerHTML = `
        <div style="padding:12px 14px; border-radius:12px; background:${dark ? "rgba(16,185,129,0.14)" : "#ecfdf5"}; border:1px solid #6ee7b7; font-size:13.5px; line-height:1.45;">
          <strong>Sale saved${useKist && showKhata ? ` to ${esc(sectionTitle)} Khata` : " to Bills"}!</strong><br/>
          ${esc(partyName)} (${buyerType === "saler" ? esc(salerSectionLabel) : "Customer"}) · ${esc(labelName)} · <strong>${fmtInr(totalWithInterest)}</strong>
          ${billNo ? `<br/><span style="font-size:12px; opacity:0.85;">Bill #: ${esc(billNo)}</span>` : ""}
          ${remainingDue > 0 && !useKist ? `<br/><span style="font-size:12px; font-weight:700; color:#b45309;">Udhar Due: ${fmtInr(remainingDue)} — tap Paid Udhar in Bills when received</span>` : ""}
        </div>

        ${
          showKycDocs
            ? `
            <button type="button" id="mc-qsd-hardbook" class="mc-btn-primary" style="width:100%; background:#7c2d12;">
              Hardbook Form (Signature &amp; Face Photo)
            </button>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <button type="button" id="mc-qsd-cheque" class="mc-btn-secondary">Cheques &amp; Docs</button>
              <button type="button" id="mc-qsd-passbook" class="mc-btn-secondary">Khata Passbook</button>
            </div>`
            : ""
        }
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <button type="button" id="mc-qsd-bills" class="mc-btn-secondary">View / Share Bill</button>
          <button type="button" id="mc-qsd-wa" class="mc-btn-secondary" style="color:#059669; border-color:#86efac;">Share WhatsApp</button>
        </div>
        <button type="button" id="mc-qsd-daily-pdf" class="mc-btn-secondary" style="width:100%;">
          Today's PDF for ${esc(partyName)}
        </button>
        ${
          showKhata
            ? `<button type="button" id="mc-qsd-khata-go" class="mc-btn-secondary" style="width:100%;">
                Open ${esc(sectionTitle)} Khata
              </button>`
            : ""
        }
      `;

      document.getElementById("mc-qsd-hardbook")?.addEventListener("click", () => {
        if (typeof window.openCustomerAgreementFormModal === "function") {
          window.openCustomerAgreementFormModal({
            customerName: partyName,
            mobileNumber: partyPhone,
            itemName: labelName,
            imei: imeiVal,
            itemPrice: String(totalWithInterest),
            purchaseDate: todayStr,
            onSignedPng: (pngUrl) => {
              try {
                const key = partyName.trim().toLowerCase();
                const vault = JSON.parse(localStorage.getItem("mc_kist_passbook_vault_v1") || "{}");
                vault[key] = vault[key] || { bill_photos: [], cheque_photos: [], form_photos: [], person_photos: [], govt_id_photos: [] };
                vault[key].form_photos = Array.isArray(vault[key].form_photos) ? vault[key].form_photos : [];
                vault[key].form_photos.push(pngUrl);
                localStorage.setItem("mc_kist_passbook_vault_v1", JSON.stringify(vault));
              } catch {}
              if (typeof window.mcOpenWhatsAppShareModal === "function") {
                window.mcOpenWhatsAppShareModal({
                  title: `${partyName} — Hardbook Form`,
                  message: `Mobile Clinic Hardbook Agreement\nParty: ${partyName}\nItem: ${labelName}\nAmount: ₹${totalWithInterest}\nDate: ${todayStr}`,
                  phone: partyPhone,
                  imageDataUrl: pngUrl
                });
              } else {
                toast("Hardbook form saved!");
              }
            }
          });
        }
      });

      document.getElementById("mc-qsd-cheque")?.addEventListener("click", () => {
        if (typeof window.openFullKistPassbookModal === "function") {
          window.openFullKistPassbookModal(partyName, meta, "cheque_photos");
        }
      });

      document.getElementById("mc-qsd-passbook")?.addEventListener("click", () => {
        if (typeof window.openFullKistPassbookModal === "function") {
          window.openFullKistPassbookModal(partyName, meta, "passbook");
        }
      });

      document.getElementById("mc-qsd-bills").onclick = () => {
        close();
        if (typeof window.switchIsolatedWorkspace === "function") {
          window.switchIsolatedWorkspace("bills");
        }
      };

      document.getElementById("mc-qsd-wa").onclick = () => {
        const msg = [
          `*Mobile Clinic — Sale Receipt*`,
          billNo ? `Bill #: ${billNo}` : "",
          `Date: ${todayStr}`,
          `Party: ${partyName}`,
          `Item: ${labelName}`,
          `Total: ${fmtInr(totalWithInterest)}`,
          `Paid Today: ${fmtInr(paid)} (${payMode})`,
          remainingDue > 0 ? `Balance Due: ${fmtInr(remainingDue)}` : `Status: Paid Full`
        ]
          .filter(Boolean)
          .join("\n");
        if (typeof window.mcOpenWhatsAppShareModal === "function") {
          window.mcOpenWhatsAppShareModal({
            title: `Share Receipt — ${partyName}`,
            message: msg,
            phone: partyPhone
          });
        } else {
          toast("Receipt ready to share!");
        }
      };

      document.getElementById("mc-qsd-daily-pdf").onclick = () => {
        close();
        window.mcOpenDailyPartyPdfModal(section, partyName, "sale");
      };

      document.getElementById("mc-qsd-khata-go")?.addEventListener("click", () => {
        close();
        openSection(section);
        setTimeout(() => activateKhataSection(section), 60);
      });

      if (savedCust && typeof window.renderCustomerTable === "function") {
        window.renderCustomerTable();
      }
      toast(`Sale saved & Bill ${billNo || ""} created`);

      // Automatically take user to Khata/Kist when selling a mobile phone to a regular customer
      if (buyerType === "customer" && isMobile && showKhata) {
        if (activeSection !== "mobile") {
          activeSection = "mobile";
          localStorage.setItem(MC_SECTION_KEY, "mobile");
          renderSectionBar();
        }
        activeSectionDockId = "mob_khata";
        renderSectionDock();
        activateKhataSection("mobile");
        setTimeout(() => {
          close();
        }, 450);
      }
    });
  };

  // =========================================================
  // 5. DAILY SALER / PURCHASER PDF STATEMENT GENERATOR
  // =========================================================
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

  function getTodayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function formatIsoToDisplay(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  function getAllBillsMerged() {
    let local = [];
    try { local = JSON.parse(localStorage.getItem(MC_LOCAL_TX_KEY) || "[]"); } catch { local = []; }
    const fb = window.mcFirebase?.getState?.();
    const cloud = fb && Array.isArray(fb.transactions) ? fb.transactions : [];
    const seen = new Set();
    const merged = [];
    [...cloud, ...(Array.isArray(local) ? local : [])].forEach((tx) => {
      if (!tx) return;
      const key = tx.billNumber || tx.id || `${tx.partyName}_${tx.totalAmount}_${tx.txDate}`;
      if (seen.has(key)) return;
      seen.add(key);
      merged.push(tx);
    });
    return merged;
  }

  function isStockEntryTx(tx) {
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

  window.mcOpenDailyPartyPdfModal = function (defaultSection = "all", defaultParty = "ALL", defaultType = "both") {
    document.getElementById("mc-daily-party-pdf-modal")?.remove();
    const dark = isDark();
    const allTx = getAllBillsMerged();

    const buildSavedPartiesList = () => {
      const scopedNames = ["mobile", "folders", "parts"].includes(defaultSection)
        ? getSectionSalerNames(defaultSection)
        : getSectionSalerNames("all");
      const partySet = new Set(scopedNames.map((n) => String(n || "").trim()).filter(Boolean));
      // Only include defaultParty temporarily when opened explicitly from a specific bill/receipt
      if (defaultParty && defaultParty !== "ALL" && String(defaultParty).trim()) {
        partySet.add(String(defaultParty).trim());
      }
      return Array.from(partySet).sort((a, b) => a.localeCompare(b));
    };

    let allParties = buildSavedPartiesList();
    let includeStockEntries = false;

    const modal = document.createElement("div");
    modal.id = "mc-daily-party-pdf-modal";
    modal.className = "mc-sheet-overlay";
    modal.style.zIndex = "10180";

    const todayIso = getTodayIso();
    const shiftIso = (daysAgo) => {
      const dt = new Date();
      dt.setDate(dt.getDate() - daysAgo);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    };
    const datePills = [
      { label: "Today", iso: todayIso },
      { label: "Yesterday", iso: shiftIso(1) },
      { label: "2 days ago", iso: shiftIso(2) },
      { label: "3 days ago", iso: shiftIso(3) }
    ];

    modal.innerHTML = `
      <div class="mc-sheet-card" role="dialog" aria-modal="true" style="max-width:560px; max-height:92vh; overflow-y:auto;">
        <div class="mc-sheet-head">
          <div>
            <h3 class="mc-sheet-title">Daily Party PDF</h3>
            <p class="mc-sheet-sub">Saved salers &amp; purchasers only — pick a date to view or share.</p>
          </div>
          <button type="button" class="mc-sheet-close" id="mc-dp-close" aria-label="Close">✕</button>
        </div>

        <div class="mc-sheet-form" style="gap:11px;">
          <div class="mc-field">
            <label>Date</label>
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              ${datePills
                .map(
                  (dp, idx) => `
                <button type="button" class="mc-dp-pill" data-iso="${dp.iso}"
                  style="border:1px solid ${idx === 0 ? "#0f766e" : "var(--border-subtle)"}; background:${idx === 0 ? "#0f766e" : "var(--input-bg)"}; color:${idx === 0 ? "#fff" : "var(--text)"}; padding:7px 12px; border-radius:999px; font-size:12px; font-weight:700; cursor:pointer;">
                  ${dp.label}
                </button>`
                )
                .join("")}
              <button type="button" id="mc-dp-other-btn"
                style="border:1px solid var(--border-subtle); background:var(--input-bg); color:var(--text); padding:7px 12px; border-radius:999px; font-size:12px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <span id="mc-dp-custom-lbl">Pick Date</span>
              </button>
            </div>
            <input type="hidden" id="mc-dp-date" value="${todayIso}" />
          </div>

          <div class="mc-field-row">
            <div class="mc-field">
              <label for="mc-dp-type">Type</label>
              <select id="mc-dp-type">
                <option value="both" ${defaultType === "both" ? "selected" : ""}>All (Pur &amp; Sale)</option>
                <option value="purchase" ${defaultType === "purchase" ? "selected" : ""}>Purchases</option>
                <option value="sale" ${defaultType === "sale" ? "selected" : ""}>Sales</option>
              </select>
            </div>
            <div class="mc-field">
              <label for="mc-dp-party" style="display:flex; justify-content:space-between; align-items:center;">
                <span>Party</span>
                <button type="button" id="mc-dp-manage-parties" style="border:none; background:transparent; color:${dark ? "#2dd4bf" : "#0f766e"}; font-size:11px; font-weight:800; cursor:pointer; padding:0;">+ Manage</button>
              </label>
              <select id="mc-dp-party">
                <option value="ALL">All Saved Parties</option>
                ${allParties.map((p) => `<option value="${esc(p)}" ${defaultParty === p ? "selected" : ""}>${esc(p)}</option>`).join("")}
              </select>
            </div>
          </div>

          <div id="mc-dp-stock-note" style="display:none;"></div>

          <div id="mc-dp-preview" style="border:1px solid var(--border-subtle); border-radius:14px; background:${dark ? "#0f172a" : "#f8fafc"}; padding:8px; max-height:240px; overflow-y:auto; font-size:12.5px;"></div>

          <div id="mc-dp-totals" style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:7px; font-variant-numeric:tabular-nums;"></div>

          <div class="mc-sheet-actions">
            <button type="button" class="mc-btn-secondary" id="mc-dp-cancel">Close</button>
            <button type="button" class="mc-btn-primary" id="mc-dp-download">Download / Share PDF</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    document.getElementById("mc-dp-close").onclick = close;
    document.getElementById("mc-dp-cancel").onclick = close;

    const dateEl = document.getElementById("mc-dp-date");
    const typeEl = document.getElementById("mc-dp-type");
    const partyEl = document.getElementById("mc-dp-party");
    const stockNoteEl = document.getElementById("mc-dp-stock-note");
    const previewEl = document.getElementById("mc-dp-preview");
    const totalsEl = document.getElementById("mc-dp-totals");
    const dlBtn = document.getElementById("mc-dp-download");

    const rebuildPartyDropdown = () => {
      const prev = partyEl.value;
      allParties = buildSavedPartiesList();
      partyEl.innerHTML = `<option value="ALL">All Saved Parties</option>${allParties.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("")}`;
      if (prev && (prev === "ALL" || allParties.includes(prev))) {
        partyEl.value = prev;
      } else {
        partyEl.value = "ALL";
      }
    };

    document.getElementById("mc-dp-manage-parties")?.addEventListener("click", () => {
      if (typeof window.mcOpenSalersManager === "function") {
        window.mcOpenSalersManager(
          ["mobile", "folders", "parts"].includes(defaultSection) ? defaultSection : "mobile",
          () => {
            rebuildPartyDropdown();
            renderPreview();
          }
        );
      }
    });

    function computeRows() {
      const targetIso = dateEl.value;
      const targetType = typeEl.value;
      const targetParty = partyEl.value;
      const savedPartySet = new Set(allParties.map((n) => n.toLowerCase()));

      const rows = [];
      let totalPur = 0;
      let totalSale = 0;
      let hiddenStockLines = 0;
      let hiddenStockPcs = 0;

      allTx.forEach((tx) => {
        const txIso = normalizeTxDateToIso(tx.txDate);
        if (targetIso && txIso !== targetIso) return;
        const kind = tx.type === "sale" ? "sale" : "purchase";
        if (targetType !== "both" && kind !== targetType) return;
        const pName = String(tx.partyName || "").trim();
        const pLow = pName.toLowerCase();

        // Filter by party selection
        if (targetParty !== "ALL") {
          if (pLow !== targetParty.toLowerCase()) return;
        } else if (!includeStockEntries && !savedPartySet.has(pLow) && !isStockEntryTx(tx)) {
          // Skip regular walk-in retail customers in All Saved Parties mode
          return;
        }

        const isStock = isStockEntryTx(tx);
        const items = Array.isArray(tx.items) && tx.items.length ? tx.items : [{ name: tx.notes || "Bill Entry", qty: 1, rate: tx.totalAmount || 0 }];

        if (isStock && !includeStockEntries) {
          hiddenStockLines += items.length;
          hiddenStockPcs += items.reduce((s, it) => s + Math.max(1, Number(it.qty) || 1), 0);
          return;
        }

        items.forEach((it) => {
          const qty = Math.max(1, Number(it.qty) || 1);
          const rate = Math.max(0, Number(it.rate) || 0);
          const amt = Number(it.total) > 0 ? Number(it.total) : qty * rate;
          if (kind === "purchase") totalPur += amt;
          else totalSale += amt;
          rows.push({
            type: kind === "purchase" ? "Purchase" : "Sale",
            party: pName || "Stock Entry",
            billNo: tx.billNumber || "—",
            item: String(it.name || "Item").trim(),
            qty,
            rate,
            amt
          });
        });
      });

      return { rows, totalPur, totalSale, targetIso, targetParty, targetType, hiddenStockLines, hiddenStockPcs };
    }

    function renderPreview() {
      const { rows, totalPur, totalSale, targetIso, hiddenStockLines, hiddenStockPcs } = computeRows();

      if (hiddenStockLines > 0 || includeStockEntries) {
        stockNoteEl.style.display = "flex";
        stockNoteEl.style.cssText = `display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 11px; border-radius:11px; font-size:12px; font-weight:700; background:${dark ? "rgba(217,119,6,0.14)" : "#fffbeb"}; border:1px solid ${dark ? "rgba(251,191,36,0.3)" : "#fde68a"}; color:${dark ? "#fcd34d" : "#92400e"};`;
        stockNoteEl.innerHTML = includeStockEntries
          ? `<span>Showing stock entries added on ${formatIsoToDisplay(targetIso)}</span><button type="button" id="mc-dp-toggle-stock" style="border:none; background:transparent; color:inherit; font-weight:800; text-decoration:underline; cursor:pointer; white-space:nowrap;">Hide</button>`
          : `<span>${hiddenStockLines} old stock entries (${hiddenStockPcs} pcs) hidden</span><button type="button" id="mc-dp-toggle-stock" style="border:none; background:transparent; color:inherit; font-weight:800; text-decoration:underline; cursor:pointer; white-space:nowrap;">Show</button>`;
        stockNoteEl.querySelector("#mc-dp-toggle-stock").onclick = () => {
          includeStockEntries = !includeStockEntries;
          renderPreview();
        };
      } else {
        stockNoteEl.style.display = "none";
      }

      if (rows.length === 0) {
        previewEl.innerHTML = `<div style="text-align:center; padding:22px 14px; color:var(--muted); font-weight:600;">No party bills found for <strong>${formatIsoToDisplay(targetIso)}</strong>.</div>`;
        totalsEl.innerHTML = `
          <div style="padding:9px 11px; border-radius:11px; background:${dark ? "rgba(20,184,166,0.12)" : "#f0fdfa"}; border:1px solid ${dark ? "rgba(45,212,191,0.22)" : "#ccfbf1"};">
            <div style="font-size:10px; font-weight:800; color:var(--muted); text-transform:uppercase;">Items</div>
            <div style="font-size:14.5px; font-weight:800; color:${dark ? "#5eead4" : "#0f766e"};">0 lines · 0 pcs</div>
          </div>
          <div style="padding:9px 11px; border-radius:11px; background:${dark ? "rgba(30,41,59,0.6)" : "#f8fafc"}; border:1px solid var(--border-subtle);">
            <div style="font-size:10px; font-weight:800; color:var(--muted); text-transform:uppercase;">Total</div>
            <div style="font-size:14.5px; font-weight:800;">₹0</div>
          </div>
        `;
        dlBtn.disabled = true;
        dlBtn.style.opacity = "0.55";
        return;
      }

      dlBtn.disabled = false;
      dlBtn.style.opacity = "1";
      previewEl.innerHTML = `
        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead>
            <tr style="border-bottom:1px solid var(--border-subtle); text-align:left; color:var(--muted);">
              <th style="padding:5px 4px;">Type</th>
              <th style="padding:5px 4px;">Party</th>
              <th style="padding:5px 4px;">Item</th>
              <th style="padding:5px 4px; text-align:right;">Qty</th>
              <th style="padding:5px 4px; text-align:right;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `
              <tr style="border-bottom:1px solid rgba(148,163,184,0.18);">
                <td style="padding:7px 4px;">
                  <span style="display:inline-block; padding:2px 6px; border-radius:6px; font-size:10.5px; font-weight:800; background:${r.type === "Sale" ? (dark ? "rgba(16,185,129,0.2)" : "#ecfdf5") : (dark ? "rgba(217,119,6,0.2)" : "#fffbeb")}; color:${r.type === "Sale" ? (dark ? "#6ee7b7" : "#047857") : (dark ? "#fcd34d" : "#b45309")};">${r.type === "Sale" ? "Sale" : "Pur"}</span>
                </td>
                <td style="padding:7px 4px; font-weight:600;">${esc(r.party)}</td>
                <td style="padding:7px 4px;"><strong>${esc(r.item)}</strong></td>
                <td style="padding:7px 4px; text-align:right; font-weight:700;">${r.qty}</td>
                <td style="padding:7px 4px; text-align:right; font-weight:800; font-variant-numeric:tabular-nums;">${fmtInr(r.amt)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      `;

      const totalQty = rows.reduce((s, r) => s + r.qty, 0);
      totalsEl.innerHTML = `
        <div style="padding:9px 11px; border-radius:11px; background:${dark ? "rgba(20,184,166,0.14)" : "#f0fdfa"}; border:1px solid ${dark ? "rgba(45,212,191,0.26)" : "#99f6e4"};">
          <div style="font-size:10px; font-weight:800; color:${dark ? "#99f6e4" : "#0f766e"}; text-transform:uppercase;">Items</div>
          <div style="font-size:14px; font-weight:800; color:${dark ? "#5eead4" : "#0f766e"};">${rows.length} lines · ${totalQty} pcs</div>
        </div>
        ${totalPur > 0 ? `
        <div style="padding:9px 11px; border-radius:11px; background:${dark ? "rgba(217,119,6,0.14)" : "#fffbeb"}; border:1px solid ${dark ? "rgba(251,191,36,0.28)" : "#fde68a"};">
          <div style="font-size:10px; font-weight:800; color:${dark ? "#fcd34d" : "#92400e"}; text-transform:uppercase;">Purchase</div>
          <div style="font-size:14px; font-weight:800; color:${dark ? "#fbbf24" : "#b45309"};">${fmtInr(totalPur)}</div>
        </div>` : ""}
        ${totalSale > 0 ? `
        <div style="padding:9px 11px; border-radius:11px; background:${dark ? "rgba(5,150,105,0.14)" : "#ecfdf5"}; border:1px solid ${dark ? "rgba(16,185,129,0.28)" : "#a7f3d0"};${totalPur > 0 ? " grid-column:1/-1;" : ""}">
          <div style="font-size:10px; font-weight:800; color:${dark ? "#6ee7b7" : "#065f46"}; text-transform:uppercase;">Sale</div>
          <div style="font-size:14px; font-weight:800; color:${dark ? "#34d399" : "#059669"};">${fmtInr(totalSale)}</div>
        </div>` : ""}
      `;
    }

    const otherBtn = document.getElementById("mc-dp-other-btn");
    const syncDatePillUi = (iso, forceOther = false) => {
      let matched = false;
      modal.querySelectorAll(".mc-dp-pill").forEach((pill) => {
        const active = !forceOther && pill.dataset.iso === iso;
        if (active) matched = true;
        pill.style.background = active ? "#0f766e" : "var(--input-bg)";
        pill.style.color = active ? "#fff" : "var(--text)";
        pill.style.borderColor = active ? "#0f766e" : "var(--border-subtle)";
      });
      const isOtherActive = forceOther || !matched;
      if (otherBtn) {
        otherBtn.style.background = isOtherActive ? "#0f766e" : "var(--input-bg)";
        otherBtn.style.color = isOtherActive ? "#fff" : "var(--text)";
        otherBtn.style.borderColor = isOtherActive ? "#0f766e" : "var(--border-subtle)";
      }
      const lbl = document.getElementById("mc-dp-custom-lbl");
      if (lbl) lbl.textContent = matched && !forceOther ? "Pick Date" : formatIsoToDisplay(iso);
    };

    modal.querySelectorAll(".mc-dp-pill").forEach((pill) => {
      pill.onclick = () => {
        dateEl.value = pill.dataset.iso;
        syncDatePillUi(pill.dataset.iso, false);
        renderPreview();
      };
    });
    otherBtn?.addEventListener("click", () => {
      if (typeof window.mcOpenCalendarPicker === "function") {
        window.mcOpenCalendarPicker({
          value: dateEl.value || todayIso,
          required: true,
          title: "Daily Party PDF Date",
          onSelect: (iso) => {
            if (!iso) return;
            dateEl.value = iso;
            syncDatePillUi(iso, false);
            renderPreview();
          }
        });
      }
    });

    typeEl.addEventListener("change", renderPreview);
    partyEl.addEventListener("change", renderPreview);
    renderPreview();

    dlBtn.onclick = async () => {
      const { rows, totalPur, totalSale, targetIso, targetParty, targetType } = computeRows();
      if (!rows.length) return;
      const jsPdfCtor = window.jspdf?.jsPDF;
      if (!jsPdfCtor) {
        toast("PDF library not loaded yet. Please wait and try again.", true);
        return;
      }

      const displayDate = formatIsoToDisplay(targetIso);
      const doc = new jsPdfCtor({ orientation: "portrait", unit: "pt", format: "a4" });

      doc.setFillColor(15, 118, 110);
      doc.rect(0, 0, doc.internal.pageSize.getWidth(), 74, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18);
      doc.setFont(undefined, "bold");
      doc.text("Mobile Clinic — Daily Party Sheet", 36, 36);
      doc.setFontSize(10.5);
      doc.setFont(undefined, "normal");
      const typeLabel = targetType === "both" ? "Purchases & Sales" : targetType === "purchase" ? "Purchases" : "Sales";
      doc.text(`Date: ${displayDate}   |   Party: ${targetParty === "ALL" ? "All Parties" : targetParty}   |   ${typeLabel}`, 36, 56);

      doc.setTextColor(15, 23, 42);
      const body = rows.map((r, i) => [
        String(i + 1),
        r.type,
        r.party,
        r.item,
        String(r.qty),
        `Rs. ${Math.round(r.rate).toLocaleString("en-IN")}`,
        `Rs. ${Math.round(r.amt).toLocaleString("en-IN")}`
      ]);

      if (typeof doc.autoTable === "function") {
        doc.autoTable({
          startY: 92,
          head: [["#", "Type", "Party", "Item Name", "Qty", "Rate", "Amount"]],
          body,
          styles: { fontSize: 9.5, cellPadding: 6 },
          headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: "bold" },
          columnStyles: {
            0: { halign: "center", cellWidth: 26 },
            4: { halign: "right", cellWidth: 38 },
            5: { halign: "right", cellWidth: 68 },
            6: { halign: "right", cellWidth: 74, fontStyle: "bold" }
          },
          margin: { left: 32, right: 32 }
        });
      }

      const finalY = (doc.lastAutoTable?.finalY || 140) + 22;
      const totalQty = rows.reduce((s, r) => s + r.qty, 0);
      doc.setFontSize(11);
      doc.setFont(undefined, "bold");
      doc.text(`Total Items: ${rows.length} lines (${totalQty} pcs)`, 36, finalY);
      if (totalPur > 0) doc.text(`Total Purchases: Rs. ${Math.round(totalPur).toLocaleString("en-IN")}`, 36, finalY + 18);
      if (totalSale > 0) doc.text(`Total Sales: Rs. ${Math.round(totalSale).toLocaleString("en-IN")}`, 36, finalY + (totalPur > 0 ? 36 : 18));

      const safeParty = targetParty === "ALL" ? "All-Parties" : targetParty.replace(/[^a-zA-Z0-9_-]+/g, "_");
      const filename = `MobileClinic_${safeParty}_${targetIso}.pdf`;

      try {
        const blob = doc.output("blob");
        const file = new File([blob], filename, { type: "application/pdf" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `Mobile Clinic — ${targetParty === "ALL" ? "Daily Sheet" : targetParty} (${displayDate})`
          });
          toast("PDF shared!");
          return;
        }
      } catch {}

      doc.save(filename);
      toast(`PDF saved: ${filename}`);
    };
  };

  // =========================================================
  // 6. BOOTSTRAP
  // =========================================================
  function installNativeTouchGuard() {
    if (window.__mcNativeTouchGuardInstalled) return;
    window.__mcNativeTouchGuardInstalled = true;
    document.addEventListener("contextmenu", (e) => {
      const target = e.target;
      if (
        target &&
        typeof target.closest === "function" &&
        target.closest("input, textarea, [contenteditable='true'], [contenteditable=''], .mc-selectable")
      ) {
        return;
      }
      e.preventDefault();
    });
  }

  function bootSectionsHub() {
    ensureSectionContainers();
    installBackButtonGuard();
    installNativeTouchGuard();

    const fb = window.mcFirebase?.getState?.();
    if (fb && fb.user && fb.roleResolved) {
      if (isAdmin() && sessionStorage.getItem("mc_active_workspace_tab") === "admin") {
        activeSection = "admin_only";
        renderSectionBarForCustom("Admin Setup");
        renderSectionDock();
        return;
      }
    }

    if (activeSection === "hub" || !SECTION_META[activeSection]) {
      openSectionsHub(false);
    } else {
      openSection(activeSection, false);
    }
  }

  window.mcBootSectionsHub = bootSectionsHub;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(bootSectionsHub, 180));
  } else {
    setTimeout(bootSectionsHub, 180);
  }
})();
