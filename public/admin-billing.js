// =========================================================
// MOBILE CLINIC — ADMIN RBAC, REMOTE DEVICE LOCK,
// PURCHASE & SALE BILLING LEDGER & PAYMENT APP IMPORTER
// =========================================================
(function () {
  const MC_LOCAL_TX_KEY = "mc_bills_transactions_cache_v1";
  const MC_SALER_UPI_MAP_KEY = "mc_saler_upi_ids_v1";
  const MC_DEMO_BILLS_SEEDED_KEY = "mc_demo_bills_seeded_v1";

  let activeBillMode = "purchase"; // "purchase" | "sale"
  let activeTxFilter = "all"; // "all" | "purchase" | "sale"
  let draftLineItems = [{ name: "", qty: 1, rate: 0, category: "Other" }];
  let txSearchQuery = "";
  let billBuilderOpen = false;
  let billSyncStockChecked = true;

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
    } else {
      console.log(isError ? "ERR:" : "INFO:", msg);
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

  function seedSampleBillsIfNeeded() {
    try {
      if (localStorage.getItem(MC_DEMO_BILLS_SEEDED_KEY)) return;
      const existing = getCachedTransactions();
      if (existing.length > 0) {
        localStorage.setItem(MC_DEMO_BILLS_SEEDED_KEY, "1");
        return;
      }
      const todayStr = new Date().toLocaleDateString("en-IN");
      const sampleBills = [
        {
          id: "demo_bill_1",
          type: "purchase",
          billNumber: "PUR-2612-1042",
          partyName: "Durgaji Ateli",
          partyPhone: "9812045120",
          items: [
            { name: "Vivo Y20 Folder", qty: 5, rate: 1180, total: 5900 },
            { name: "Samsung A15 Back Panel", qty: 10, rate: 300, total: 3000 },
          ],
          totalAmount: 8900,
          paymentMethod: "PhonePe",
          upiRef: "435189123456",
          paymentAppSource: "PhonePe",
          notes: "Wholesale folder & panel lot",
          txDate: todayStr,
          _localOnly: true,
        },
        {
          id: "demo_bill_2",
          type: "sale",
          billNumber: "SAL-2612-2081",
          partyName: "Rahul Sharma",
          partyPhone: "9876543210",
          items: [
            { name: "iPhone 13 Display GX", qty: 1, rate: 2800, total: 2800 },
            { name: "Tempered Glass 11D", qty: 2, rate: 200, total: 400 },
          ],
          totalAmount: 3200,
          paymentMethod: "GPay",
          upiRef: "435190887766",
          paymentAppSource: "GPay",
          notes: "Counter replacement",
          txDate: todayStr,
          _localOnly: true,
        },
        {
          id: "demo_bill_3",
          type: "purchase",
          billNumber: "PUR-2612-1019",
          partyName: "Puranmal & Company",
          partyPhone: "9829011234",
          items: [
            { name: "Type-C Fast Charger 25W", qty: 20, rate: 350, total: 7000 },
            { name: "Neckband Wireless", qty: 12, rate: 450, total: 5400 },
          ],
          totalAmount: 12400,
          paymentMethod: "Cash",
          upiRef: "",
          paymentAppSource: "Manual",
          notes: "Delhi accessories restock",
          txDate: todayStr,
          _localOnly: true,
        },
      ];
      setCachedTransactions(sampleBills);
      localStorage.setItem(MC_DEMO_BILLS_SEEDED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }

  function getEffectiveTransactions() {
    seedSampleBillsIfNeeded();
    const fb = window.mcFirebase?.getState?.();
    if (fb && fb.user && Array.isArray(fb.transactions) && fb.transactions.length > 0) {
      return fb.transactions;
    }
    const cloud = fb && Array.isArray(fb.transactions) ? fb.transactions : [];
    const local = getCachedTransactions();
    if (!fb || !fb.user) return local;
    // Merge any unsynced local-only entries cleanly by billNumber
    const seen = new Set(cloud.map((t) => t.billNumber));
    return [...cloud, ...local.filter((t) => t._localOnly && !seen.has(t.billNumber))];
  }

  function getActivePermissions() {
    const fb = window.mcFirebase?.getState?.();
    if (!fb) {
      return {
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

  function applyRolePermissionsToUi() {
    const fb = window.mcFirebase?.getState?.();
    const perms = getActivePermissions();
    const isAdminActual = Boolean(fb && fb.isAdmin);
    const isPreviewingWorker = Boolean(fb && fb.isAdmin && fb.previewWorkerId);

    document.body.classList.toggle("mc-hide-cost-prices", !perms.viewCostPrice);
    document.body.classList.toggle("mc-block-delete", !perms.canDelete);

    // Ensure cost-price / profit masking CSS is active
    if (!document.getElementById("mc-rbac-css")) {
      const st = document.createElement("style");
      st.id = "mc-rbac-css";
      st.textContent = `
        body.mc-remotely-locked > *:not(#mc-remote-lock-overlay) { display:none !important; }
        body.mc-block-delete .delete-btn,
        body.mc-block-delete button[onclick*="deleteSecondHandRecord"],
        body.mc-block-delete button[onclick*="mcDeleteFolderCard"],
        body.mc-block-delete button[onclick*="deleteCustomerRecord"],
        body.mc-block-delete button[onclick*="deleteItem"],
        body.mc-block-delete .mc-admin-delete-only {
          display: none !important;
        }
        body.mc-hide-cost-prices .mc-cost-sensitive {
          filter: blur(5px) !important;
          user-select: none !important;
          pointer-events: none !important;
        }
        body.mc-hide-cost-prices #delhi-budget,
        body.mc-hide-cost-prices #buy-price,
        body.mc-hide-cost-prices .mc-sh-profit-box {
          display: none !important;
        }
      `;
      document.head.appendChild(st);
    }

    // Update dock visibility based on permissions (supports 5-tab dock + More sheet)
    const dock = document.getElementById("mc-app-dock");
    if (dock) {
      dock.querySelectorAll(".mc-dock-tab").forEach((btn) => {
        const tabId = btn.dataset.mcTab;
        if (tabId === "more" || tabId === "admin") {
          btn.style.display = "flex";
          return;
        }
        const allowed = perms[tabId] !== false;
        btn.style.display = allowed ? "flex" : "none";
      });

      const currentTab = sessionStorage.getItem("mc_active_workspace_tab") || "khata";
      if (currentTab !== "admin" && perms[currentTab] === false) {
        const firstAllowed = ["khata", "bills", "stock", "folders", "secondhand", "delhi", "restock"].find(
          (id) => perms[id] !== false
        );
        if (firstAllowed && typeof window.switchIsolatedWorkspace === "function") {
          window.switchIsolatedWorkspace(firstAllowed);
        }
      }
    }

    // Hide/show top scan button & preview banner
    renderHeaderAccountPill(fb);
    renderWorkerPreviewBanner(fb, isPreviewingWorker);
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
      accountWrap.onclick = () => {
        if (typeof window.switchIsolatedWorkspace === "function") {
          window.switchIsolatedWorkspace("admin");
        }
      };
      return;
    }

    if (!fb.user) {
      accountWrap.textContent = "Sign In";
      accountWrap.title = "Sign in with Google (Admin or Staff)";
      accountWrap.onclick = async () => {
        if (!window.mcFirebase?.signInWithGoogle) {
          toast("Google sign-in is loading — please try again.", true);
          return;
        }
        try {
          await window.mcFirebase.signInWithGoogle();
        } catch (err) {
          toast(err?.message || "Google sign-in failed", true);
        }
      };
      return;
    }

    const shortName = String(fb.workerDoc?.name || fb.user.displayName || "Account").split(" ")[0];
    const label = fb.isAdmin
      ? fb.previewWorkerId
        ? "Preview"
        : "👑 Admin"
      : fb.isRegisteredWorker
      ? shortName
      : "Account";

    accountWrap.textContent = label;
    accountWrap.title = fb.user.email || "Account & Security";
    accountWrap.onclick = () => {
      if (fb.isAdmin && typeof window.switchIsolatedWorkspace === "function") {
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
        <button type="button" id="mc-acc-signout-btn" style="width:100%; min-height:44px; border:none; border-radius:10px; background:#ef4444; color:#fff; font-weight:700; cursor:pointer;">Sign Out</button>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });
    document.getElementById("mc-acc-signout-btn").onclick = async () => {
      await window.mcFirebase?.signOut?.();
      modal.remove();
    };
  }

  // =========================================================
  // 2. ADMIN WORKER MANAGEMENT & LOCK CONSOLE
  // =========================================================
  const PERMISSION_META = [
    { key: "khata", label: "Khata / Kist" },
    { key: "folders", label: "Folder Finder" },
    { key: "stock", label: "Stock List" },
    { key: "delhi", label: "Delhi List" },
    { key: "restock", label: "Add & Restock" },
    { key: "secondhand", label: "2nd Hand Phones" },
    { key: "bills", label: "Purchase & Sale Bills" },
    { key: "viewCostPrice", label: "View Buy Prices & Profit" },
    { key: "canDelete", label: "Allow Delete Actions" },
  ];

  function renderAdminWorkspace() {
    const view = document.getElementById("mc-admin-view");
    if (!view) return;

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

    view.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:14px; max-width:760px; margin:0 auto;">
        <!-- HEADER SUMMARY -->
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:18px; padding:16px 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <h2 style="margin:0; font-size:17.5px; font-weight:800;">👑 Admin Console</h2>
            <div style="font-size:12.5px; color:${mutedCol}; margin-top:2px;">
              Signed in as <strong>${esc(fb.user.email)}</strong>
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${
              fb.previewWorkerId
                ? `<button type="button" id="mc-adm-exit-preview" style="min-height:38px; padding:6px 12px; border-radius:10px; border:none; background:#f59e0b; color:#fff; font-weight:700; font-size:12px; cursor:pointer;">Exit Preview</button>`
                : ""
            }
            <button type="button" id="mc-adm-signout" style="min-height:38px; padding:6px 12px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; font-size:12px; cursor:pointer;">Sign Out</button>
          </div>
        </div>

        <!-- ADMIN ACCESS (UP TO 2 GMAIL ACCOUNTS) -->
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:18px; padding:18px;">
          <h3 style="margin:0 0 4px; font-size:15.5px; font-weight:800;">Admin Setup (2 Gmail Accounts)</h3>
          <p style="margin:0 0 14px; font-size:12.5px; color:${mutedCol}; line-height:1.45;">
            Create a <strong>one-time setup code</strong> (valid for 2 Gmails), or pre-save Gmail addresses below to grant Admin access automatically.
          </p>

          <!-- ONE-TIME CODE SECTION -->
          <div style="padding:13px; border-radius:14px; background:rgba(15,118,110,0.07); border:1px solid rgba(15,118,110,0.24); margin-bottom:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
              <strong style="font-size:13px; color:#0f766e;">1-Time Setup Code (Allows 2 Gmails)</strong>
              <button type="button" id="mc-create-invite-btn" style="border:none; padding:8px 13px; border-radius:10px; background:#0f766e; color:#fff; font-weight:800; font-size:12px; cursor:pointer;">+ New Setup Code</button>
            </div>
            ${
              adminInvites.length === 0
                ? `<div style="font-size:12px; color:${mutedCol};">No active setup code yet. Tap <strong>+ New Setup Code</strong> to share on WhatsApp.</div>`
                : `<div style="display:flex; flex-direction:column; gap:8px;">
                    ${adminInvites
                      .map((inv) => {
                        const used = Number(inv.usedCount || 0);
                        const max = Number(inv.maxUses || 2);
                        const done = !inv.active || used >= max;
                        const setupUrl = `${window.location.origin}${window.location.pathname}?admin_setup=${encodeURIComponent(inv.code)}`;
                        return `
                          <div style="padding:11px 12px; border-radius:12px; background:${cardBg}; border:1px solid ${borderCol}; display:flex; flex-direction:column; gap:8px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
                              <span style="font-family:monospace; font-size:16px; font-weight:900; letter-spacing:0.06em;">${esc(inv.code)}</span>
                              <span style="font-size:11px; font-weight:800; padding:3px 9px; border-radius:999px; background:${done ? "rgba(100,116,139,0.16)" : "rgba(16,185,129,0.16)"}; color:${done ? mutedCol : "#059669"};">
                                ${done ? `Used (${used}/${max})` : `${used} / ${max} Gmails Linked`}
                              </span>
                            </div>
                            ${
                              Array.isArray(inv.usedEmails) && inv.usedEmails.length
                                ? `<div style="font-size:11.5px; color:${mutedCol};">Linked: ${inv.usedEmails.map(esc).join(", ")}</div>`
                                : ""
                            }
                            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                              <button type="button" class="mc-inv-copy-code" data-code="${esc(inv.code)}" style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; padding:6px 10px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer;">📋 Copy Code</button>
                              <button type="button" class="mc-inv-copy-link" data-url="${esc(setupUrl)}" style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; padding:6px 10px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer;">🔗 Copy Link</button>
                              <a href="https://wa.me/?text=${encodeURIComponent(`Mobile Clinic Admin Setup (One-Time for 2 Gmails)\n\nOpen app: ${setupUrl}\nOr enter setup code: ${inv.code}\n\nSign in with your Gmail once to activate permanent Admin access.`)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none; background:#16a34a; color:#fff; padding:6px 10px; border-radius:8px; font-size:11.5px; font-weight:800;">📲 WhatsApp</a>
                              <button type="button" class="mc-inv-del" data-code="${esc(inv.code)}" style="border:none; background:transparent; color:#dc2626; padding:6px 8px; font-size:11.5px; font-weight:700; cursor:pointer; margin-left:auto;">Delete</button>
                            </div>
                          </div>
                        `;
                      })
                      .join("")}
                  </div>`
            }
          </div>

          <!-- PRE-APPROVE EMAILS (OPTIONAL) -->
          <form id="mc-preapprove-form" style="display:flex; flex-direction:column; gap:8px; margin-bottom:14px;">
            <label style="font-size:12px; font-weight:800;">Or Pre-Approve Admin Gmail Addresses (No Code Needed)</label>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <input type="text" id="mc-preapprove-input" value="${esc(pendingOwnerEmails.join(", "))}" placeholder="admin1@gmail.com, admin2@gmail.com"
                style="flex:1; min-width:200px; padding:10px 12px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-size:13px;" />
              <button type="submit" style="min-height:40px; padding:8px 14px; border-radius:10px; border:none; background:#1d4ed8; color:#fff; font-weight:700; font-size:12.5px; cursor:pointer;">Save Gmails</button>
            </div>
          </form>

          <!-- LINKED ADMIN ACCOUNTS -->
          <div>
            <div style="font-size:12px; font-weight:800; margin-bottom:6px;">Currently Linked Admin Accounts (${admins.length})</div>
            <div style="display:flex; flex-direction:column; gap:6px;">
              ${
                admins.length === 0
                  ? `<div style="font-size:12px; color:${mutedCol};">${esc(fb.user.email)} (You)</div>`
                  : admins
                      .map((a) => {
                        const isSelf = a.uid === fb.user.uid;
                        return `
                          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 11px; border-radius:10px; background:${subBg}; border:1px solid ${borderCol}; font-size:12.5px;">
                            <span><strong>${esc(a.email)}</strong> ${isSelf ? `<span style="color:#059669; font-weight:700;">(You)</span>` : ""}</span>
                            ${
                              !isSelf
                                ? `<button type="button" class="mc-rm-admin-btn" data-uid="${esc(a.uid)}" style="border:none; background:transparent; color:#dc2626; font-weight:700; font-size:12px; cursor:pointer;">Remove</button>`
                                : ""
                            }
                          </div>`;
                      })
                      .join("")
              }
            </div>
          </div>
        </div>

        <!-- COLLAPSIBLE STAFF & LOCK SECTION (LESS OVERWHELMING) -->
        <details style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:18px; padding:16px 18px;" ${workers.length > 0 ? "open" : ""}>
          <summary style="cursor:pointer; font-size:15px; font-weight:800; list-style:none; display:flex; justify-content:space-between; align-items:center;">
            <span>👷 Staff Workers & Remote App Lock (${workers.length})</span>
            <span style="font-size:12px; color:${mutedCol}; font-weight:700;">Tap to expand ▾</span>
          </summary>

          <form id="mc-add-worker-form" style="margin-top:14px; padding:14px; border-radius:12px; background:${subBg}; border:1px solid ${borderCol}; display:grid; grid-template-columns:repeat(auto-fit,minmax(165px,1fr)); gap:10px;">
            <input type="text" id="wrk-name" required placeholder="Worker Name (e.g. Ramesh)" />
            <input type="email" id="wrk-email" required placeholder="Worker Gmail" />
            <input type="tel" id="wrk-phone" maxlength="15" placeholder="Mobile # (Optional)" />
            <button type="submit" style="min-height:42px; border-radius:10px; border:none; background:#0f766e; color:#fff; font-weight:700; cursor:pointer;">+ Add Worker</button>
          </form>

          <div style="margin-top:12px;">
            ${
              workers.length === 0
                ? `<div style="padding:16px; text-align:center; color:${mutedCol}; border:1px dashed ${borderCol}; border-radius:12px; font-size:12.5px;">
                    No workers added yet.
                  </div>`
                : `<div style="display:flex; flex-direction:column; gap:10px;">
                    ${workers
                      .map((w) => {
                        const locked = Boolean(w.locked);
                        const perms = { ...(window.mcFirebase?.DEFAULT_WORKER_PERMISSIONS || {}), ...(w.permissions || {}) };
                        return `
                          <div class="mc-worker-card" data-wid="${esc(w.id)}" style="padding:12px; border-radius:12px; border:1px solid ${locked ? "rgba(239,68,68,0.45)" : borderCol}; background:${subBg};">
                            <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                              <div>
                                <div style="font-size:14.5px; font-weight:800;">
                                  ${esc(w.name)}
                                  <span style="margin-left:6px; font-size:11px; font-weight:700; color:${locked ? "#dc2626" : "#059669"};">${locked ? "● LOCKED" : "● ACTIVE"}</span>
                                </div>
                                <div style="font-size:12px; color:${mutedCol};">${esc(w.email)}${w.phone ? ` · ${esc(w.phone)}` : ""}</div>
                              </div>
                              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                <button type="button" class="mc-wrk-preview-btn" data-wid="${esc(w.id)}" style="min-height:36px; padding:5px 10px; border-radius:8px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:11.5px; font-weight:700; cursor:pointer;">👁️ Preview</button>
                                <button type="button" class="mc-wrk-lock-btn" data-wid="${esc(w.id)}" data-locked="${locked ? "1" : "0"}" style="min-height:36px; padding:5px 10px; border-radius:8px; border:none; background:${locked ? "#059669" : "#dc2626"}; color:#fff; font-size:11.5px; font-weight:700; cursor:pointer;">${locked ? "🔓 Unlock" : "🔒 Lock"}</button>
                                <button type="button" class="mc-wrk-del-btn" data-wid="${esc(w.id)}" style="min-height:36px; padding:5px 9px; border-radius:8px; border:1px solid rgba(239,68,68,0.35); background:transparent; color:#dc2626; font-size:11.5px; font-weight:700; cursor:pointer;">Remove</button>
                              </div>
                            </div>
                            <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:6px;">
                              ${PERMISSION_META.map(
                                (pm) => `
                                <label style="display:flex; align-items:center; gap:7px; padding:6px 8px; border-radius:8px; background:${cardBg}; border:1px solid ${borderCol}; font-size:12px; font-weight:600; cursor:pointer;">
                                  <input type="checkbox" class="mc-wrk-perm-chk" data-wid="${esc(w.id)}" data-perm="${pm.key}" ${perms[pm.key] ? "checked" : ""} style="width:15px; height:15px; accent-color:#0f766e;" />
                                  <span>${pm.label}</span>
                                </label>`
                              ).join("")}
                            </div>
                          </div>`;
                      })
                      .join("")}
                  </div>`
            }
          </div>
        </details>
      </div>
    `;

    const exitPrevBtn = document.getElementById("mc-adm-exit-preview");
    if (exitPrevBtn) {
      exitPrevBtn.onclick = () => window.mcFirebase?.setPreviewWorker?.(null);
    }
    document.getElementById("mc-adm-signout").onclick = () => window.mcFirebase?.signOut?.();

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
        if (typeof window.switchIsolatedWorkspace === "function") {
          window.switchIsolatedWorkspace("khata");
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
        const nextPerms = { ...(window.mcFirebase?.DEFAULT_WORKER_PERMISSIONS || {}), ...(w.permissions || {}) };
        nextPerms[chk.dataset.perm] = chk.checked;
        try {
          await window.mcFirebase.updateWorkerPermissions(wid, nextPerms);
          toast("Permissions updated");
        } catch (err) {
          toast(err?.message || "Permission update failed", true);
          chk.checked = !chk.checked;
        }
      };
    });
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

    const txs = getEffectiveTransactions();
    const totalPurchase = txs
      .filter((t) => t.type === "purchase")
      .reduce((s, t) => s + Number(t.totalAmount || 0), 0);
    const totalSales = txs
      .filter((t) => t.type === "sale")
      .reduce((s, t) => s + Number(t.totalAmount || 0), 0);

    const salers = typeof window.getAllSalersList === "function" ? window.getAllSalersList() : [];
    const invItems = typeof window.inventory !== "undefined" && Array.isArray(window.inventory) ? window.inventory : [];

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

    const filteredTxs = txs.filter((t) => {
      if (activeTxFilter !== "all" && t.type !== activeTxFilter) return false;
      const q = txSearchQuery.trim().toLowerCase();
      if (!q) return true;
      const itemHit = (t.items || []).some((it) => (it.name || "").toLowerCase().includes(q));
      return (
        (t.partyName || "").toLowerCase().includes(q) ||
        (t.billNumber || "").toLowerCase().includes(q) ||
        (t.upiRef || "").toLowerCase().includes(q) ||
        itemHit
      );
    });

    if (prefill && (prefill.partyName || prefill.upiRef || prefill.notes)) {
      billBuilderOpen = true;
    }

    view.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:16px;">
        <!-- CLEAN FINTECH KPI SUMMARY -->
        <div style="background:${cardBg}; border:1px solid ${borderCol}; border-radius:16px; padding:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div>
              <h2 style="margin:0; font-size:19px; font-weight:800;">🧾 Purchase &amp; Sale Bills</h2>
              <div style="font-size:12.5px; color:${mutedCol}; margin-top:3px;">
                ${txs.length} transactions · ${fb?.user ? "Synced to cloud" : "Tap any bill for PDF / print"}
              </div>
            </div>
            <div style="display:flex; gap:20px; align-items:center; flex-wrap:wrap; font-variant-numeric:tabular-nums;">
              ${
                perms.viewCostPrice
                  ? `<div>
                      <div style="font-size:11px; font-weight:700; color:${mutedCol}; text-transform:uppercase; letter-spacing:0.04em;">Total Purchases</div>
                      <div style="font-size:18px; font-weight:800; color:#b45309;">${fmtInr(totalPurchase)}</div>
                    </div>`
                  : ""
              }
              <div>
                <div style="font-size:11px; font-weight:700; color:${mutedCol}; text-transform:uppercase; letter-spacing:0.04em;">Total Sales</div>
                <div style="font-size:18px; font-weight:800; color:#059669;">${fmtInr(totalSales)}</div>
              </div>
            </div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:14px;">
            <button type="button" id="mc-toggle-bill-builder-btn"
              style="min-height:42px; padding:9px 16px; border-radius:10px; border:none; background:#0f766e; color:#fff; font-size:13px; font-weight:700; cursor:pointer;">
              ${billBuilderOpen ? "✕ Hide Bill Form" : "➕ New Purchase / Sale Bill"}
            </button>
            <button type="button" id="bill-link-payapp-btn"
              style="min-height:42px; padding:9px 14px; border-radius:10px; border:1px solid #0f766e; background:${dark ? "rgba(15,118,110,0.16)" : "#f0fdfa"}; color:${dark ? "#5eead4" : "#0f766e"}; font-size:13px; font-weight:700; cursor:pointer;">
              📲 Link Payment App
            </button>
          </div>
        </div>

        <!-- BILL CREATOR CARD (COLLAPSIBLE) -->
        <div id="mc-bill-builder-card" style="display:${billBuilderOpen ? "block" : "none"}; background:${cardBg}; border:1px solid ${borderCol}; border-radius:16px; padding:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
            <div style="display:inline-flex; background:${subBg}; padding:4px; border-radius:10px; border:1px solid ${borderCol}; gap:4px;">
              <button type="button" id="bill-mode-purchase"
                style="min-height:38px; padding:6px 14px; border-radius:8px; border:none; font-size:13px; font-weight:700; cursor:pointer; background:${activeBillMode === "purchase" ? "#0f766e" : "transparent"}; color:${activeBillMode === "purchase" ? "#fff" : mutedCol};">
                🛒 Purchase Bill (Saler)
              </button>
              <button type="button" id="bill-mode-sale"
                style="min-height:38px; padding:6px 14px; border-radius:8px; border:none; font-size:13px; font-weight:700; cursor:pointer; background:${activeBillMode === "sale" ? "#1d4ed8" : "transparent"}; color:${activeBillMode === "sale" ? "#fff" : mutedCol};">
                🧾 Sale Bill (Customer)
              </button>
            </div>
          </div>

          <form id="mc-bill-builder-form" style="display:flex; flex-direction:column; gap:12px;">
            <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(175px,1fr)); gap:10px;">
              <div>
                <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">
                  ${activeBillMode === "purchase" ? "Saler / Supplier Name *" : "Customer Name *"}
                </label>
                <input type="text" id="bill-party-name" list="mc-bill-party-datalist" required
                  value="${esc(prevPartyName)}"
                  placeholder="${activeBillMode === "purchase" ? "e.g. Durgaji Ateli" : "e.g. Rahul Sharma"}" />
                <datalist id="mc-bill-party-datalist">
                  ${salers.map((s) => `<option value="${esc(s)}"></option>`).join("")}
                </datalist>
              </div>
              <div>
                <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Phone # (Optional)</label>
                <input type="tel" id="bill-party-phone" maxlength="15" value="${esc(prevPartyPhone)}" placeholder="10-digit mobile" />
              </div>
              <div>
                <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Payment Mode</label>
                <select id="bill-pay-method">
                  ${["Cash", "UPI", "GPay", "PhonePe", "Paytm", "Bank", "Credit"]
                    .map((pm) => `<option value="${pm}" ${prevPayMethod === pm ? "selected" : ""}>${pm}</option>`)
                    .join("")}
                </select>
              </div>
              <div>
                <label style="display:block; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">UPI Ref / UTR (Optional)</label>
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
                    const catOptions = ["Mobile Phones", "Folder", "Battery", "Cables", "Headphones", "Other"];
                    let statusHtml = "";
                    if (cleanLineName) {
                      if (activeBillMode === "purchase") {
                        statusHtml = stockMatch
                          ? `<span style="color:#0f766e; font-weight:700;">↻ Already in Stock (${Number(stockMatch.stock || 0)}) · will restock +${qty}</span>`
                          : `<span style="color:#1d4ed8; font-weight:700;">✨ New item · will add +${qty} to Stock</span>
                             <select class="mc-line-cat" data-idx="${idx}" style="margin-left:6px; padding:3px 8px; border-radius:6px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:11px; font-weight:700;">
                               ${catOptions.map((c) => `<option value="${esc(c)}" ${(line.category || "Other") === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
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
                      ? "Auto-update Shop Stock (restock existing items &amp; add new items)"
                      : "Auto-deduct sold quantities from Shop Stock"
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
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
            <h3 style="margin:0; font-size:16px; font-weight:800;">Transaction History (${filteredTxs.length})</h3>
            <div style="display:inline-flex; gap:4px; padding:4px; border-radius:10px; background:${subBg}; border:1px solid ${borderCol};">
              ${[
                { id: "all", label: "All" },
                { id: "purchase", label: "Purchases" },
                { id: "sale", label: "Sales" },
              ]
                .map(
                  (f) => `<button type="button" class="mc-tx-filter-btn" data-f="${f.id}"
                    style="padding:6px 12px; border-radius:7px; border:none; font-size:12px; font-weight:700; cursor:pointer; background:${activeTxFilter === f.id ? cardBg : "transparent"}; color:${activeTxFilter === f.id ? (dark ? "#fff" : "#0f172a") : mutedCol};">
                    ${f.label}
                  </button>`
                )
                .join("")}
            </div>
          </div>

          <input type="search" id="mc-tx-search-input" value="${esc(txSearchQuery)}" placeholder="🔍 Search by Saler, Customer, Bill #, Item, or UTR Ref..." style="margin-bottom:12px;" />

          <div style="display:flex; flex-direction:column; gap:8px;">
            ${
              filteredTxs.length === 0
                ? `<div style="padding:24px; text-align:center; color:${mutedCol}; border:1px dashed ${borderCol}; border-radius:12px; font-size:13px;">No bills recorded yet. Create a Purchase or Sale bill above.</div>`
                : filteredTxs
                    .map((tx) => {
                      const isPur = tx.type === "purchase";
                      const itemsSummary = (tx.items || [])
                        .map((i) => `${i.name} × ${i.qty}`)
                        .slice(0, 3)
                        .join(", ");
                      const moreCount = (tx.items || []).length > 3 ? ` +${tx.items.length - 3} more` : "";
                      return `
                        <div class="mc-tx-row" data-txid="${esc(tx.id)}"
                          style="padding:12px 14px; border-radius:12px; border:1px solid ${borderCol}; background:${subBg}; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; cursor:pointer;">
                          <div>
                            <div style="font-size:14px; font-weight:800;">
                              <span style="color:${isPur ? "#b45309" : "#059669"}; font-size:11.5px; font-weight:800; text-transform:uppercase; margin-right:6px;">
                                ${isPur ? "PURCHASE" : "SALE"}
                              </span>
                              ${esc(tx.partyName)}
                            </div>
                            <div style="font-size:12px; color:${mutedCol}; margin-top:2px;">
                              ${esc(tx.billNumber)} · ${esc(tx.txDate)} · ${esc(tx.paymentMethod)}${tx.upiRef ? ` · Ref ${esc(tx.upiRef)}` : ""}
                            </div>
                            <div style="font-size:12px; margin-top:3px; color:${dark ? "#cbd5e1" : "#334155"};">${esc(itemsSummary)}${esc(moreCount)}</div>
                          </div>
                          <div style="text-align:right;">
                            <div style="font-size:16px; font-weight:800; font-variant-numeric:tabular-nums; color:${isPur ? "#b45309" : "#059669"};">
                              ${fmtInr(tx.totalAmount)}
                            </div>
                            <div style="font-size:11px; color:${mutedCol}; font-weight:700;">Tap for Bill Details →</div>
                          </div>
                        </div>
                      `;
                    })
                    .join("")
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
    document.getElementById("bill-mode-purchase").onclick = () => {
      activeBillMode = "purchase";
      renderBillsWorkspace();
    };
    document.getElementById("bill-mode-sale").onclick = () => {
      activeBillMode = "sale";
      renderBillsWorkspace();
    };
    document.getElementById("bill-link-payapp-btn").onclick = () => window.mcOpenPaymentAppImportModal();

    document.getElementById("mc-add-line-item-btn").onclick = () => {
      draftLineItems.push({ name: "", qty: 1, rate: 0, category: "Other" });
      renderBillsWorkspace();
    };

    const syncChk = document.getElementById("bill-sync-stock");
    if (syncChk) {
      syncChk.onchange = () => {
        billSyncStockChecked = syncChk.checked;
      };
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
      const catOptions = ["Mobile Phones", "Folder", "Battery", "Cables", "Headphones", "Other"];
      hintEl.style.minHeight = "20px";
      if (activeBillMode === "purchase") {
        if (stockMatch) {
          hintEl.innerHTML = `<span style="color:#0f766e; font-weight:700;">↻ Already in Stock (${Number(stockMatch.stock || 0)}) · will restock +${qty}</span>`;
        } else {
          hintEl.innerHTML = `<span style="color:#1d4ed8; font-weight:700;">✨ New item · will add +${qty} to Stock</span>
            <select class="mc-line-cat" data-idx="${idx}" style="margin-left:6px; padding:3px 8px; border-radius:6px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:11px; font-weight:700;">
              ${catOptions.map((c) => `<option value="${esc(c)}" ${(line.category || "Other") === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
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
        draftLineItems[idx].name = inp.value;
        // Auto-suggest price from existing inventory if empty rate
        const matched = invItems.find((p) => p.name.toLowerCase() === inp.value.trim().toLowerCase());
        if (matched && !draftLineItems[idx].rate) {
          const suggested = activeBillMode === "purchase" ? Number(matched.buy_price || 0) : Number(matched.sell_price || 0);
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
            category: String(it.category || "Other").trim() || "Other",
          };
        })
        .filter((it) => it.name.length > 0);

      if (!partyName || items.length === 0) {
        toast("Enter party name and at least 1 item.", true);
        return;
      }

      const totalAmount = items.reduce((s, it) => s + it.total, 0);
      const billNumber = generateBillNumber(activeBillMode);
      const txDate = new Date().toLocaleDateString("en-IN");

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

      draftLineItems = [{ name: "", qty: 1, rate: 0, category: "Other" }];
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
            <div style="font-size:12px; color:${dark ? "#94a3b8" : "#64748b"}; line-height:1.4;">
              ${esc(tx.billNumber)} · ${esc(tx.txDate)}${tx.partyPhone ? ` · ${esc(tx.partyPhone)}` : ""}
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
    const txDate = new Date().toLocaleDateString("en-IN");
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

  window.renderAdminWorkspace = renderAdminWorkspace;
  window.renderBillsWorkspace = renderBillsWorkspace;
  window.mcApplyRolePermissions = applyRolePermissionsToUi;

  let firebaseSubscribed = false;
  function attachFirebaseSubscription() {
    if (firebaseSubscribed) return true;
    if (window.mcFirebase && typeof window.mcFirebase.subscribe === "function") {
      firebaseSubscribed = true;
      window.mcFirebase.subscribe((fbState) => {
        renderRemoteLockOverlay(fbState);
        applyRolePermissionsToUi();
        const curTab = sessionStorage.getItem("mc_active_workspace_tab");
        if (curTab === "admin") renderAdminWorkspace();
        if (curTab === "bills") renderBillsWorkspace();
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
      setTimeout(() => window.mcOpenPaymentAppImportModal(file), 220);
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