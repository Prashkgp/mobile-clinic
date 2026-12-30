// =========================================================
// MOBILE CLINIC — REPAIRING SECTION (5th HUB SECTION)
// Tracks damaged phones (Serial #, Model, Customer, Drop-off Date,
// Toggle Problems, ✓ Repaired / ✗ Not Repaired, and Returned/Received
// Date in BOTH cases). Synced live via Firestore shopLists/repairing_jobs.
// =========================================================
(function () {
  const MC_REPAIR_STORAGE_KEY = "mc_repairing_jobs_v1";
  const REPAIR_DISCLAIMER_HINDI =
    "नोट: इस बात की कोई गारंटी नहीं है कि आपका फोन ठीक हो जाएगा, या रिपेयरिंग के दौरान कोई अन्य नुकसान/डैमेज नहीं होगा।";
  const REPAIR_PROBLEMS = [
    "Display / Folder",
    "Touch Issue",
    "Charging Jack",
    "Battery",
    "Speaker / Mic",
    "Network / SIM",
    "Dead / IC",
    "Back Glass",
    "Software / Lock",
    "Water Damage",
    "Camera",
    "Other"
  ];

  let activeFilter = "all"; // "all" | "pending" | "repaired" | "not_repaired" | "returned"
  let searchQuery = "";
  let formOpen = false;
  let editingId = null;
  let selectedProblems = new Set();
  let repairCloudBound = false;
  let lastCloudSig = "";

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isDark() {
    return typeof window.isDarkModeActive === "function"
      ? window.isDarkModeActive()
      : document.body.classList.contains("dark-mode");
  }

  function toast(msg, isError = false) {
    if (typeof window.mcShowToast === "function") window.mcShowToast(msg, isError);
  }

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function isoToDisplay(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    const already = String(iso || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (already) return `${already[1].padStart(2, "0")}/${already[2].padStart(2, "0")}/${already[3]}`;
    return "";
  }

  function displayToIso(disp) {
    const m = String(disp || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    const iso = String(disp || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    return todayIso();
  }

  function todayIndian() {
    return isoToDisplay(todayIso());
  }

  function canDelete() {
    if (typeof window.mcIsShopAdmin === "function" && window.mcIsShopAdmin()) return true;
    if (typeof window.mcGetEffectivePermissions === "function") {
      return window.mcGetEffectivePermissions().canDelete !== false;
    }
    return true;
  }

  function normalizeJob(raw) {
    const statusRaw = String(raw?.status || "pending");
    const status =
      statusRaw === "repaired" || statusRaw === "not_repaired" ? statusRaw : "pending";
    const probs = Array.isArray(raw?.problems)
      ? raw.problems.map((p) => String(p || "").trim()).filter(Boolean).slice(0, 12)
      : raw?.problem
      ? String(raw.problem).split(",").map((p) => p.trim()).filter(Boolean).slice(0, 12)
      : [];
    const returned = Boolean(raw?.returned);
    return {
      id: String(raw?.id || `rpr_${Date.now()}_${Math.floor(Math.random() * 1000)}`)
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 64),
      serialNo: String(raw?.serialNo || "").trim().slice(0, 40),
      mobileName: String(raw?.mobileName || "").trim().slice(0, 140),
      customerName: String(raw?.customerName || "").trim().slice(0, 120),
      customerPhone: String(raw?.customerPhone || "").replace(/\D/g, "").slice(0, 15),
      receivedDate: isoToDisplay(raw?.receivedDate) || todayIndian(),
      problems: probs,
      problemNote: String(raw?.problemNote || "").trim().slice(0, 220),
      status, // "pending" | "repaired" | "not_repaired"
      statusDate: isoToDisplay(raw?.statusDate || ""),
      statusNote: String(raw?.statusNote || "").trim().slice(0, 220),
      repairCharge: Math.max(0, Math.min(10000000, Number(raw?.repairCharge) || 0)),
      returned,
      returnedDate: returned ? (isoToDisplay(raw?.returnedDate) || todayIndian()) : "",
      returnNote: String(raw?.returnNote || "").trim().slice(0, 200),
      updatedAtMs: Number(raw?.updatedAtMs || Date.now())
    };
  }

  function loadJobs() {
    try {
      const raw = JSON.parse(localStorage.getItem(MC_REPAIR_STORAGE_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw
        .filter((j) => j && typeof j === "object" && (j.mobileName || j.customerName))
        .map(normalizeJob);
    } catch {
      return [];
    }
  }

  function saveJobs(list, skipCloud = false) {
    const clean = (Array.isArray(list) ? list : [])
      .map(normalizeJob)
      .filter((j) => j.mobileName || j.customerName)
      .slice(0, 300);
    try {
      localStorage.setItem(MC_REPAIR_STORAGE_KEY, JSON.stringify(clean));
    } catch {}
    lastCloudSig = JSON.stringify(clean);
    if (
      !skipCloud &&
      window.mcFirebase &&
      typeof window.mcFirebase.saveShopList === "function" &&
      window.mcFirebase.getState?.()?.user
    ) {
      void window.mcFirebase.saveShopList("repairing_jobs", { listData: clean });
    }
    return clean;
  }

  function nextSerialNumber(jobs) {
    let maxNum = 0;
    (Array.isArray(jobs) ? jobs : []).forEach((j) => {
      const m = String(j.serialNo || "").match(/(\d+)\s*$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      }
    });
    return `RPR-${String(maxNum + 1).padStart(3, "0")}`;
  }

  function ensureRepairingContainer() {
    let el = document.getElementById("mc-repairing-view");
    if (!el) {
      el = document.createElement("section");
      el.id = "mc-repairing-view";
      el.style.cssText = "max-width:1080px; margin:0 auto; display:none;";
      const anchor =
        document.getElementById("mc-secondhand-view") ||
        document.getElementById("view-inventory") ||
        document.querySelector("main");
      if (anchor && anchor.parentNode) {
        anchor.parentNode.insertBefore(el, anchor.nextSibling);
      } else {
        document.body.appendChild(el);
      }
    }
    return el;
  }

  function bindCloudSync() {
    if (repairCloudBound) return true;
    if (!window.mcFirebase || typeof window.mcFirebase.subscribe !== "function") return false;
    repairCloudBound = true;
    window.mcFirebase.subscribe((fbState) => {
      if (!fbState || !fbState.user) return;
      const listData = fbState.shopLists?.repairing_jobs?.listData;
      if (!Array.isArray(listData)) return;
      const sig = JSON.stringify(listData);
      if (sig === lastCloudSig) return;
      lastCloudSig = sig;
      try {
        localStorage.setItem(MC_REPAIR_STORAGE_KEY, JSON.stringify(listData.map(normalizeJob)));
      } catch {}
      const view = document.getElementById("mc-repairing-view");
      if (view && view.style.display !== "none" && !document.getElementById("mc-rpr-action-modal")) {
        renderRepairingWorkspace();
      }
    });
    return true;
  }

  // Modal to mark ✓ Repaired, ✗ Not Repaired, or Received / Returned by customer (in BOTH cases!)
  function openJobActionModal(jobId, mode) {
    // mode: "repaired" | "not_repaired" | "returned"
    const jobs = loadJobs();
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    document.getElementById("mc-rpr-action-modal")?.remove();

    const dark = isDark();
    const borderCol = dark ? "#334155" : "#cbd5e1";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const mutedCol = dark ? "#94a3b8" : "#64748b";

    const isReturnOnly = mode === "returned";
    const isRepaired = mode === "repaired";
    const title = isReturnOnly
      ? "Mark Phone Returned / Received"
      : isRepaired
      ? "✓ Mark as Repaired"
      : "✗ Mark as Not Repaired";
    const accent = isReturnOnly ? "#0f766e" : isRepaired ? "#059669" : "#dc2626";
    const defaultStatusIso = displayToIso(job.statusDate || todayIndian());
    const defaultReturnIso = displayToIso(job.returnedDate || todayIndian());

    const modal = document.createElement("div");
    modal.id = "mc-rpr-action-modal";
    modal.style.cssText =
      "position:fixed; inset:0; z-index:10130; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px;";
    modal.innerHTML = `
      <div style="max-width:410px; width:100%; background:${dark ? "#111827" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border:1px solid ${dark ? "#1f2937" : "#e2e8f0"}; border-radius:20px; padding:18px; box-shadow:0 24px 60px rgba(0,0,0,0.38);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:10px;">
          <div>
            <h3 style="margin:0; font-size:17px; font-weight:800; color:${accent};">${title}</h3>
            <div style="font-size:12px; color:${mutedCol}; margin-top:2px;">
              ${esc(job.serialNo ? `${job.serialNo} · ` : "")}${esc(job.mobileName)} · ${esc(job.customerName)}
            </div>
          </div>
          <button type="button" id="mc-rpr-act-close" style="border:1px solid ${borderCol}; width:32px; height:32px; border-radius:10px; background:${subBg}; color:inherit; font-weight:800; cursor:pointer;">✕</button>
        </div>

        <div style="padding:9px 10px; border-radius:10px; background:${subBg}; font-size:12px; margin-bottom:12px;">
          <div><strong>Came (Damaged):</strong> ${esc(job.receivedDate)}</div>
          ${job.problems.length ? `<div style="margin-top:2px;"><strong>Problem:</strong> ${esc(job.problems.join(", "))}${job.problemNote ? ` (${esc(job.problemNote)})` : ""}</div>` : ""}
          ${isReturnOnly ? `<div style="margin-top:2px;"><strong>Result:</strong> ${job.status === "repaired" ? "✓ Repaired" : job.status === "not_repaired" ? "✗ Not Repaired" : "Pending"}</div>` : ""}
        </div>

        ${
          !isReturnOnly
            ? `
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:9px;">
            ${isRepaired ? "Repaired Date" : "Checked / Not Repaired Date"}
            <input type="date" id="mc-rpr-act-status-date" value="${defaultStatusIso}" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700;" />
          </label>
          ${
            isRepaired
              ? `<label style="display:flex; flex-direction:column; gap:3px; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:9px;">
                  Repair Charge ₹ (Optional)
                  <input type="number" id="mc-rpr-act-charge" value="${job.repairCharge > 0 ? job.repairCharge : ""}" min="0" inputmode="numeric" placeholder="e.g., 1200" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700;" />
                </label>`
              : ""
          }
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:10px;">
            ${isRepaired ? "Work Done Note (Optional)" : "Reason Not Repaired (Optional)"}
            <input type="text" id="mc-rpr-act-note" value="${esc(job.statusNote || "")}" placeholder="${isRepaired ? "e.g., Changed folder & tested" : "e.g., Motherboard dead / part unavailable"}" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600;" />
          </label>
          <label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; margin-bottom:8px; cursor:pointer;">
            <input type="checkbox" id="mc-rpr-act-also-returned" ${job.returned ? "checked" : ""} style="width:17px; height:17px;" />
            <span>Customer received phone back (Returned)</span>
          </label>
          <div id="mc-rpr-act-return-wrap" style="display:${job.returned ? "block" : "none"}; margin-bottom:10px;">
            <label style="display:flex; flex-direction:column; gap:3px; font-size:11.5px; font-weight:700; color:${mutedCol};">
              Returned / Given Back Date
              <input type="date" id="mc-rpr-act-return-date" value="${defaultReturnIso}" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700;" />
            </label>
          </div>
        `
            : `
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:9px;">
            Returned / Received by Customer Date *
            <input type="date" id="mc-rpr-act-return-date" value="${defaultReturnIso}" style="padding:9px 10px; border-radius:10px; border:1.5px solid #0f766e; background:${subBg}; color:inherit; font-weight:700;" />
          </label>
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11.5px; font-weight:700; color:${mutedCol}; margin-bottom:10px;">
            Return Note (Optional)
            <input type="text" id="mc-rpr-act-return-note" value="${esc(job.returnNote || "")}" placeholder="e.g., Handed to brother / checked OK" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600;" />
          </label>
        `
        }

        <button type="button" id="mc-rpr-act-save" style="width:100%; min-height:44px; border:none; border-radius:12px; background:${accent}; color:#fff; font-size:14px; font-weight:800; cursor:pointer;">
          Save Details
        </button>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
    document.getElementById("mc-rpr-act-close")?.addEventListener("click", () => modal.remove());

    const alsoRetChk = document.getElementById("mc-rpr-act-also-returned");
    const retWrap = document.getElementById("mc-rpr-act-return-wrap");
    if (alsoRetChk && retWrap) {
      alsoRetChk.onchange = () => {
        retWrap.style.display = alsoRetChk.checked ? "block" : "none";
      };
    }

    document.getElementById("mc-rpr-act-save")?.addEventListener("click", () => {
      const fresh = loadJobs();
      const idx = fresh.findIndex((j) => j.id === jobId);
      if (idx === -1) {
        modal.remove();
        return;
      }
      const next = { ...fresh[idx], updatedAtMs: Date.now() };
      if (isReturnOnly) {
        const retIso = document.getElementById("mc-rpr-act-return-date")?.value || todayIso();
        next.returned = true;
        next.returnedDate = isoToDisplay(retIso);
        next.returnNote = (document.getElementById("mc-rpr-act-return-note")?.value || "").trim();
      } else {
        const stIso = document.getElementById("mc-rpr-act-status-date")?.value || todayIso();
        next.status = isRepaired ? "repaired" : "not_repaired";
        next.statusDate = isoToDisplay(stIso);
        next.statusNote = (document.getElementById("mc-rpr-act-note")?.value || "").trim();
        if (isRepaired) {
          next.repairCharge = Math.max(0, Number(document.getElementById("mc-rpr-act-charge")?.value) || 0);
        }
        const alsoRet = Boolean(document.getElementById("mc-rpr-act-also-returned")?.checked);
        if (alsoRet) {
          const retIso = document.getElementById("mc-rpr-act-return-date")?.value || stIso;
          next.returned = true;
          next.returnedDate = isoToDisplay(retIso);
        } else {
          next.returned = false;
          next.returnedDate = "";
        }
      }
      fresh[idx] = next;
      saveJobs(fresh);
      modal.remove();
      renderRepairingWorkspace();
      toast(
        isReturnOnly
          ? `Returned on ${next.returnedDate}`
          : isRepaired
          ? `Marked ✓ Repaired${next.returned ? ` & Returned (${next.returnedDate})` : ""}`
          : `Marked ✗ Not Repaired${next.returned ? ` & Returned (${next.returnedDate})` : ""}`
      );
    });
  }

  // Timeline proof modal (to show customer when they dropped off & received back the phone)
  function openJobSlipModal(jobId) {
    const job = loadJobs().find((j) => j.id === jobId);
    if (!job) return;
    document.getElementById("mc-rpr-action-modal")?.remove();
    const dark = isDark();
    const borderCol = dark ? "#334155" : "#e2e8f0";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const mutedCol = dark ? "#94a3b8" : "#64748b";
    const statusLabel =
      job.status === "repaired"
        ? "✓ Repaired"
        : job.status === "not_repaired"
        ? "✗ Not Repaired"
        : "Pending Repair";
    const statusCol =
      job.status === "repaired" ? "#059669" : job.status === "not_repaired" ? "#dc2626" : "#d97706";

    const waText = [
      `Mobile Clinic — Repair Slip`,
      `Serial #: ${job.serialNo || "—"}`,
      `Phone: ${job.mobileName}`,
      `Customer: ${job.customerName}${job.customerPhone ? ` (${job.customerPhone})` : ""}`,
      `Received (Damaged): ${job.receivedDate}`,
      `Problem: ${[...job.problems, job.problemNote].filter(Boolean).join(", ") || "—"}`,
      `Status: ${statusLabel}${job.statusDate ? ` (${job.statusDate})` : ""}`,
      job.repairCharge > 0 ? `Charge: ₹${job.repairCharge.toLocaleString("en-IN")}` : "",
      job.statusNote ? `Note: ${job.statusNote}` : "",
      job.returned ? `Returned to Customer: ${job.returnedDate}${job.returnNote ? ` (${job.returnNote})` : ""}` : `Returned: Not yet returned`,
      ``,
      REPAIR_DISCLAIMER_HINDI
    ].filter((line) => line !== undefined && line !== null).join("\n");

    const modal = document.createElement("div");
    modal.id = "mc-rpr-action-modal";
    modal.style.cssText =
      "position:fixed; inset:0; z-index:10130; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px; overflow-y:auto;";
    modal.innerHTML = `
      <div style="max-width:420px; width:100%; max-height:92vh; overflow-y:auto; background:${dark ? "#111827" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border:1px solid ${borderCol}; border-radius:20px; padding:18px; box-shadow:0 24px 60px rgba(0,0,0,0.38);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:12px;">
          <div>
            <div style="font-size:11px; font-weight:800; color:#7c3aed; text-transform:uppercase;">Repair Record & Form · ${esc(job.serialNo || "—")}</div>
            <h3 style="margin:2px 0 0; font-size:18px; font-weight:800;">${esc(job.mobileName)}</h3>
            <div style="font-size:12.5px; color:${mutedCol}; margin-top:2px;">${esc(job.customerName)}${job.customerPhone ? ` · ${esc(job.customerPhone)}` : ""}</div>
          </div>
          <button type="button" id="mc-rpr-act-close" style="border:1px solid ${borderCol}; width:32px; height:32px; border-radius:10px; background:${subBg}; color:inherit; font-weight:800; cursor:pointer;">✕</button>
        </div>

        <div style="display:flex; flex-direction:column; gap:10px; padding:12px; border-radius:12px; background:${subBg}; margin-bottom:10px; font-size:13px;">
          <div>
            <div style="font-size:10.5px; font-weight:800; color:${mutedCol}; text-transform:uppercase;">1. Came with Damaged Phone</div>
            <div style="font-weight:800; margin-top:1px;">${esc(job.receivedDate)}</div>
            <div style="font-size:12px; color:${mutedCol}; margin-top:2px;">${esc([...job.problems, job.problemNote].filter(Boolean).join(", ") || "Problem not specified")}</div>
          </div>
          <div style="border-top:1px dashed ${borderCol}; padding-top:8px;">
            <div style="font-size:10.5px; font-weight:800; color:${mutedCol}; text-transform:uppercase;">2. Repair Result</div>
            <div style="font-weight:800; color:${statusCol}; margin-top:1px;">${statusLabel}${job.statusDate ? ` · ${esc(job.statusDate)}` : ""}</div>
            ${job.repairCharge > 0 ? `<div style="font-size:12.5px; font-weight:700; margin-top:2px;">Charge: ₹${job.repairCharge.toLocaleString("en-IN")}</div>` : ""}
            ${job.statusNote ? `<div style="font-size:12px; color:${mutedCol}; margin-top:2px;">${esc(job.statusNote)}</div>` : ""}
          </div>
          <div style="border-top:1px dashed ${borderCol}; padding-top:8px;">
            <div style="font-size:10.5px; font-weight:800; color:${mutedCol}; text-transform:uppercase;">3. Returned to Customer</div>
            <div style="font-weight:800; color:${job.returned ? "#0f766e" : mutedCol}; margin-top:1px;">
              ${job.returned ? `✓ Given back on ${esc(job.returnedDate)}` : "Not yet returned"}
            </div>
            ${job.returnNote ? `<div style="font-size:12px; color:${mutedCol}; margin-top:2px;">${esc(job.returnNote)}</div>` : ""}
          </div>
        </div>

        <div style="padding:10px 12px; border-radius:12px; background:${dark ? "rgba(217,119,6,0.16)" : "#fffbeb"}; border:1.5px solid ${dark ? "rgba(245,158,11,0.45)" : "#fcd34d"}; color:${dark ? "#fde68a" : "#78350f"}; font-size:12.5px; font-weight:800; line-height:1.55; margin-bottom:13px;">
          ${esc(REPAIR_DISCLAIMER_HINDI)}
        </div>

        <div style="display:flex; gap:8px;">
          <button type="button" id="mc-rpr-slip-copy" style="flex:1; min-height:42px; border:1px solid ${borderCol}; border-radius:11px; background:${subBg}; color:inherit; font-size:13px; font-weight:700; cursor:pointer;">Copy Slip</button>
          <a href="https://wa.me/${job.customerPhone ? `91${job.customerPhone}` : ""}?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener"
            style="flex:1; min-height:42px; border-radius:11px; background:#25D366; color:#fff; font-size:13px; font-weight:800; text-decoration:none; display:inline-flex; align-items:center; justify-content:center;">WhatsApp</a>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
    document.getElementById("mc-rpr-act-close")?.addEventListener("click", () => modal.remove());
    document.getElementById("mc-rpr-slip-copy")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(waText);
        toast("Repair slip copied");
      } catch {
        toast("Could not copy", true);
      }
    });
  }

  function renderRepairingWorkspace() {
    bindCloudSync();
    const view = ensureRepairingContainer();
    const dark = isDark();
    const borderCol = dark ? "#1f2937" : "#e2e8f0";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const mutedCol = dark ? "#94a3b8" : "#64748b";
    const jobs = loadJobs().sort((a, b) => {
      const ia = displayToIso(a.receivedDate) || "";
      const ib = displayToIso(b.receivedDate) || "";
      if (ib !== ia) return ib.localeCompare(ia);
      return Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0);
    });

    const editJob = editingId ? jobs.find((j) => j.id === editingId) : null;
    const defaultSerial = editJob ? editJob.serialNo : nextSerialNumber(jobs);
    const defaultDateIso = editJob ? displayToIso(editJob.receivedDate) : todayIso();

    const pendingCount = jobs.filter((j) => j.status === "pending").length;
    const repairedCount = jobs.filter((j) => j.status === "repaired").length;
    const notRepairedCount = jobs.filter((j) => j.status === "not_repaired").length;
    const returnedCount = jobs.filter((j) => j.returned).length;

    const q = searchQuery.trim().toLowerCase();
    const filtered = jobs.filter((j) => {
      if (activeFilter === "pending" && j.status !== "pending") return false;
      if (activeFilter === "repaired" && j.status !== "repaired") return false;
      if (activeFilter === "not_repaired" && j.status !== "not_repaired") return false;
      if (activeFilter === "returned" && !j.returned) return false;
      if (!q) return true;
      const hay = [
        j.serialNo,
        j.mobileName,
        j.customerName,
        j.customerPhone,
        j.receivedDate,
        j.returnedDate,
        j.statusDate,
        j.problemNote,
        j.statusNote,
        j.returnNote,
        j.problems.join(" ")
      ].join(" ");
      return typeof window.mcSearchMatchesQuery === "function"
        ? window.mcSearchMatchesQuery(hay, searchQuery)
        : hay.toLowerCase().includes(q);
    });

    const cardActive = (key, color) =>
      activeFilter === key
        ? `border:1.5px solid ${color}; background:${dark ? "rgba(124,58,237,0.16)" : "#f5f3ff"};`
        : `border:1px solid ${borderCol}; background:${subBg};`;

    const todayDisp = todayIndian();
    const todayRepaired = jobs.filter((j) => j.status === "repaired" && j.statusDate === todayDisp);
    const todayValue = todayRepaired.reduce((s, j) => s + (Number(j.repairCharge) || 0), 0);

    view.innerHTML = `
      <div style="background:${dark ? "#111827" : "#fff"}; border:1px solid ${borderCol}; border-radius:18px; padding:14px; padding-bottom:28px; margin-bottom:88px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px;">
          <div style="min-width:0;">
            <h2 style="margin:0; font-size:18px; font-weight:800;">Repairing Phones</h2>
            <div style="font-size:12px; color:${mutedCol}; margin-top:1px;">${jobs.length} record${jobs.length === 1 ? "" : "s"} · Drop-off, ✓/✗ & Return dates</div>
          </div>
          <button type="button" id="mc-rpr-toggle-form" style="border:none; border-radius:11px; background:#7c3aed; color:#fff; padding:9px 14px; font-size:13px; font-weight:800; cursor:pointer; white-space:nowrap;">
            ${formOpen ? "Close" : "+ Add Phone"}
          </button>
        </div>

        <button type="button" id="mc-rpr-today-earnings-btn" title="Tap to view past days repairing earnings"
          style="width:100%; display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; border-radius:12px; margin-bottom:10px; background:${dark ? "rgba(5,150,105,0.16)" : "#f0fdf4"}; border:1px solid ${dark ? "rgba(16,185,129,0.35)" : "#bbf7d0"}; color:inherit; cursor:pointer; text-align:left; font-variant-numeric:tabular-nums;">
          <div>
            <div style="font-size:10.5px; font-weight:800; color:${dark ? "#6ee7b7" : "#065f46"}; text-transform:uppercase;">Today Repaired (${todayRepaired.length} phone${todayRepaired.length === 1 ? "" : "s"})</div>
            <div style="font-size:16px; font-weight:800; color:#059669; margin-top:1px;">₹${todayValue.toLocaleString("en-IN")}</div>
          </div>
          <span style="font-size:11.5px; font-weight:800; color:#059669;">Past Days ↗</span>
        </button>

        <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:6px; margin-bottom:12px; font-variant-numeric:tabular-nums;">
          <button type="button" class="mc-rpr-filter-card" data-filter="pending" style="padding:7px 4px; border-radius:11px; text-align:center; cursor:pointer; color:inherit; ${cardActive("pending", "#d97706")}">
            <div style="font-size:9.5px; font-weight:700; color:${mutedCol}; text-transform:uppercase;">Pending</div>
            <div style="font-size:14.5px; font-weight:800; color:#d97706; margin-top:1px;">${pendingCount}</div>
          </button>
          <button type="button" class="mc-rpr-filter-card" data-filter="repaired" style="padding:7px 4px; border-radius:11px; text-align:center; cursor:pointer; color:inherit; ${cardActive("repaired", "#059669")}">
            <div style="font-size:9.5px; font-weight:700; color:${mutedCol}; text-transform:uppercase;">✓ Done</div>
            <div style="font-size:14.5px; font-weight:800; color:#059669; margin-top:1px;">${repairedCount}</div>
          </button>
          <button type="button" class="mc-rpr-filter-card" data-filter="not_repaired" style="padding:7px 4px; border-radius:11px; text-align:center; cursor:pointer; color:inherit; ${cardActive("not_repaired", "#dc2626")}">
            <div style="font-size:9.5px; font-weight:700; color:${mutedCol}; text-transform:uppercase;">✗ Failed</div>
            <div style="font-size:14.5px; font-weight:800; color:#dc2626; margin-top:1px;">${notRepairedCount}</div>
          </button>
          <button type="button" class="mc-rpr-filter-card" data-filter="returned" style="padding:7px 4px; border-radius:11px; text-align:center; cursor:pointer; color:inherit; ${cardActive("returned", "#0f766e")}">
            <div style="font-size:9.5px; font-weight:700; color:${mutedCol}; text-transform:uppercase;">Returned</div>
            <div style="font-size:14.5px; font-weight:800; color:#0f766e; margin-top:1px;">${returnedCount}</div>
          </button>
        </div>

        <form id="mc-rpr-form" style="display:${formOpen ? "flex" : "none"}; flex-direction:column; gap:9px; padding:13px; border-radius:14px; background:${subBg}; border:1px solid ${borderCol}; margin-bottom:12px;">
          <div style="font-size:13.5px; font-weight:800; color:#7c3aed;">${editJob ? "Edit Repairing Phone" : "Add New Repairing Phone"}</div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${mutedCol};">
              Serial Number
              <input type="text" id="rpr-serial" value="${esc(defaultSerial)}" placeholder="RPR-001" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${dark ? "#111827" : "#fff"}; color:inherit; font-weight:700;" />
            </label>
            <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${mutedCol};">
              Received Date *
              <input type="date" id="rpr-date" value="${defaultDateIso}" required style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${dark ? "#111827" : "#fff"}; color:inherit; font-weight:700;" />
            </label>
          </div>
          <input type="text" id="rpr-mobile" required value="${esc(editJob?.mobileName || "")}" placeholder="Mobile Name * (e.g., Redmi Note 12)" style="padding:10px; border-radius:10px; border:1px solid ${borderCol}; background:${dark ? "#111827" : "#fff"}; color:inherit; font-weight:600;" />
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <input type="text" id="rpr-customer" required value="${esc(editJob?.customerName || "")}" placeholder="Customer Name *" style="padding:10px; border-radius:10px; border:1px solid ${borderCol}; background:${dark ? "#111827" : "#fff"}; color:inherit; font-weight:600;" />
            <input type="tel" id="rpr-phone" maxlength="10" value="${esc(editJob?.customerPhone || "")}" placeholder="Phone (Optional)" style="padding:10px; border-radius:10px; border:1px solid ${borderCol}; background:${dark ? "#111827" : "#fff"}; color:inherit; font-weight:600;" />
          </div>
          <div>
            <div style="font-size:11px; font-weight:700; color:${mutedCol}; margin-bottom:6px;">Problem in Damaged Phone (Tap to toggle)</div>
            <div style="display:flex; flex-wrap:wrap; gap:6px;">
              ${REPAIR_PROBLEMS.map((p) => {
                const on = selectedProblems.has(p);
                return `<button type="button" class="mc-rpr-prob-chip" data-prob="${esc(p)}"
                  style="border:1px solid ${on ? "#7c3aed" : borderCol}; background:${on ? "#7c3aed" : (dark ? "#1e293b" : "#fff")}; color:${on ? "#fff" : "inherit"}; padding:6px 10px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer;">${on ? "✓ " : ""}${esc(p)}</button>`;
              }).join("")}
            </div>
          </div>
          <input type="text" id="rpr-prob-note" value="${esc(editJob?.problemNote || "")}" placeholder="Extra problem details (optional)" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${dark ? "#111827" : "#fff"}; color:inherit; font-weight:600;" />
          <div style="display:flex; gap:8px;">
            <button type="button" id="mc-rpr-cancel" style="flex:1; min-height:42px; border:1px solid ${borderCol}; border-radius:10px; background:${dark ? "#1e293b" : "#fff"}; color:inherit; font-weight:700; cursor:pointer;">Cancel</button>
            <button type="submit" style="flex:2; min-height:42px; border:none; border-radius:10px; background:#7c3aed; color:#fff; font-size:14px; font-weight:800; cursor:pointer;">${editJob ? "Save Changes" : "Save Repairing Phone"}</button>
          </div>
        </form>

        <div style="display:flex; gap:8px; margin-bottom:10px; align-items:center;">
          <input type="search" id="mc-rpr-search" value="${esc(searchQuery)}" placeholder="Search serial #, mobile, customer, problem, date..."
            style="flex:1; min-width:0; padding:10px 14px; border-radius:999px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-size:13px; font-weight:600;" />
          ${activeFilter !== "all" ? `<button type="button" id="mc-rpr-clear-filter" style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; padding:8px 11px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer; white-space:nowrap;">Show All</button>` : ""}
        </div>

        <div id="mc-rpr-list" style="display:flex; flex-direction:column; gap:9px;">
          ${
            filtered.length
              ? filtered
                  .map((j) => {
                    const accentBar =
                      j.status === "repaired"
                        ? "#059669"
                        : j.status === "not_repaired"
                        ? "#dc2626"
                        : "#d97706";
                    const statusBadge =
                      j.status === "repaired"
                        ? `<span style="font-size:11px; font-weight:800; color:#059669;">✓ Repaired${j.statusDate ? ` (${esc(j.statusDate)})` : ""}</span>`
                        : j.status === "not_repaired"
                        ? `<span style="font-size:11px; font-weight:800; color:#dc2626;">✗ Not Repaired${j.statusDate ? ` (${esc(j.statusDate)})` : ""}</span>`
                        : `<span style="font-size:11px; font-weight:800; color:#d97706;">● Pending</span>`;
                    const probText = [...j.problems, j.problemNote].filter(Boolean).join(", ");
                    return `
                      <div style="border-left:4px solid ${accentBar}; padding:11px 12px; border-radius:12px; background:${subBg}; border-top:1px solid ${borderCol}; border-right:1px solid ${borderCol}; border-bottom:1px solid ${borderCol}; display:flex; flex-direction:column; gap:7px;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                          <div style="min-width:0; cursor:pointer;" data-slip-id="${esc(j.id)}" class="mc-rpr-open-slip">
                            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                              ${j.serialNo ? `<span style="font-size:10.5px; font-weight:800; color:#7c3aed; background:${dark ? "rgba(124,58,237,0.22)" : "#ede9fe"}; padding:2px 7px; border-radius:6px; font-variant-numeric:tabular-nums;">${esc(j.serialNo)}</span>` : ""}
                              <strong style="font-size:14.5px;">${esc(j.mobileName)}</strong>
                            </div>
                            <div style="font-size:12.5px; font-weight:700; margin-top:2px;">
                              ${esc(j.customerName)}${j.customerPhone ? ` · <a href="tel:${esc(j.customerPhone)}" onclick="event.stopPropagation()" style="color:#0284c7; text-decoration:none;">${esc(j.customerPhone)}</a>` : ""}
                            </div>
                          </div>
                          <div style="text-align:right; flex-shrink:0;">
                            ${statusBadge}
                            ${j.repairCharge > 0 ? `<div style="font-size:12px; font-weight:800; color:#059669; margin-top:2px; font-variant-numeric:tabular-nums;">₹${j.repairCharge.toLocaleString("en-IN")}</div>` : ""}
                          </div>
                        </div>

                        ${probText ? `<div style="font-size:12px; color:${dark ? "#e2e8f0" : "#334155"}; font-weight:600;">Problem: ${esc(probText)}</div>` : ""}
                        ${j.statusNote ? `<div style="font-size:11.5px; color:${mutedCol};">Note: ${esc(j.statusNote)}</div>` : ""}

                        <div style="display:flex; flex-wrap:wrap; gap:10px; font-size:11.5px; font-weight:700; color:${mutedCol};">
                          <span>Came: <strong style="color:${dark ? "#f8fafc" : "#0f172a"};">${esc(j.receivedDate)}</strong></span>
                          <span>${j.returned ? `Returned: <strong style="color:#0f766e;">${esc(j.returnedDate)}</strong>` : `<span style="color:#d97706;">Not returned yet</span>`}</span>
                        </div>

                        <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; padding-top:4px; border-top:1px dashed ${borderCol};">
                          <button type="button" class="mc-rpr-tick-btn" data-id="${esc(j.id)}" title="Mark Repaired"
                            style="height:34px; padding:0 11px; border-radius:9px; border:1px solid ${j.status === "repaired" ? "#059669" : borderCol}; background:${j.status === "repaired" ? "#059669" : (dark ? "#1e293b" : "#fff")}; color:${j.status === "repaired" ? "#fff" : "#059669"}; font-size:13px; font-weight:900; cursor:pointer;">✓ Repaired</button>
                          <button type="button" class="mc-rpr-cross-btn" data-id="${esc(j.id)}" title="Mark Not Repaired"
                            style="height:34px; padding:0 11px; border-radius:9px; border:1px solid ${j.status === "not_repaired" ? "#dc2626" : borderCol}; background:${j.status === "not_repaired" ? "#dc2626" : (dark ? "#1e293b" : "#fff")}; color:${j.status === "not_repaired" ? "#fff" : "#dc2626"}; font-size:13px; font-weight:900; cursor:pointer;">✗ Not Repaired</button>
                          <button type="button" class="mc-rpr-ret-btn" data-id="${esc(j.id)}" title="Mark Returned / Received by Customer with Date"
                            style="height:34px; padding:0 11px; border-radius:9px; border:1px solid ${j.returned ? "#0f766e" : borderCol}; background:${j.returned ? "#0f766e" : (dark ? "#1e293b" : "#fff")}; color:${j.returned ? "#fff" : "#0f766e"}; font-size:12px; font-weight:800; cursor:pointer;">${j.returned ? "✓ Returned" : "Received / Return"}</button>
                          <span style="flex:1;"></span>
                          <button type="button" class="mc-rpr-slip-btn" data-id="${esc(j.id)}" title="View / Share Slip"
                            style="height:34px; padding:0 9px; border-radius:9px; border:1px solid ${borderCol}; background:${dark ? "#1e293b" : "#fff"}; color:inherit; font-size:11.5px; font-weight:700; cursor:pointer;">Slip</button>
                          <button type="button" class="mc-rpr-edit-btn" data-id="${esc(j.id)}" title="Edit"
                            style="height:34px; padding:0 9px; border-radius:9px; border:1px solid ${borderCol}; background:${dark ? "#1e293b" : "#fff"}; color:inherit; font-size:11.5px; font-weight:700; cursor:pointer;">Edit</button>
                          ${canDelete() ? `<button type="button" class="mc-rpr-del-btn delete-btn" data-id="${esc(j.id)}" title="Delete"
                            style="height:34px; padding:0 9px; border-radius:9px; border:1px solid #fecaca; background:#fef2f2; color:#dc2626; font-size:11.5px; font-weight:700; cursor:pointer;">Del</button>` : ""}
                        </div>
                      </div>`;
                  })
                  .join("")
              : `<div style="text-align:center; padding:30px 12px; color:${mutedCol}; font-size:13px; font-weight:700;">${jobs.length ? "No repairing phones match this filter/search." : "No repairing phones added yet. Tap + Add Phone to start."}</div>`
          }
        </div>
      </div>
    `;

    // Bind events
    document.getElementById("mc-rpr-toggle-form")?.addEventListener("click", () => {
      formOpen = !formOpen;
      if (!formOpen) {
        editingId = null;
        selectedProblems = new Set();
      }
      renderRepairingWorkspace();
    });

    document.getElementById("mc-rpr-cancel")?.addEventListener("click", () => {
      formOpen = false;
      editingId = null;
      selectedProblems = new Set();
      renderRepairingWorkspace();
    });

    view.querySelectorAll(".mc-rpr-filter-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.filter || "all";
        activeFilter = activeFilter === next ? "all" : next;
        renderRepairingWorkspace();
      });
    });

    document.getElementById("mc-rpr-clear-filter")?.addEventListener("click", () => {
      activeFilter = "all";
      renderRepairingWorkspace();
    });

    view.querySelectorAll(".mc-rpr-prob-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const prob = chip.dataset.prob;
        if (!prob) return;
        if (selectedProblems.has(prob)) selectedProblems.delete(prob);
        else selectedProblems.add(prob);
        const on = selectedProblems.has(prob);
        chip.style.borderColor = on ? "#7c3aed" : borderCol;
        chip.style.background = on ? "#7c3aed" : (dark ? "#1e293b" : "#fff");
        chip.style.color = on ? "#fff" : "inherit";
        chip.textContent = `${on ? "✓ " : ""}${prob}`;
      });
    });

    document.getElementById("mc-rpr-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const serialNo = (document.getElementById("rpr-serial")?.value || "").trim();
      const receivedIso = document.getElementById("rpr-date")?.value || todayIso();
      const mobileName = (document.getElementById("rpr-mobile")?.value || "").trim();
      const customerName = (document.getElementById("rpr-customer")?.value || "").trim();
      const customerPhone = (document.getElementById("rpr-phone")?.value || "").replace(/\D/g, "").slice(0, 15);
      const problemNote = (document.getElementById("rpr-prob-note")?.value || "").trim();
      if (!mobileName || !customerName) {
        toast("Enter Mobile Name and Customer Name.", true);
        return;
      }
      const list = loadJobs();
      let newlyCreatedId = null;
      if (editingId) {
        const idx = list.findIndex((j) => j.id === editingId);
        if (idx !== -1) {
          list[idx] = {
            ...list[idx],
            serialNo,
            mobileName,
            customerName,
            customerPhone,
            receivedDate: isoToDisplay(receivedIso),
            problems: Array.from(selectedProblems),
            problemNote,
            updatedAtMs: Date.now()
          };
          saveJobs(list);
          toast(`Updated ${mobileName}`);
        }
      } else {
        const entry = normalizeJob({
          id: `rpr_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          serialNo: serialNo || nextSerialNumber(list),
          mobileName,
          customerName,
          customerPhone,
          receivedDate: isoToDisplay(receivedIso),
          problems: Array.from(selectedProblems),
          problemNote,
          status: "pending",
          returned: false,
          updatedAtMs: Date.now()
        });
        newlyCreatedId = entry.id;
        list.unshift(entry);
        saveJobs(list);
        toast(`Saved ${entry.serialNo} · Hindi slip attached`);
      }
      formOpen = false;
      editingId = null;
      selectedProblems = new Set();
      renderRepairingWorkspace();
      if (newlyCreatedId) {
        setTimeout(() => openJobSlipModal(newlyCreatedId), 60);
      }
    });

    document.getElementById("mc-rpr-today-earnings-btn")?.addEventListener("click", () => {
      if (typeof window.mcOpenDailyEarningsModal === "function") {
        window.mcOpenDailyEarningsModal("repairing");
      }
    });

    const searchInp = document.getElementById("mc-rpr-search");
    if (searchInp) {
      searchInp.addEventListener("input", () => {
        searchQuery = searchInp.value;
        const pos = searchInp.selectionStart || searchQuery.length;
        renderRepairingWorkspace();
        const nextInp = document.getElementById("mc-rpr-search");
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(pos, pos); } catch {}
        }
      });
    }

    view.querySelectorAll(".mc-rpr-tick-btn").forEach((btn) => {
      btn.addEventListener("click", () => openJobActionModal(btn.dataset.id, "repaired"));
    });
    view.querySelectorAll(".mc-rpr-cross-btn").forEach((btn) => {
      btn.addEventListener("click", () => openJobActionModal(btn.dataset.id, "not_repaired"));
    });
    view.querySelectorAll(".mc-rpr-ret-btn").forEach((btn) => {
      btn.addEventListener("click", () => openJobActionModal(btn.dataset.id, "returned"));
    });
    view.querySelectorAll(".mc-rpr-slip-btn, .mc-rpr-open-slip").forEach((btn) => {
      btn.addEventListener("click", () => openJobSlipModal(btn.dataset.id || btn.dataset.slipId));
    });
    view.querySelectorAll(".mc-rpr-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const job = loadJobs().find((j) => j.id === btn.dataset.id);
        if (!job) return;
        editingId = job.id;
        selectedProblems = new Set(job.problems || []);
        formOpen = true;
        renderRepairingWorkspace();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
    view.querySelectorAll(".mc-rpr-del-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const job = loadJobs().find((j) => j.id === btn.dataset.id);
        if (!job) return;
        const ok =
          typeof window.mcConfirmAction === "function"
            ? await window.mcConfirmAction(`Delete repairing record "${job.serialNo || job.mobileName}"?`)
            : true;
        if (!ok) return;
        saveJobs(loadJobs().filter((j) => j.id !== job.id));
        renderRepairingWorkspace();
        toast("Repair record deleted");
      });
    });
  }

  window.mcOpenRepairingWorkspace = function (mode = "all") {
    const view = ensureRepairingContainer();
    if (mode === "add") {
      editingId = null;
      selectedProblems = new Set();
      formOpen = true;
      activeFilter = "all";
    } else if (mode === "returned") {
      formOpen = false;
      activeFilter = "returned";
    } else {
      formOpen = false;
      activeFilter = "all";
    }
    view.style.display = "block";
    renderRepairingWorkspace();
  };

  window.mcRenderRepairingWorkspace = renderRepairingWorkspace;

  // Bind cloud sync as soon as Firebase bridge is ready
  const tryBind = setInterval(() => {
    if (bindCloudSync()) clearInterval(tryBind);
  }, 500);
  setTimeout(() => clearInterval(tryBind), 15000);
})();
