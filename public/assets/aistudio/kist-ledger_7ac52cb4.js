// =========================================================
// MOBILE CLINIC — COMPLETE KHATA / KIST PASSBOOK, 1st/10th/15th SCHEDULE & STOCK SYNC
// =========================================================

const MC_KIST_VAULT_KEY = "mc_kist_passbook_vault_v1";
const LATE_KIST_PENALTY_AMOUNT = 400;

window._mcKhataMetaMap = window._mcKhataMetaMap || new Map();

function escapeKhataHtml(str) {
  if (typeof window.escapeHtml === "function") return window.escapeHtml(str);
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeKhataAttr(str) {
  return escapeKhataHtml(str).replace(/`/g, "&#96;");
}

function mcNormalizeCustomerKey(name) {
  return String(name || "").trim().toLowerCase();
}

function mcStoreCustomerMeta(customerName, meta = {}) {
  const key = mcNormalizeCustomerKey(customerName);
  if (!key) return;
  const prev = window._mcKhataMetaMap.get(key) || {};
  window._mcKhataMetaMap.set(key, { ...prev, ...meta, custName: customerName });
}

function mcGetCustomerMeta(customerName) {
  const key = mcNormalizeCustomerKey(customerName);
  return (key && window._mcKhataMetaMap.get(key)) || {};
}

async function mcCompressImageFallback(file, maxDim = 950, quality = 0.84) {
  if (typeof window.compressImageToDataUrl === "function") {
    return window.compressImageToDataUrl(file, maxDim, quality);
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function mcOpenReceiveKistSafe(customerName, currentDue = 0, regularKist = 0, recId = null) {
  if (typeof window.openSmartReceiveKistModal === "function") {
    window.openSmartReceiveKistModal(customerName, currentDue, regularKist, recId);
    return;
  }
  if (typeof window.receiveKistPayment === "function" && recId != null) {
    window.receiveKistPayment(recId);
    return;
  }
  alert("Receive Kist modal is not available in this build yet.");
}

function mcOpenAgreementFormSafe(opts = {}) {
  if (typeof window.openCustomerAgreementFormModal === "function") {
    window.openCustomerAgreementFormModal(opts);
    return;
  }
  alert("Hardbook Agreement Form modal is not available in this build yet.");
}

function getKistVaultMap() {
  try {
    return JSON.parse(localStorage.getItem(MC_KIST_VAULT_KEY) || "{}");
  } catch (e) {
    return {};
  }
}

function saveKistVaultEntry(customerKey, dataPatch) {
  const vault = getKistVaultMap();
  const cleanKey = mcNormalizeCustomerKey(customerKey);
  if (!cleanKey) return;
  vault[cleanKey] = {
    ...(vault[cleanKey] || {
      installments: [],
      bill_photos: [],
      cheque_photos: [],
      form_photos: [],
      person_photos: [],
      govt_id_photos: [],
      regular_kist: 0,
      due_day: 10,
      total_months: 6,
      total_penalty: 0,
      phone: "",
      imei: ""
    }),
    ...dataPatch
  };
  localStorage.setItem(MC_KIST_VAULT_KEY, JSON.stringify(vault));
}

function getKistVaultEntry(customerKey) {
  const vault = getKistVaultMap();
  const cleanKey = mcNormalizeCustomerKey(customerKey);
  const entry = vault[cleanKey] || {};
  return {
    installments: Array.isArray(entry.installments) ? entry.installments : [],
    bill_photos: Array.isArray(entry.bill_photos) ? entry.bill_photos : [],
    cheque_photos: Array.isArray(entry.cheque_photos) ? entry.cheque_photos : [],
    form_photos: Array.isArray(entry.form_photos) ? entry.form_photos : [],
    person_photos: Array.isArray(entry.person_photos) ? entry.person_photos : [],
    govt_id_photos: Array.isArray(entry.govt_id_photos) ? entry.govt_id_photos : [],
    regular_kist: Number(entry.regular_kist || 0),
    due_day: Number(entry.due_day) >= 1 && Number(entry.due_day) <= 31 ? Number(entry.due_day) : 10,
    first_due_date: entry.first_due_date || "",
    total_months: Number(entry.total_months || 6),
    total_penalty: Number(entry.total_penalty || 0),
    item_name: entry.item_name || "",
    total_price: Number(entry.total_price || 0),
    purchase_date: entry.purchase_date || "",
    phone: entry.phone || "",
    imei: entry.imei || ""
  };
}

function getKistOrdinalSuffix(n) {
  const num = Number(n);
  if (num >= 11 && num <= 13) return "th";
  switch (num % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
}

function buildClampedMonthlyDate(year, month, dayOfMonth) {
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
  const safeDay = Math.min(Math.max(1, Number(dayOfMonth) || 10), lastDayOfMonth);
  return new Date(year, month, safeDay);
}

function getRecommendedKistDueDay(dateObj = new Date()) {
  const day = dateObj.getDate();
  if (day <= 9) return 10;
  if (day <= 15) return 15;
  return 1;
}

function generateMonthlyKistSchedule(customerName, currentRemainingDue = 0, fallbackRegKist = 0) {
  const entry = getKistVaultEntry(customerName);
  const dueDay = Number(entry.due_day) >= 1 && Number(entry.due_day) <= 31 ? Number(entry.due_day) : 10;
  const regKist = Number(entry.regular_kist || fallbackRegKist || 0);
  const paidList = entry.installments || [];

  let firstDue = null;
  if (entry.first_due_date) {
    const parsedFirst = new Date(entry.first_due_date + "T00:00:00");
    if (!isNaN(parsedFirst)) firstDue = parsedFirst;
  }

  if (!firstDue) {
    let startDate = new Date();
    if (entry.purchase_date) {
      const parsed = Date.parse(entry.purchase_date);
      if (!isNaN(parsed)) startDate = new Date(parsed);
    }
    firstDue = buildClampedMonthlyDate(startDate.getFullYear(), startDate.getMonth(), dueDay);
    if (firstDue <= startDate) {
      firstDue = buildClampedMonthlyDate(startDate.getFullYear(), startDate.getMonth() + 1, dueDay);
    }
  }

  const schedule = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let carryOver = 0;
  let i = 0;

  for (; i < paidList.length; i++) {
    const p = paidList[i];
    const d = buildClampedMonthlyDate(firstDue.getFullYear(), firstDue.getMonth() + i, dueDay);
    const dateLabel = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

    const baseKist = regKist > 0 ? regKist : Number(p.paid || 0);
    const prevCarry = carryOver;
    const expectedForThis = Math.max(0, baseKist + prevCarry);
    const paidAmt = Number(p.paid || 0);
    const penaltyAmt = Number(p.penalty || 0);
    carryOver = expectedForThis + penaltyAmt - paidAmt;

    schedule.push({
      index: i + 1,
      dueDateObj: d,
      dueDateStr: dateLabel,
      monthKey,
      dueDay,
      status: "PAID",
      paidDate: p.date || dateLabel,
      amountPaid: paidAmt,
      penalty: penaltyAmt,
      baseAmount: baseKist,
      prevAdjustment: prevCarry,
      expectedAmount: expectedForThis,
      carryToNext: carryOver
    });
  }

  let remainingToAllocate = Math.max(0, Number(currentRemainingDue || 0));
  const minUpcomingBase = regKist > 0 ? regKist : remainingToAllocate;
  let safety = 0;

  while (remainingToAllocate > 0 && safety < 60) {
    const d = buildClampedMonthlyDate(firstDue.getFullYear(), firstDue.getMonth() + i, dueDay);
    const dateLabel = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const isOverdue = d < today;

    const prevCarry = carryOver;
    const rawScheduled = minUpcomingBase + prevCarry;

    let expected = 0;
    if (rawScheduled <= 0) {
      expected = 0;
      carryOver = rawScheduled;
    } else {
      expected = Math.min(remainingToAllocate, rawScheduled);
      carryOver = 0;
      remainingToAllocate -= expected;
    }

    if (remainingToAllocate > 0 && minUpcomingBase <= 0) {
      expected += remainingToAllocate;
      remainingToAllocate = 0;
    }

    schedule.push({
      index: i + 1,
      dueDateObj: d,
      dueDateStr: dateLabel,
      monthKey,
      dueDay,
      status: expected === 0 ? "COVERED" : isOverdue ? "OVERDUE" : "UPCOMING",
      paidDate: "",
      amountPaid: 0,
      penalty: isOverdue && expected > 0 ? LATE_KIST_PENALTY_AMOUNT : 0,
      baseAmount: minUpcomingBase,
      prevAdjustment: prevCarry,
      expectedAmount: expected
    });

    i++;
    safety++;
  }

  return {
    schedule,
    dueDay,
    regKist,
    paidList,
    nextCarryOver: schedule.find((s) => s.status !== "PAID")?.prevAdjustment || 0
  };
}

function formatDateObjToIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatIsoToReadable(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function buildDay1to31GridHtml(selectedDay, extraClass = "mc-day-only-cell") {
  return `
    <div style="display:grid; grid-template-columns:repeat(7, 1fr); gap:6px;">
      ${Array.from({ length: 31 }, (_, idx) => {
        const d = idx + 1;
        const active = Number(selectedDay) === d;
        return `
          <button type="button" class="${extraClass}" data-day="${d}"
            style="height:36px; border-radius:10px; border:1px solid ${active ? "transparent" : "rgba(99,102,241,0.22)"};
            background:${active ? "linear-gradient(135deg,#6366f1,#ec4899)" : "var(--card, #ffffff)"};
            color:${active ? "#ffffff" : "var(--text, #0f172a)"};
            font-weight:900; font-size:13px; cursor:pointer; font-variant-numeric:tabular-nums;
            box-shadow:${active ? "0 4px 12px rgba(99,102,241,0.35)" : "none"};">
            ${d}
          </button>`;
      }).join("")}
    </div>`;
}

window.openKistDay1to31CalendarModal = function ({
  currentDay = 10,
  allowAll = false,
  title = "Select Kist Date (1 – 31)",
  onSelect = null
} = {}) {
  document.getElementById("mc-day-only-cal-modal")?.remove();

  const modal = document.createElement("div");
  modal.id = "mc-day-only-cal-modal";
  modal.style.cssText =
    "position:fixed; inset:0; z-index:10140; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px;";

  modal.innerHTML = `
    <div style="max-width:340px; width:100%; background:var(--card,#ffffff); color:var(--text,#0f172a); border-radius:20px; padding:18px; border:1px solid var(--border,#cbd5e1); box-shadow:0 24px 60px rgba(0,0,0,0.38);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <div>
          <h3 style="margin:0; font-size:15.5px; font-weight:800; color:#0f766e;">📅 ${escapeKhataHtml(title)}</h3>
          <div style="font-size:11px; color:var(--muted); font-weight:700; margin-top:2px;">Tap any date from 1 to 31 (every month)</div>
        </div>
        <button type="button" data-close-cal="1"
          style="border:none; width:30px; height:30px; border-radius:50%; background:rgba(148,163,184,0.2); color:var(--text); font-weight:900; cursor:pointer;">✕</button>
      </div>
      ${buildDay1to31GridHtml(currentDay, "mc-cal-only-day-btn")}
      ${allowAll ? `
        <button type="button" id="mc-cal-only-all-btn"
          style="margin-top:10px; width:100%; padding:9px; border-radius:10px; border:1px solid #0f766e; background:rgba(15,118,110,0.08); color:#0f766e; font-weight:800; font-size:12px; cursor:pointer;">
          ✨ Show All Kist Dates (1st – 31st)
        </button>` : ""}
    </div>
  `;

  document.body.appendChild(modal);
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal || ev.target.closest("[data-close-cal]")) modal.remove();
  });
  modal.querySelectorAll(".mc-cal-only-day-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const picked = Number(btn.dataset.day);
      modal.remove();
      if (typeof onSelect === "function") onSelect(picked);
    });
  });
  document.getElementById("mc-cal-only-all-btn")?.addEventListener("click", () => {
    modal.remove();
    if (typeof onSelect === "function") onSelect("ALL");
  });
};

window.openInteractivePayDateCalendarModal = function ({
  currentIso = "",
  title = "Pick Payment Date",
  onSelect = null
} = {}) {
  document.getElementById("mc-pay-date-cal-modal")?.remove();

  const initDate = currentIso ? new Date(currentIso + "T00:00:00") : new Date();
  const safeInit = isNaN(initDate) ? new Date() : initDate;
  let viewYear = safeInit.getFullYear();
  let viewMonth = safeInit.getMonth();
  const selectedIso = formatDateObjToIso(safeInit);

  const modal = document.createElement("div");
  modal.id = "mc-pay-date-cal-modal";
  modal.style.cssText =
    "position:fixed; inset:0; z-index:10145; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px;";

  modal.innerHTML = `
    <div style="max-width:340px; width:100%; background:var(--card,#ffffff); color:var(--text,#0f172a); border-radius:20px; padding:18px; border:1px solid var(--border,#cbd5e1); box-shadow:0 24px 60px rgba(0,0,0,0.4);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <strong style="font-size:15px; color:#0f766e;">📅 ${escapeKhataHtml(title)}</strong>
        <button type="button" data-close-pcal="1"
          style="border:none; width:28px; height:28px; border-radius:50%; background:rgba(148,163,184,0.2); color:var(--text); font-weight:900; cursor:pointer;">✕</button>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <button type="button" id="mc-pcal-prev" style="border:1px solid var(--border); background:var(--card); color:var(--text); padding:6px 11px; border-radius:10px; font-weight:900; cursor:pointer;">◀</button>
        <strong id="mc-pcal-title" style="font-size:13.5px;"></strong>
        <button type="button" id="mc-pcal-next" style="border:1px solid var(--border); background:var(--card); color:var(--text); padding:6px 11px; border-radius:10px; font-weight:900; cursor:pointer;">▶</button>
      </div>
      <div style="display:grid; grid-template-columns:repeat(7, 1fr); gap:4px; text-align:center; font-size:10px; font-weight:900; color:var(--muted); margin-bottom:5px;">
        <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
      </div>
      <div id="mc-pcal-days" style="display:grid; grid-template-columns:repeat(7, 1fr); gap:5px;"></div>
    </div>
  `;

  document.body.appendChild(modal);
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal || ev.target.closest("[data-close-pcal]")) modal.remove();
  });

  const paintMonth = () => {
    const labelDate = new Date(viewYear, viewMonth, 1);
    document.getElementById("mc-pcal-title").textContent = labelDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    const firstDow = labelDate.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const todayIso = formatDateObjToIso(new Date());

    const cells = [];
    for (let blank = 0; blank < firstDow; blank++) cells.push(`<div></div>`);
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const isSel = iso === selectedIso;
      const isToday = iso === todayIso;
      cells.push(`
        <button type="button" class="mc-pcal-day-btn" data-iso="${iso}"
          style="height:35px; border-radius:10px; border:${isSel ? "none" : isToday ? "1.5px solid #10b981" : "1px solid rgba(148,163,184,0.25)"};
          background:${isSel ? "#0f766e" : "var(--card)"};
          color:${isSel ? "#ffffff" : "var(--text)"}; font-weight:800; font-size:12.5px; cursor:pointer;">
          ${day}
        </button>`);
    }
    const grid = document.getElementById("mc-pcal-days");
    grid.innerHTML = cells.join("");
    grid.querySelectorAll(".mc-pcal-day-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pickedIso = btn.dataset.iso;
        modal.remove();
        if (typeof onSelect === "function") onSelect(pickedIso);
      });
    });
  };

  paintMonth();
  document.getElementById("mc-pcal-prev").onclick = () => {
    viewMonth--;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    paintMonth();
  };
  document.getElementById("mc-pcal-next").onclick = () => {
    viewMonth++;
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    paintMonth();
  };
};

// =========================================================
// 1. INITIALIZER + UNBREAKABLE ROW CLICK DELEGATION
// =========================================================
function initEnhancedKistLedger() {
  injectKhataRowStyles();
  wireNewKhataFormMandatoryAgreement();
  enhanceAllKhataTables();

  if (!window._mcUnbreakableKhataClickWired) {
    window._mcUnbreakableKhataClickWired = true;

    let pointerStartX = 0;
    let pointerStartY = 0;
    let hasPointerDown = false;

    document.addEventListener(
      "pointerdown",
      (ev) => {
        pointerStartX = ev.clientX;
        pointerStartY = ev.clientY;
        hasPointerDown = true;
      },
      true
    );

    const handleGlobalRowTap = (ev) => {
      try {
        const isSyntheticClick = ev.clientX === 0 && ev.clientY === 0;
        const movedTooFar =
          !isSyntheticClick &&
          hasPointerDown &&
          (Math.abs(ev.clientX - pointerStartX) > 12 || Math.abs(ev.clientY - pointerStartY) > 12);
        hasPointerDown = false;
        if (movedTooFar) return;

        if (
          ev.target.closest(
            "#mc-full-passbook-modal, #mc-kist-modal-overlay, #mc-agreement-form-modal, #mc-app-dock, #mc-khata-unified-filter-bar, #mc-fallback-passbook-modal, #mc-wa-share-modal, #mc-sh-docs-modal, #mc-day-only-cal-modal, #mc-pay-date-cal-modal"
          )
        ) {
          return;
        }

        if (ev.target.closest("button, a, input, label, select, textarea")) return;

        let targetRow = ev.target.closest("tbody tr");
        if (targetRow && !isKhataTable(targetRow.closest("table"))) targetRow = null;

        if (!targetRow && !isSyntheticClick && typeof document.elementsFromPoint === "function") {
          const stack = document.elementsFromPoint(ev.clientX, ev.clientY);
          for (const el of stack) {
            const tr = el.closest("tbody tr");
            if (tr && isKhataTable(tr.closest("table"))) {
              targetRow = tr;
              break;
            }
          }
        }

        if (!targetRow) return;

        const meta = extractKhataRowMeta(targetRow);
        if (!meta.custName) return;

        mcStoreCustomerMeta(meta.custName, meta);
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        openFullKistPassbookModal(meta.custName, meta, "passbook");
      } catch (err) {
        console.error("Khata row tap error:", err);
      }
    };

    document.addEventListener("click", handleGlobalRowTap, true);
  }

  const obs = new MutationObserver(() => {
    if (document.getElementById("mc-full-passbook-modal")) return;
    clearTimeout(window._mcKhataWireTimer);
    window._mcKhataWireTimer = setTimeout(() => {
      if (document.getElementById("mc-full-passbook-modal")) return;
      wireNewKhataFormMandatoryAgreement();
      enhanceAllKhataTables();
    }, 120);
  });
  obs.observe(document.body, { childList: true, subtree: true });
}

function injectKhataRowStyles() {
  if (document.getElementById("mc-khata-clickable-css")) return;
  const style = document.createElement("style");
  style.id = "mc-khata-clickable-css";
  style.textContent = `
    tr.mc-khata-clickable-row {
      cursor: pointer !important;
      pointer-events: auto !important;
      transition: transform 0.14s ease, box-shadow 0.14s ease, background 0.14s ease !important;
    }
    tr.mc-khata-clickable-row:hover {
      filter: brightness(0.98);
      box-shadow: inset 3px 0 0 #0f766e !important;
    }
    tr.mc-khata-clickable-row td {
      pointer-events: auto !important;
    }
  `;
  document.head.appendChild(style);
}

function isKhataTable(table) {
  if (!table) return false;
  if (table.closest("#mc-folder-finder-view, #mc-secondhand-view")) return false;
  if (table.querySelector("#customer-list") || table.closest("#view-customers")) return true;
  const txt = (table.textContent || table.innerText || "").toUpperCase();
  return (
    txt.includes("KIST REMAINING") ||
    txt.includes("ITEM SOLD & IMEI") ||
    txt.includes("PLAN & INTEREST") ||
    txt.includes("RECEIVE KIST")
  );
}

function extractKhataRowMeta(tr) {
  const tds = Array.from(tr.querySelectorAll("td"));
  const dateStr = (tds[0]?.innerText || tds[0]?.textContent || "").trim();
  const custCell = tds[1] || tds[0];
  let custName = "";
  let phone = "";

  if (custCell) {
    const cellTxt = custCell.innerText || custCell.textContent || "";
    const phoneMatch = cellTxt.match(/(\+?\d[\d\s-]{8,14}\d)/);
    if (phoneMatch) phone = phoneMatch[1].replace(/\s+/g, "");

    const strongEl = custCell.querySelector("strong, b");
    if (strongEl && strongEl.textContent.trim()) {
      custName = strongEl.textContent.trim();
    } else {
      const lines = cellTxt
        .split("\n")
        .map((s) => s.trim())
        .filter(
          (s) =>
            s &&
            !/^[\d\s+()-]{7,}$/.test(s) &&
            !s.startsWith("📞") &&
            !s.startsWith("Kist:") &&
            !s.startsWith("⚠")
        );
      custName = lines[0] || "";
    }
  }

  const itemCell = tds[2];
  const itemFull = itemCell?.innerText || itemCell?.textContent || "";
  const itemName = itemFull.split("IMEI:")[0].trim();
  const imeiMatch = itemFull.match(/IMEI:\s*([A-Za-z0-9]+)/i);
  const imei = imeiMatch ? imeiMatch[1].trim() : "";

  const rowTxt = tr.innerText || tr.textContent || "";
  const regMatch = rowTxt.match(/₹\s*([\d,]+)\s*\/mo/i);
  const regularKist = regMatch ? Number(regMatch[1].replace(/,/g, "")) : 0;

  const totalMatch = (tds[3]?.innerText || tds[3]?.textContent || "").match(/₹\s*([\d,]+)/);
  const totalPrice = totalMatch ? Number(totalMatch[1].replace(/,/g, "")) : 0;

  const dueMatch = rowTxt.match(/Due:\s*₹\s*([\d,]+)/i);
  const currentDue = dueMatch ? Number(dueMatch[1].replace(/,/g, "")) : 0;

  return { custName, phone, itemName, imei, regularKist, totalPrice, currentDue, dateStr };
}
window.mcExtractKhataRowMeta = extractKhataRowMeta;

// =========================================================
// 2. UNIFIED FILTER BAR
// =========================================================
function ensureUnifiedKhataFilterBar(table) {
  const container = table.closest(".card, section, div") || table.parentElement;
  if (!container) return;

  Array.from(container.querySelectorAll("div, label")).forEach((el) => {
    if (el.id === "mc-khata-unified-filter-bar" || el.closest("#mc-khata-unified-filter-bar")) return;
    const t = (el.textContent || "").trim();
    if (
      (t.startsWith("Filter by Month") || t === "Kist Pending" || t.startsWith("Filter Month:")) &&
      el.children.length <= 4 &&
      !el.querySelector("table")
    ) {
      el.style.display = "none";
    }
  });

  if (document.getElementById("mc-khata-unified-filter-bar")) return;

  const bar = document.createElement("div");
  bar.id = "mc-khata-unified-filter-bar";
  bar.style.cssText =
    "display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:11px 14px; margin-bottom:10px; border-radius:14px; background:var(--input-bg, #f8fafc); border:1px solid var(--border);";

  const now = new Date();
  const monthOptions = [`<option value="ALL">All Months</option>`];
  for (let m = -2; m <= 6; m++) {
    const d = new Date(now.getFullYear(), now.getMonth() + m, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const lbl = d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    monthOptions.push(`<option value="${val}">${lbl}</option>`);
  }

  bar.innerHTML = `
    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
      <span style="font-size:12px; font-weight:800; color:#0f766e;">⏳ Kist &amp; Schedule Filter</span>
      <span id="mc-kist-filter-count" style="font-size:11px; font-weight:800; padding:3px 9px; border-radius:999px; background:#0f766e; color:#fff;">Showing All</span>
    </div>
    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
      <select id="mc-filter-kist-status" style="padding:7px 10px; border-radius:10px; border:1px solid var(--border); background:var(--card); color:var(--text); font-size:12px; font-weight:700;">
        <option value="ALL">All Customers</option>
        <option value="PENDING">Kist Pending Only</option>
        <option value="PAID_FULL">Fully Paid</option>
      </select>
      <select id="mc-filter-kist-month" style="padding:7px 10px; border-radius:10px; border:1px solid var(--border); background:var(--card); color:var(--text); font-size:12px; font-weight:800;">
        ${monthOptions.join("")}
      </select>
      <input type="hidden" id="mc-filter-kist-date" value="ALL" />
      <button type="button" id="mc-filter-kist-date-btn" style="padding:7px 11px; border-radius:10px; border:1px solid var(--border); background:var(--card); color:var(--text); font-size:12px; font-weight:800; cursor:pointer;">
        📅 All Kist Dates ▾
      </button>
    </div>
  `;

  const tableWrapper = table.closest(".table-wrap, .table-responsive") || table;
  tableWrapper.parentNode.insertBefore(bar, tableWrapper);

  const applyFilter = () => applyUnifiedKhataFilter(table);
  document.getElementById("mc-filter-kist-status").addEventListener("change", applyFilter);
  document.getElementById("mc-filter-kist-month").addEventListener("change", applyFilter);
  document.getElementById("mc-filter-kist-date-btn").addEventListener("click", () => {
    const curVal = document.getElementById("mc-filter-kist-date")?.value || "ALL";
    window.openKistDay1to31CalendarModal({
      currentDay: curVal === "ALL" ? 0 : Number(curVal),
      allowAll: true,
      title: "Filter by Kist Date (1 – 31)",
      onSelect: (picked) => {
        const hidden = document.getElementById("mc-filter-kist-date");
        const btn = document.getElementById("mc-filter-kist-date-btn");
        if (hidden) hidden.value = String(picked);
        if (btn) {
          btn.textContent =
            picked === "ALL" ? "📅 All Kist Dates ▾" : `📅 ${picked}${getKistOrdinalSuffix(picked)} of Month ▾`;
        }
        applyFilter();
      }
    });
  });
}

function applyUnifiedKhataFilter(table) {
  const statusVal = document.getElementById("mc-filter-kist-status")?.value || "ALL";
  const monthVal = document.getElementById("mc-filter-kist-month")?.value || "ALL";
  const dateVal = document.getElementById("mc-filter-kist-date")?.value || "ALL";

  const rows = Array.from(table.querySelectorAll("tbody tr"));
  let visible = 0;

  rows.forEach((tr) => {
    const meta = extractKhataRowMeta(tr);
    if (!meta.custName) return;

    const entry = getKistVaultEntry(meta.custName);
    const { schedule, dueDay } = generateMonthlyKistSchedule(
      meta.custName,
      meta.currentDue,
      meta.regularKist || entry.regular_kist
    );

    let show = true;
    if (statusVal === "PENDING" && meta.currentDue <= 0) show = false;
    if (statusVal === "PAID_FULL" && meta.currentDue > 0) show = false;
    if (show && dateVal !== "ALL" && String(dueDay) !== String(dateVal)) show = false;
    if (show && monthVal !== "ALL") {
      const hasKistInMonth = schedule.some(
        (s) => s.monthKey === monthVal && (statusVal !== "PENDING" || s.status !== "PAID")
      );
      if (!hasKistInMonth) show = false;
    }

    tr.dataset.mcFilterHidden = show ? "" : "1";
    tr.style.display = show ? "" : "none";
    if (show) visible++;
  });

  const badge = document.getElementById("mc-kist-filter-count");
  if (badge) badge.textContent = `${visible} Customer${visible === 1 ? "" : "s"}`;
  if (typeof window.enforceTop5RowsLimit === "function") window.enforceTop5RowsLimit();
}

// =========================================================
// 3. ENHANCE EVERY KHATA ROW (SAFE EVENT BINDING)
// =========================================================
function enhanceAllKhataTables() {
  const tables = Array.from(document.querySelectorAll("table")).filter(isKhataTable);

  tables.forEach((table) => {
    ensureUnifiedKhataFilterBar(table);

    table.style.setProperty("pointer-events", "auto", "important");
    if (table.parentElement) table.parentElement.style.setProperty("pointer-events", "auto", "important");

    const theadRow = table.querySelector("thead tr");
    let hasVaultCol = false;
    if (theadRow) {
      const ths = Array.from(theadRow.querySelectorAll("th"));
      hasVaultCol = ths.some((th) => th.dataset.mcVaultHeader === "1");
      if (!hasVaultCol && ths.length >= 2) {
        const actionTh = ths[ths.length - 1];
        const vaultTh = document.createElement("th");
        vaultTh.dataset.mcVaultHeader = "1";
        vaultTh.textContent = "DOCS & VAULT";
        theadRow.insertBefore(vaultTh, actionTh);
        hasVaultCol = true;
      }
    }

    table.querySelectorAll("tbody tr").forEach((tr) => {
      const tds = Array.from(tr.querySelectorAll("td"));
      if (tds.length < 4) return;

      const meta = extractKhataRowMeta(tr);
      if (!meta.custName) return;

      mcStoreCustomerMeta(meta.custName, meta);
      tr.classList.add("mc-khata-clickable-row");

      const vaultData = getKistVaultEntry(meta.custName);
      const patch = {};
      if (meta.regularKist > 0 && !vaultData.regular_kist) patch.regular_kist = meta.regularKist;
      if (meta.itemName && !vaultData.item_name) patch.item_name = meta.itemName;
      if (meta.totalPrice > 0 && !vaultData.total_price) patch.total_price = meta.totalPrice;
      if (meta.phone && !vaultData.phone) patch.phone = meta.phone;
      if (meta.imei && !vaultData.imei) patch.imei = meta.imei;
      if (meta.dateStr && !vaultData.purchase_date) patch.purchase_date = meta.dateStr;
      if (Object.keys(patch).length) saveKistVaultEntry(meta.custName, patch);

      const custTd = tds[1];
      if (custTd) {
        let dueBadge = custTd.querySelector(".mc-due-day-badge");
        if (!dueBadge) {
          dueBadge = document.createElement("div");
          dueBadge.className = "mc-due-day-badge";
          dueBadge.style.cssText =
            "margin-top:4px; display:inline-block; font-size:10.5px; font-weight:700; padding:2px 8px; border-radius:999px; background:rgba(15,118,110,0.1); color:#0f766e;";
          custTd.appendChild(dueBadge);
        }
        const dDay = vaultData.due_day || 10;
        dueBadge.textContent = `🗓 Kist Date: ${dDay}${getKistOrdinalSuffix(dDay)} of every month`;
      }

      if (hasVaultCol && !tr.querySelector("td[data-mc-vault-cell='1']")) {
        const actionTd = tds[tds.length - 1];
        const vaultTd = document.createElement("td");
        vaultTd.dataset.mcVaultCell = "1";
        vaultTd.appendChild(buildRowVaultButtonsElement(meta.custName));
        tr.insertBefore(vaultTd, actionTd);
      }

      tr.querySelectorAll("button[data-mc-passbook-btn='1']").forEach((extra) => extra.remove());

      const actionTd = Array.from(tr.querySelectorAll("td")).pop();
      if (actionTd && !actionTd.querySelector(".mc-open-pb-pill")) {
        const pbBtn = document.createElement("button");
        pbBtn.type = "button";
        pbBtn.className = "mc-open-pb-pill";
        pbBtn.textContent = "📒 Passbook";
        pbBtn.style.cssText =
          "margin-top:5px; padding:6px 11px; border-radius:10px; border:none; background:#0f766e; color:#fff; font-weight:800; font-size:11.5px; cursor:pointer; display:inline-flex; align-items:center; gap:4px;";
        pbBtn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          openFullKistPassbookModal(meta.custName, mcGetCustomerMeta(meta.custName), "passbook");
        });
        actionTd.appendChild(pbBtn);

        const waBtn = document.createElement("button");
        waBtn.type = "button";
        waBtn.className = "mc-open-wa-pill";
        waBtn.textContent = "📲 WhatsApp";
        waBtn.style.cssText =
          "margin-top:5px; margin-left:4px; padding:6px 10px; border-radius:10px; border:none; background:linear-gradient(135deg,#16a34a,#15803d); color:#fff; font-weight:800; font-size:11.5px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; box-shadow:0 4px 10px rgba(22,163,74,0.25);";
        waBtn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          window.shareFullCustomerSummaryWhatsApp(meta.custName, mcGetCustomerMeta(meta.custName));
        });
        actionTd.appendChild(waBtn);
      }

      const receiveBtn = Array.from(tr.querySelectorAll("button")).find((b) =>
        (b.textContent || "").toLowerCase().includes("receive kist")
      );
      if (receiveBtn && !receiveBtn.dataset.mcPenaltyWired) {
        receiveBtn.dataset.mcPenaltyWired = "1";
        const idMatch = (receiveBtn.getAttribute("onclick") || "").match(/receiveKistPayment\((\d+)\)/);
        const recId = idMatch ? Number(idMatch[1]) : null;
        receiveBtn.addEventListener(
          "click",
          (ev) => {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            const latestMeta = mcGetCustomerMeta(meta.custName);
            mcOpenReceiveKistSafe(
              meta.custName,
              latestMeta.currentDue ?? meta.currentDue,
              latestMeta.regularKist || vaultData.regular_kist,
              recId
            );
          },
          true
        );
      }
    });

    applyUnifiedKhataFilter(table);
  });
  if (typeof window.enforceTop5RowsLimit === "function") window.enforceTop5RowsLimit();
}

function buildRowVaultButtonsElement(custName) {
  const v = getKistVaultEntry(custName);
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:grid; grid-template-columns:1fr 1fr; gap:4px; min-width:154px;";

  const defs = [
    { tab: "bill_photos", text: `🧾 Bill (${v.bill_photos.length})`, active: v.bill_photos.length > 0, bg: "rgba(16,185,129,0.18)", fg: "#059669", span2: false },
    { tab: "cheque_photos", text: `🏦 Cheque (${v.cheque_photos.length})`, active: v.cheque_photos.length > 0, bg: "rgba(15,118,110,0.16)", fg: "#0f766e", span2: false },
    { tab: "form_photos", text: `📖 Form (${v.form_photos.length})`, active: v.form_photos.length > 0, bg: v.form_photos.length ? "rgba(16,185,129,0.18)" : "rgba(245,158,11,0.2)", fg: v.form_photos.length ? "#059669" : "#b45309", span2: false },
    { tab: "person_photos", text: `🧑 Person (${v.person_photos.length})`, active: v.person_photos.length > 0, bg: "rgba(14,165,233,0.18)", fg: "#0284c7", span2: false },
    { tab: "govt_id_photos", text: `🪪 Govt Valid ID (${v.govt_id_photos.length})`, active: v.govt_id_photos.length > 0, bg: "rgba(14,165,233,0.18)", fg: "#0284c7", span2: true }
  ];

  defs.forEach((d) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = d.text;
    btn.style.cssText = `border:none; padding:5px 6px; border-radius:8px; background:${d.active ? d.bg : "rgba(148,163,184,0.18)"}; color:${d.active ? d.fg : "var(--text)"}; font-size:10.5px; font-weight:800; cursor:pointer; white-space:nowrap;${d.span2 ? " grid-column:1 / -1;" : ""}`;
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openFullKistPassbookModal(custName, mcGetCustomerMeta(custName), d.tab);
    });
    wrap.appendChild(btn);
  });

  return wrap;
}

// =========================================================
// 4. WHATSAPP SHARING
// =========================================================
function buildCustomerWhatsAppSummaryText(customerName, meta = {}, docTypeLabel = "") {
  const entry = getKistVaultEntry(customerName);
  const phone = meta.phone || entry.phone || "N/A";
  const item = meta.itemName || entry.item_name || "Mobile / Item";
  const imei = meta.imei || entry.imei || "";
  const totalPrice = meta.totalPrice || entry.total_price || 0;
  const currentDue = meta.currentDue !== undefined ? meta.currentDue : 0;
  const regKist = meta.regularKist || entry.regular_kist || 0;
  const pDate = meta.dateStr || entry.purchase_date || new Date().toLocaleDateString("en-IN");
  const suffix = getKistOrdinalSuffix(entry.due_day);

  return [
    "*MOBILE CLINIC — CUSTOMER KHATA RECORD*",
    docTypeLabel ? `📄 *Document:* ${docTypeLabel}` : "",
    `👤 *Customer Name:* ${customerName}`,
    phone !== "N/A" ? `📞 *Customer Mobile:* ${phone}` : "",
    `📱 *Item Purchased:* ${item}`,
    imei ? `🔢 *IMEI Number:* ${imei}` : "",
    `📅 *Purchase Date:* ${pDate}`,
    totalPrice > 0 ? `💰 *Total Price:* Rs. ${Number(totalPrice).toLocaleString("en-IN")}` : "",
    regKist > 0 ? `🗓 *Monthly Kist:* Rs. ${Number(regKist).toLocaleString("en-IN")} (Every ${entry.due_day}${suffix} of month)` : "",
    `⏳ *Remaining Due:* Rs. ${Number(currentDue).toLocaleString("en-IN")}`,
    entry.total_penalty > 0 ? `⚠ *Late Penalty Applied:* Rs. ${entry.total_penalty}` : "",
    "\n_Shared from Mobile Clinic Shop Manager_"
  ]
    .filter(Boolean)
    .join("\n");
}

function dataUrlToFile(dataUrl, filename) {
  const arr = dataUrl.split(",");
  const mimeMatch = arr[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const ext = mime.includes("jpeg") || mime.includes("jpg") ? "jpg" : "png";
  const finalName = filename.replace(/\.(png|jpg|jpeg)$/i, "") + "." + ext;
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new File([u8arr], finalName, { type: mime });
}

function collectAllCustomerVaultFiles(customerName) {
  const entry = getKistVaultEntry(customerName);
  const safeBase = customerName.replace(/[^a-z0-9]/gi, "_") || "Customer";
  const buckets = [
    { key: "person_photos", label: "Person_Photo" },
    { key: "govt_id_photos", label: "Govt_Valid_ID" },
    { key: "form_photos", label: "Hardbook_Form" },
    { key: "bill_photos", label: "Bill_Receipt" },
    { key: "cheque_photos", label: "Security_Cheque" }
  ];

  const files = [];
  const itemsWithLabels = [];

  buckets.forEach((b) => {
    (entry[b.key] || []).forEach((src, idx) => {
      if (src && src.startsWith("data:image")) {
        const fname = `${safeBase}_${b.label}_${idx + 1}.png`;
        files.push(dataUrlToFile(src, fname));
        itemsWithLabels.push({ src, label: `${b.label.replace(/_/g, " ")} #${idx + 1}`, fname });
      }
    });
  });

  return { files, itemsWithLabels };
}

async function buildAndCopyCombinedDossierPng(customerName, meta, itemsWithLabels) {
  const entry = getKistVaultEntry(customerName);
  const cols = 2;
  const rows = Math.max(1, Math.ceil(itemsWithLabels.length / cols));
  const cellW = 430;
  const cellH = 320;
  const headerH = 230;
  const canvas = document.createElement("canvas");
  canvas.width = 920;
  canvas.height = headerH + (itemsWithLabels.length ? rows * (cellH + 45) + 30 : 40);
  const c = canvas.getContext("2d");

  c.fillStyle = "#fbf7ec";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.strokeStyle = "#7c2d12";
  c.lineWidth = 4;
  c.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  c.fillStyle = "#451a03";
  c.font = "bold 26px Georgia, serif";
  c.fillText("MOBILE CLINIC — COMPLETE CUSTOMER DOCUMENT DOSSIER", 34, 54);

  c.font = "bold 17px sans-serif";
  c.fillStyle = "#1c1917";
  const phone = meta.phone || entry.phone || "N/A";
  const item = meta.itemName || entry.item_name || "Mobile / Item";
  const total = meta.totalPrice || entry.total_price || 0;
  const due = meta.currentDue !== undefined ? meta.currentDue : 0;
  const kist = meta.regularKist || entry.regular_kist || 0;
  const suffix = getKistOrdinalSuffix(entry.due_day);

  c.fillText(`Customer: ${customerName}   |   Mobile: ${phone}`, 34, 92);
  c.fillText(`Item: ${item}${meta.imei || entry.imei ? ` (IMEI: ${meta.imei || entry.imei})` : ""}`, 34, 122);
  c.fillText(`Purchase Date: ${meta.dateStr || entry.purchase_date || "-"}   |   Total Price: Rs. ${Number(total).toLocaleString("en-IN")}`, 34, 152);
  c.fillStyle = "#b91c1c";
  c.fillText(`Monthly Kist: Rs. ${Number(kist).toLocaleString("en-IN")} (${entry.due_day}${suffix} of month)   |   Remaining Due: Rs. ${Number(due).toLocaleString("en-IN")}`, 34, 182);

  for (let i = 0; i < itemsWithLabels.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 28 + col * (cellW + 12);
    const y = headerH + row * (cellH + 45);
    c.fillStyle = "#7c2d12";
    c.font = "bold 14px sans-serif";
    c.fillText(itemsWithLabels[i].label, x, y + 16);
    c.strokeStyle = "#78716c";
    c.strokeRect(x, y + 22, cellW, cellH);

    await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min((cellW - 8) / img.width, (cellH - 8) / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        c.drawImage(img, x + (cellW - w) / 2, y + 22 + (cellH - h) / 2, w, h);
        resolve();
      };
      img.onerror = resolve;
      img.src = itemsWithLabels[i].src;
    });
  }

  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      let copied = false;
      try {
        if (blob && navigator.clipboard && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          copied = true;
        }
      } catch (e) {}
      resolve({ dataUrl: canvas.toDataURL("image/png"), copied });
    }, "image/png");
  });
}

function fallbackOpenWhatsAppSheet({ title, text, phone, files = [], dossierBuilder = null, filenameBase = "Khata" }) {
  if (typeof window.mcOpenWhatsAppShareModal === "function") {
    window.mcOpenWhatsAppShareModal({
      title,
      text,
      phoneNumbers: phone ? [{ label: title.replace(/^Share\s*/i, ""), phone }] : [],
      files,
      dossierBuilder,
      filenameBase
    });
    return;
  }

  document.getElementById("mc-wa-share-modal")?.remove();
  const digits = String(phone || "").replace(/\D/g, "");
  const waPhone = digits.length === 10 ? "91" + digits : digits.length >= 11 ? digits : "";
  const enc = encodeURIComponent(text);

  const modal = document.createElement("div");
  modal.id = "mc-wa-share-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10160; display:flex; align-items:center; justify-content:center; background:rgba(9,12,24,0.78); padding:14px;";
  modal.innerHTML = `
    <div style="max-width:440px; width:100%; background:#fff; color:#0f172a; border-radius:20px; padding:18px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <h3 style="margin:0; font-size:16px; font-weight:900;">📲 ${escapeKhataHtml(title)}</h3>
        <button type="button" data-close-wa="1" style="border:none; width:30px; height:30px; border-radius:50%; background:#f1f5f9; font-weight:900; cursor:pointer;">✕</button>
      </div>
      <textarea readonly rows="6" style="width:100%; padding:10px; border-radius:12px; border:1px solid #cbd5e1; margin-bottom:10px; font-size:12px;">${escapeKhataHtml(text)}</textarea>
      <div style="display:flex; flex-direction:column; gap:8px;">
        ${waPhone ? `<a href="https://wa.me/${waPhone}?text=${enc}" target="_blank" rel="noopener noreferrer" style="text-align:center; text-decoration:none; padding:11px; border-radius:12px; background:#16a34a; color:#fff; font-weight:900;">💬 Send to Customer (${escapeKhataHtml(phone)})</a>` : ""}
        <a href="https://wa.me/?text=${enc}" target="_blank" rel="noopener noreferrer" style="text-align:center; text-decoration:none; padding:11px; border-radius:12px; background:#059669; color:#fff; font-weight:900;">📲 Open WhatsApp (Pick Contact)</a>
        <a href="whatsapp://send?text=${enc}" style="text-align:center; text-decoration:none; padding:10px; border-radius:12px; border:1.5px solid #16a34a; color:#15803d; font-weight:900;">📱 Launch WhatsApp App</a>
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal || ev.target.closest("[data-close-wa]")) modal.remove();
  });
}

window.shareVaultPhotoToWhatsApp = function (customerName, bucketKey, index, meta = {}) {
  const entry = getKistVaultEntry(customerName);
  const photos = entry[bucketKey] || [];
  const src = photos[index];
  if (!src) return;

  const docLabels = {
    bill_photos: "Customer Bill Receipt",
    cheque_photos: "Security Cheque Copy",
    form_photos: "Signed Hardbook Agreement Form",
    person_photos: "Customer Face Photo",
    govt_id_photos: "Customer Government Valid ID"
  };
  const label = docLabels[bucketKey] || "Customer Document";
  const shareText = buildCustomerWhatsAppSummaryText(customerName, meta, label);
  const file = dataUrlToFile(src, `${customerName.replace(/[^a-z0-9]/gi, "_")}_${bucketKey}_${index + 1}.png`);
  fallbackOpenWhatsAppSheet({
    title: `${customerName} — ${label}`,
    text: shareText,
    phone: meta.phone || entry.phone || "",
    files: [file],
    filenameBase: `${customerName}_${bucketKey}`
  });
};

window.shareFullCustomerSummaryWhatsApp = function (customerName, meta = {}) {
  const entry = getKistVaultEntry(customerName);
  const { files, itemsWithLabels } = collectAllCustomerVaultFiles(customerName);
  const shareText = buildCustomerWhatsAppSummaryText(
    customerName,
    meta,
    `Complete Khata Passbook (Bills: ${entry.bill_photos.length}, Cheques: ${entry.cheque_photos.length}, Hardbook Form: ${entry.form_photos.length}, Person Photo: ${entry.person_photos.length}, Govt Valid ID: ${entry.govt_id_photos.length})`
  );

  fallbackOpenWhatsAppSheet({
    title: `${customerName} — Khata & Docs`,
    text: shareText,
    phone: meta.phone || entry.phone || "",
    files,
    dossierBuilder: itemsWithLabels.length ? () => buildAndCopyCombinedDossierPng(customerName, meta, itemsWithLabels) : null,
    filenameBase: `${customerName}_Complete_Khata`
  });
};

// =========================================================
// 5. NEW KHATA FORM WIRING
// =========================================================
function wireNewKhataFormMandatoryAgreement() {
  const forms = Array.from(document.querySelectorAll("form"));
  const khataForm = forms.find((f) => {
    const txt = f.textContent || "";
    return txt.includes("Customer Name") && (txt.includes("IMEI") || txt.includes("Down Payment") || txt.includes("Cash Price"));
  });

  if (!khataForm || khataForm.dataset.mcMandatoryWired) return;
  khataForm.dataset.mcMandatoryWired = "1";

  const recommendedDay = getRecommendedKistDueDay(new Date());
  const injectBox = document.createElement("div");
  injectBox.id = "mc-khata-mandatory-setup";
  injectBox.style.cssText =
    "margin:12px 0; padding:14px; border-radius:16px; background:rgba(15,118,110,0.06); border:1px dashed rgba(15,118,110,0.38); display:flex; flex-direction:column; gap:10px; grid-column:1 / -1;";

  injectBox.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
      <strong style="font-size:13px; color:#0f766e;">📅 Select Kist Payment Date (1 – 31) & Hardbook</strong>
      <span id="mc-form-signed-badge" style="font-size:11px; font-weight:900; padding:3px 9px; border-radius:999px; background:rgba(244,63,94,0.14); color:#e11d48;">⚠ Signature Pending (Mandatory)</span>
    </div>
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(155px, 1fr)); gap:8px;">
      <div>
        <label style="font-size:11px; font-weight:800; display:block; margin-bottom:3px;">Decided Regular Kist (Rs./mo)</label>
        <input type="number" id="mc-new-regular-kist" placeholder="Auto or enter e.g. 4000" min="0" style="width:100%; padding:9px 11px; border-radius:12px; border:1px solid var(--border); background:var(--card); color:var(--text); font-weight:800;" />
      </div>
      <div>
        <label style="font-size:11px; font-weight:800; display:block; margin-bottom:3px;">Monthly Kist Date (1 – 31)</label>
        <input type="hidden" id="mc-new-due-day" value="${recommendedDay}" />
        <button type="button" id="mc-new-due-day-btn" style="width:100%; padding:9px 11px; border-radius:12px; border:1.5px solid #0f766e; background:var(--card); color:var(--text); font-weight:800; font-size:12.5px; cursor:pointer; display:flex; justify-content:space-between; align-items:center;">
          <span id="mc-new-due-day-label">📅 ${recommendedDay}${getKistOrdinalSuffix(recommendedDay)} of every month</span>
          <span style="font-size:11px; color:#0f766e;">▼ Pick 1–31</span>
        </button>
      </div>
      <div>
        <label style="font-size:11px; font-weight:800; display:block; margin-bottom:3px;">1st Kist Start Date (Optional)</label>
        <input type="hidden" id="mc-new-first-kist-date" value="" />
        <div style="display:flex; gap:5px;">
          <button type="button" id="mc-new-first-kist-btn" style="flex:1; padding:9px 10px; border-radius:12px; border:1px solid var(--border); background:var(--card); color:var(--text); font-weight:800; font-size:12px; cursor:pointer; text-align:left;">📅 Auto Next Cycle</button>
          <button type="button" id="mc-new-first-kist-clear" title="Clear exact start date" style="display:none; border:1px solid var(--border); padding:0 10px; border-radius:12px; background:var(--card); color:#e11d48; font-weight:900; cursor:pointer;">✕</button>
        </div>
      </div>
    </div>
    <div id="mc-new-due-cal-drawer" style="display:none; padding:11px; border-radius:14px; background:var(--card); border:1px solid var(--border);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <span style="font-size:11.5px; font-weight:800; color:#0f766e;">📅 Tap Kist Date (1 to 31 only):</span>
        <button type="button" id="mc-new-due-cal-close" style="border:none; background:rgba(148,163,184,0.2); border-radius:999px; padding:2px 9px; font-size:11px; font-weight:900; cursor:pointer; color:var(--text);">Done</button>
      </div>
      <div id="mc-new-due-cal-grid">${buildDay1to31GridHtml(recommendedDay, "mc-new-due-cal-cell")}</div>
    </div>
    <div id="mc-kist-date-rule-hint" style="font-size:11px; color:#0f766e; font-weight:700;">Selected Kist Date: <strong>${recommendedDay}${getKistOrdinalSuffix(recommendedDay)} of every month</strong></div>
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <button type="button" id="mc-open-mandatory-form-btn" style="flex:2; min-width:190px; border:none; padding:10px 14px; border-radius:12px; background:linear-gradient(135deg,#7c2d12,#991b1b); color:#fef3c7; font-weight:900; font-size:12.5px; cursor:pointer;">📖 Open Hardbook Form & Sign / Capture</button>
      <label style="flex:1; min-width:120px; display:inline-flex; align-items:center; justify-content:center; gap:5px; padding:10px 10px; border-radius:12px; background:rgba(16,185,129,0.16); color:#059669; font-weight:800; font-size:12px; cursor:pointer;">📷 Capture Face<input type="file" id="mc-new-person-capture-input" accept="image/*" capture="user" style="display:none;" /></label>
      <label style="flex:1; min-width:120px; display:inline-flex; align-items:center; justify-content:center; gap:5px; padding:10px 10px; border-radius:12px; background:rgba(14,165,233,0.16); color:#0284c7; font-weight:800; font-size:12px; cursor:pointer;">🪪 Capture Govt ID<input type="file" id="mc-new-govtid-capture-input" accept="image/*" capture="environment" style="display:none;" /></label>
    </div>
    <div id="mc-new-person-preview" style="font-size:11.5px; font-weight:700; color:#059669;"></div>
  `;

  const submitBtn = khataForm.querySelector('button[type="submit"]') || Array.from(khataForm.querySelectorAll("button")).pop();
  if (submitBtn) submitBtn.parentNode.insertBefore(injectBox, submitBtn);
  else khataForm.appendChild(injectBox);

  const syncDueDayVisuals = (dayNum, extraNote = "") => {
    const dueHidden = document.getElementById("mc-new-due-day");
    if (dueHidden) dueHidden.value = String(dayNum);
    const lbl = document.getElementById("mc-new-due-day-label");
    if (lbl) lbl.textContent = `📅 ${dayNum}${getKistOrdinalSuffix(dayNum)} of every month`;

    const gridWrap = document.getElementById("mc-new-due-cal-grid");
    if (gridWrap) {
      gridWrap.innerHTML = buildDay1to31GridHtml(dayNum, "mc-new-due-cal-cell");
      gridWrap.querySelectorAll(".mc-new-due-cal-cell").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.getElementById("mc-new-first-kist-date").value = "";
          document.getElementById("mc-new-first-kist-btn").textContent = "📅 Auto Next Cycle";
          document.getElementById("mc-new-first-kist-clear").style.display = "none";
          syncDueDayVisuals(Number(btn.dataset.day));
          document.getElementById("mc-new-due-cal-drawer").style.display = "none";
        });
      });
    }
    const hint = document.getElementById("mc-kist-date-rule-hint");
    if (hint) hint.innerHTML = `Selected Kist Date: <strong>${dayNum}${getKistOrdinalSuffix(dayNum)} of every month</strong>${extraNote ? ` (${extraNote})` : ""}`;
  };

  syncDueDayVisuals(recommendedDay);

  document.getElementById("mc-new-due-day-btn").addEventListener("click", () => {
    const drawer = document.getElementById("mc-new-due-cal-drawer");
    drawer.style.display = drawer.style.display === "none" ? "block" : "none";
  });
  document.getElementById("mc-new-due-cal-close").addEventListener("click", () => {
    document.getElementById("mc-new-due-cal-drawer").style.display = "none";
  });

  document.getElementById("mc-new-first-kist-btn").addEventListener("click", () => {
    window.openInteractivePayDateCalendarModal({
      currentIso: document.getElementById("mc-new-first-kist-date")?.value || "",
      title: "Select 1st Kist Start Date",
      onSelect: (pickedIso) => {
        document.getElementById("mc-new-first-kist-date").value = pickedIso;
        document.getElementById("mc-new-first-kist-btn").textContent = `📅 ${formatIsoToReadable(pickedIso)}`;
        document.getElementById("mc-new-first-kist-clear").style.display = "inline-block";
        const d = new Date(pickedIso + "T00:00:00");
        if (!isNaN(d)) syncDueDayVisuals(d.getDate(), `Starts ${formatIsoToReadable(pickedIso)}`);
      }
    });
  });

  document.getElementById("mc-new-first-kist-clear").addEventListener("click", () => {
    document.getElementById("mc-new-first-kist-date").value = "";
    document.getElementById("mc-new-first-kist-btn").textContent = "📅 Auto Next Cycle";
    document.getElementById("mc-new-first-kist-clear").style.display = "none";
    syncDueDayVisuals(Number(document.getElementById("mc-new-due-day")?.value || recommendedDay));
  });

  const regKistEl = document.getElementById("mc-new-regular-kist");
  let userEditedRegKist = false;
  regKistEl.addEventListener("input", () => { userEditedRegKist = regKistEl.value.trim() !== ""; });

  const syncCalculatedKist = () => {
    if (userEditedRegKist) return;
    const cash = Number(document.getElementById("cust-sold-price")?.value || 0);
    const down = Number(document.getElementById("cust-paid-now")?.value || 0);
    const rate = Number(document.getElementById("cust-interest")?.value || 0);
    const months = Math.max(1, Number(document.getElementById("cust-total-kists")?.value || 1));
    const principal = Math.max(0, cash - down);
    const totalBal = principal + Math.round((principal * rate) / 100);
    regKistEl.value = totalBal > 0 ? String(Math.ceil(totalBal / months)) : "";
  };
  ["cust-sold-price", "cust-paid-now", "cust-interest", "cust-total-kists"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", syncCalculatedKist);
  });

  let pendingFormPng = "";
  let pendingPersonPhotos = [];
  let pendingGovtIdPhotos = [];

  const updateAttachmentStatus = () => {
    const parts = [];
    if (pendingPersonPhotos.length) parts.push(`${pendingPersonPhotos.length} Face Photo(s)`);
    if (pendingGovtIdPhotos.length) parts.push(`${pendingGovtIdPhotos.length} Govt ID(s)`);
    document.getElementById("mc-new-person-preview").textContent = parts.length ? `✅ Attached: ${parts.join(" • ")}` : "";
  };

  document.getElementById("mc-new-person-capture-input").addEventListener("change", async (e) => {
    for (const f of Array.from(e.target.files || [])) pendingPersonPhotos.push(await mcCompressImageFallback(f, 900, 0.82));
    updateAttachmentStatus();
  });

  document.getElementById("mc-new-govtid-capture-input").addEventListener("change", async (e) => {
    for (const f of Array.from(e.target.files || [])) pendingGovtIdPhotos.push(await mcCompressImageFallback(f, 950, 0.84));
    updateAttachmentStatus();
  });

  document.getElementById("mc-open-mandatory-form-btn").addEventListener("click", () => {
    const inputs = Array.from(khataForm.querySelectorAll("input"));
    mcOpenAgreementFormSafe({
      customerName: inputs.find((i) => (i.placeholder || "").toLowerCase().includes("name"))?.value.trim() || "Customer",
      mobileNumber: inputs.find((i) => (i.placeholder || "").toLowerCase().includes("mobile"))?.value.trim() || "",
      itemName: inputs.find((i) => (i.placeholder || "").toLowerCase().includes("phone") || (i.placeholder || "").toLowerCase().includes("item"))?.value.trim() || "Mobile / Item",
      imei: inputs.find((i) => (i.placeholder || "").toLowerCase().includes("imei"))?.value.trim() || "",
      itemPrice: inputs.find((i) => (i.placeholder || "").toLowerCase().includes("cash price") || (i.placeholder || "").toLowerCase().includes("price"))?.value.trim() || "0",
      purchaseDate: new Date().toLocaleDateString("en-IN"),
      onSignedPng: (pngDataUrl) => {
        pendingFormPng = pngDataUrl;
        const badge = document.getElementById("mc-form-signed-badge");
        if (badge) {
          badge.textContent = "✅ Hardbook Form Signed & PNG Ready";
          badge.style.background = "rgba(16,185,129,0.16)";
          badge.style.color = "#059669";
        }
      }
    });
  });

  khataForm.addEventListener("submit", async (ev) => {
    const inputs = Array.from(khataForm.querySelectorAll("input"));
    const custName = inputs.find((i) => (i.placeholder || "").toLowerCase().includes("name"))?.value.trim() || "";
    const mobileNum = inputs.find((i) => (i.placeholder || "").toLowerCase().includes("mobile"))?.value.trim() || "";
    const itemName = inputs.find((i) => (i.placeholder || "").toLowerCase().includes("phone") || (i.placeholder || "").toLowerCase().includes("item"))?.value.trim() || "";
    const imeiVal = inputs.find((i) => (i.placeholder || "").toLowerCase().includes("imei"))?.value.trim() || "";
    const cashPrice = Number(document.getElementById("cust-sold-price")?.value || inputs.find((i) => (i.placeholder || "").toLowerCase().includes("cash price") || (i.placeholder || "").toLowerCase().includes("price"))?.value || 0);
    const downPay = Number(document.getElementById("cust-paid-now")?.value || 0);
    const intRate = Number(document.getElementById("cust-interest")?.value || 0);
    const totalMonths = Math.max(1, Number(document.getElementById("cust-total-kists")?.value || 1));

    if (!pendingFormPng) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      alert("Mandatory Customer Hardbook Form is not signed yet!\n\nPlease tap 'Open Hardbook Form & Sign / Capture' and take the customer's signature first.");
      document.getElementById("mc-open-mandatory-form-btn")?.click();
      return false;
    }

    if (custName) {
      const principal = Math.max(0, cashPrice - downPay);
      const totalLoan = principal + Math.round((principal * intRate) / 100);
      const fallbackReg = totalLoan > 0 ? Math.ceil(totalLoan / totalMonths) : 0;
      const regKist = Number(document.getElementById("mc-new-regular-kist")?.value || 0) || fallbackReg;
      const firstDueDateVal = document.getElementById("mc-new-first-kist-date")?.value || "";
      const dueDay = Number(document.getElementById("mc-new-due-day")?.value || recommendedDay);
      const existing = getKistVaultEntry(custName);

      saveKistVaultEntry(custName, {
        regular_kist: regKist || existing.regular_kist,
        due_day: dueDay,
        first_due_date: firstDueDateVal || existing.first_due_date || "",
        total_months: totalMonths,
        phone: mobileNum || existing.phone,
        imei: imeiVal || existing.imei,
        item_name: itemName,
        total_price: cashPrice,
        purchase_date: new Date().toLocaleDateString("en-IN"),
        form_photos: [...existing.form_photos, pendingFormPng],
        person_photos: [...existing.person_photos, ...pendingPersonPhotos],
        govt_id_photos: [...existing.govt_id_photos, ...pendingGovtIdPhotos]
      });

      if (itemName && typeof window.adjustConnectedStockQuantity === "function") {
        await window.adjustConnectedStockQuantity(itemName, -1, { category: "Mobiles", sellPrice: cashPrice });
      }

      pendingFormPng = "";
      pendingPersonPhotos = [];
      pendingGovtIdPhotos = [];
      userEditedRegKist = false;
      const badge = document.getElementById("mc-form-signed-badge");
      if (badge) {
        badge.textContent = "⚠ Signature Pending (Mandatory)";
        badge.style.background = "rgba(244,63,94,0.14)";
        badge.style.color = "#e11d48";
      }
      document.getElementById("mc-new-person-preview").textContent = "";
    }
  }, true);
}

// =========================================================
// 6. FULL KIST PASSBOOK & 5-BUCKET VAULT POPUP (NO INLINE JSON)
// =========================================================
window.openFullKistPassbookModal = function (customerName, meta = {}, activeTab = "passbook") {
  document.getElementById("mc-full-passbook-modal")?.remove();

  const storedMeta = mcGetCustomerMeta(customerName);
  const entry = getKistVaultEntry(customerName);
  const mergedMeta = {
    ...storedMeta,
    ...(meta || {}),
    custName: customerName,
    phone: (meta && meta.phone) || storedMeta.phone || entry.phone || "",
    imei: (meta && meta.imei) || storedMeta.imei || entry.imei || "",
    itemName: (meta && meta.itemName) || storedMeta.itemName || entry.item_name || "Mobile / Item",
    regularKist: (meta && meta.regularKist) || storedMeta.regularKist || entry.regular_kist || 0,
    currentDue: meta && meta.currentDue !== undefined ? meta.currentDue : storedMeta.currentDue !== undefined ? storedMeta.currentDue : 0
  };
  mcStoreCustomerMeta(customerName, mergedMeta);

  const regKist = mergedMeta.regularKist;
  const currentDue = mergedMeta.currentDue;
  const itemName = mergedMeta.itemName;
  const { schedule, dueDay } = generateMonthlyKistSchedule(customerName, currentDue, regKist);
  const suffix = getKistOrdinalSuffix(dueDay);

  const tabs = [
    { id: "passbook", label: `📒 Schedule & Passbook (${schedule.length})` },
    { id: "bill_photos", label: `🧾 Bills (${entry.bill_photos.length})` },
    { id: "cheque_photos", label: `🏦 Cheques (${entry.cheque_photos.length})` },
    { id: "form_photos", label: `📖 Hardbook Form (${entry.form_photos.length})` },
    { id: "person_photos", label: `🧑 Person (${entry.person_photos.length})` },
    { id: "govt_id_photos", label: `🪪 Govt ID (${entry.govt_id_photos.length})` }
  ];

  const modal = document.createElement("div");
  modal.id = "mc-full-passbook-modal";
  modal.style.cssText =
    "position:fixed; inset:0; z-index:10065; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(7px); padding:12px; overflow-y:auto;";

  modal.innerHTML = `
    <div style="max-width:580px; width:100%; max-height:92vh; overflow-y:auto; background:var(--card, #ffffff); color:var(--text, #0f172a); border-radius:24px; padding:18px; box-shadow:0 26px 60px rgba(0,0,0,0.38); border:1px solid var(--border);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:10px;">
        <div>
          <button type="button" id="pb-due-day-trigger" style="border:1px solid rgba(15,118,110,0.3); font-size:10.5px; font-weight:800; letter-spacing:0.05em; padding:4px 10px; border-radius:999px; background:rgba(15,118,110,0.12); color:#0f766e; cursor:pointer;">📅 KIST DATE: ${dueDay}${suffix} OF EVERY MONTH ✎</button>
          <h3 style="margin:5px 0 2px; font-size:18px; font-weight:900;">${escapeKhataHtml(customerName)}</h3>
          <div style="font-size:12px; color:var(--muted);">
            ${mergedMeta.phone ? `📞 <strong>${escapeKhataHtml(mergedMeta.phone)}</strong> • ` : ""}
            Item: <strong>${escapeKhataHtml(itemName)}</strong>
            ${mergedMeta.imei ? ` • IMEI: <strong>${escapeKhataHtml(mergedMeta.imei)}</strong>` : ""}
          </div>
        </div>
        <button type="button" id="pb-close-btn" style="border:none; background:rgba(148,163,184,0.2); width:32px; height:32px; border-radius:50%; font-weight:900; cursor:pointer; color:var(--text);">✕</button>
      </div>
      <div style="margin-bottom:12px;">
        <button type="button" id="pb-share-all-btn" style="width:100%; border:none; padding:9px 14px; border-radius:12px; background:linear-gradient(135deg,#16a34a,#15803d); color:#fff; font-weight:900; font-size:12.5px; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:7px; box-shadow:0 6px 16px rgba(22,163,74,0.28);">📲 Share All Documents & Customer Details on WhatsApp</button>
      </div>
      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin-bottom:12px;">
        <div style="padding:9px 10px; border-radius:13px; background:rgba(244,63,94,0.1); border:1px solid rgba(244,63,94,0.22);">
          <div style="font-size:10.5px; font-weight:800; color:#be123c;">REMAINING DUE</div>
          <div style="font-size:15px; font-weight:900; color:#e11d48;">₹${Number(currentDue).toLocaleString("en-IN")}</div>
        </div>
        <div style="padding:9px 10px; border-radius:13px; background:rgba(15,118,110,0.09); border:1px solid rgba(15,118,110,0.22);">
          <div style="font-size:10.5px; font-weight:800; color:#0f766e;">REGULAR KIST</div>
          <div style="font-size:15px; font-weight:900; color:#0f766e;">₹${Number(regKist).toLocaleString("en-IN")}</div>
        </div>
        <div style="padding:9px 10px; border-radius:13px; background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.26);">
          <div style="font-size:10.5px; font-weight:800; color:#b45309;">LATE PENALTIES</div>
          <div style="font-size:15px; font-weight:900; color:#d97706;">₹${Number(entry.total_penalty || 0).toLocaleString("en-IN")}</div>
        </div>
      </div>
      <div id="mc-passbook-tabs" style="display:flex; gap:6px; overflow-x:auto; padding-bottom:8px; margin-bottom:12px; border-bottom:1px solid var(--border); scrollbar-width:none;"></div>
      <div id="mc-passbook-tab-body"></div>
    </div>
  `;

  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
  document.getElementById("pb-close-btn").onclick = () => modal.remove();
  document.getElementById("pb-share-all-btn").onclick = () => window.shareFullCustomerSummaryWhatsApp(customerName, mergedMeta);

  document.getElementById("pb-due-day-trigger").onclick = () => {
    window.openKistDay1to31CalendarModal({
      currentDay: dueDay,
      title: "Select Monthly Kist Date",
      onSelect: (newDay) => {
        saveKistVaultEntry(customerName, { due_day: newDay });
        enhanceAllKhataTables();
        openFullKistPassbookModal(customerName, mergedMeta, activeTab);
      }
    });
  };

  const tabBar = document.getElementById("mc-passbook-tabs");
  tabs.forEach((t) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = t.label;
    btn.style.cssText = `flex:0 0 auto; border:none; padding:7px 11px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer; background:${activeTab === t.id ? "#0f766e" : "rgba(148,163,184,0.15)"}; color:${activeTab === t.id ? "#fff" : "var(--text)"};`;
    btn.addEventListener("click", () => openFullKistPassbookModal(customerName, mergedMeta, t.id));
    tabBar.appendChild(btn);
  });

  const bodyEl = document.getElementById("mc-passbook-tab-body");

  if (activeTab === "passbook") {
    bodyEl.innerHTML = `
      <div style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
        <button type="button" id="pb-receive-kist-btn" style="flex:1; min-width:160px; border:none; padding:10px 14px; border-radius:12px; background:linear-gradient(135deg,#f59e0b,#d97706); color:#fff; font-weight:900; font-size:12.5px; cursor:pointer;">💰 + Receive Kist / View Dates</button>
        <button type="button" id="pb-sign-ledger-btn" style="flex:1; min-width:160px; border:none; padding:10px 14px; border-radius:12px; background:linear-gradient(135deg,#7c2d12,#991b1b); color:#fef3c7; font-weight:900; font-size:12.5px; cursor:pointer;">📖 Sign Hardbook Ledger Form</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:7px;">
        ${schedule.map((s) => {
          const isPaid = s.status === "PAID";
          const isCovered = s.status === "COVERED";
          const isOverdue = s.status === "OVERDUE";
          const bg = isPaid || isCovered ? "rgba(16,185,129,0.1)" : isOverdue ? "rgba(244,63,94,0.12)" : "rgba(148,163,184,0.1)";
          const badgeColor = isPaid || isCovered ? "#059669" : isOverdue ? "#e11d48" : "#0f766e";
          const badgeText = isPaid ? `✅ PAID (${s.paidDate})` : isCovered ? "✅ COVERED BY EXTRA" : isOverdue ? "⚠ OVERDUE (+Rs. 400)" : "🗓 UPCOMING";
          let adjNote = "";
          if (!isPaid && s.prevAdjustment) {
            adjNote = s.prevAdjustment > 0
              ? ` <span style="color:#e11d48; font-weight:800;">(Includes +₹${s.prevAdjustment.toLocaleString("en-IN")} prev short/penalty)</span>`
              : ` <span style="color:#059669; font-weight:800;">(-₹${Math.abs(s.prevAdjustment).toLocaleString("en-IN")} extra paid deducted)</span>`;
          }
          let carryBadge = "";
          if (isPaid && s.carryToNext) {
            carryBadge = s.carryToNext > 0
              ? `<div style="font-size:10.5px; color:#b45309; font-weight:800;">➡️ +₹${s.carryToNext.toLocaleString("en-IN")} added to next kist</div>`
              : `<div style="font-size:10.5px; color:#059669; font-weight:800;">⬇️ ₹${Math.abs(s.carryToNext).toLocaleString("en-IN")} extra deducted from next kist</div>`;
          }
          return `
            <div style="padding:10px 12px; border-radius:13px; background:${bg}; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
              <div>
                <strong style="font-size:13px;">Kist #${s.index} • Due: ${escapeKhataHtml(s.dueDateStr)}</strong>
                <div style="font-size:11.5px; color:var(--muted);">
                  ${isPaid ? `Paid: <strong style="color:#059669;">₹${s.amountPaid.toLocaleString("en-IN")}</strong>${s.penalty > 0 ? ` • <span style="color:#e11d48; font-weight:800;">+₹${s.penalty} Late Penalty</span>` : ""}${carryBadge}` : `Expected Kist: <strong>₹${Number(s.expectedAmount || 0).toLocaleString("en-IN")}</strong>${adjNote}`}
                </div>
              </div>
              <span style="font-size:11px; font-weight:900; padding:4px 9px; border-radius:999px; background:var(--card); color:${badgeColor};">${badgeText}</span>
            </div>`;
        }).join("")}
      </div>
    `;

    document.getElementById("pb-receive-kist-btn").onclick = () => {
      modal.remove();
      mcOpenReceiveKistSafe(customerName, currentDue, regKist);
    };
    document.getElementById("pb-sign-ledger-btn").onclick = () => {
      mcOpenAgreementFormSafe({
        customerName,
        mobileNumber: mergedMeta.phone || "",
        itemName,
        imei: mergedMeta.imei || "",
        itemPrice: String(currentDue || entry.total_price || 0),
        onSignedPng: (png) => {
          const cur = getKistVaultEntry(customerName);
          saveKistVaultEntry(customerName, { form_photos: [...cur.form_photos, png] });
          openFullKistPassbookModal(customerName, mergedMeta, "form_photos");
        }
      });
    };
  } else {
    const photos = entry[activeTab] || [];
    const isFormBucket = activeTab === "form_photos";
    const isPersonBucket = activeTab === "person_photos";
    const bucketLabels = {
      bill_photos: "Bill Receipt",
      cheque_photos: "Security Cheque",
      form_photos: "Hardbook Form",
      person_photos: "Customer Face Photo",
      govt_id_photos: "Government Valid ID"
    };
    const captureMode = isPersonBucket ? "user" : "environment";

    bodyEl.innerHTML = `
      <div style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
        ${isFormBucket ? `<button type="button" id="pb-sign-new-form-btn" style="flex:1 1 100%; border:none; padding:10px 14px; border-radius:12px; background:linear-gradient(135deg,#7c2d12,#991b1b); color:#fef3c7; font-weight:900; font-size:12.5px; cursor:pointer;">✍️ Sign Digital Hardbook Form (PNG)</button>` : ""}
        <label style="flex:1; min-width:140px; text-align:center; padding:10px 12px; border-radius:12px; background:linear-gradient(135deg,#10b981,#059669); color:#fff; font-weight:900; font-size:12px; cursor:pointer;">📷 Capture ${bucketLabels[activeTab]}<input type="file" id="pb-capture-bucket-input" accept="image/*" capture="${captureMode}" style="display:none;" /></label>
        <label style="flex:1; min-width:140px; text-align:center; padding:10px 12px; border-radius:12px; background:#1d4ed8; color:#fff; font-weight:800; font-size:12px; cursor:pointer;">🖼 Upload from Gallery<input type="file" id="pb-upload-bucket-input" accept="image/*" multiple style="display:none;" /></label>
      </div>
      <div id="pb-photo-list" style="display:grid; grid-template-columns:1fr; gap:12px;"></div>
    `;

    const listEl = document.getElementById("pb-photo-list");
    if (!photos.length) {
      listEl.innerHTML = `<div style="padding:22px; text-align:center; color:var(--muted); font-size:12.5px; border:1px dashed var(--border); border-radius:14px;">No ${bucketLabels[activeTab]} captured or uploaded yet.</div>`;
    } else {
      photos.forEach((src, idx) => {
        const card = document.createElement("div");
        card.style.cssText = "border:1.5px solid var(--border); border-radius:14px; overflow:hidden; background:#fbf7ec;";
        const img = document.createElement("img");
        img.src = src;
        img.style.cssText = "width:100%; max-height:320px; object-fit:contain; display:block;";
        card.appendChild(img);

        const bar = document.createElement("div");
        bar.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; padding:9px 12px; background:var(--card);";

        const waBtn = document.createElement("button");
        waBtn.type = "button";
        waBtn.textContent = "📲 Share on WhatsApp";
        waBtn.style.cssText = "border:none; padding:6px 11px; border-radius:9px; background:#16a34a; color:#fff; font-size:11.5px; font-weight:900; cursor:pointer;";
        waBtn.onclick = () => window.shareVaultPhotoToWhatsApp(customerName, activeTab, idx, mergedMeta);
        bar.appendChild(waBtn);

        const right = document.createElement("div");
        right.style.cssText = "display:flex; align-items:center; gap:10px;";

        const dl = document.createElement("a");
        dl.href = src;
        dl.download = `${customerName}_${activeTab}_${idx + 1}.png`;
        dl.textContent = "⬇ Save PNG";
        dl.style.cssText = "font-size:11.5px; font-weight:800; color:#0f766e; text-decoration:none;";
        right.appendChild(dl);

        const del = document.createElement("button");
        del.type = "button";
        del.textContent = "🗑 Delete";
        del.style.cssText = "border:none; background:none; color:#e11d48; font-size:11.5px; font-weight:800; cursor:pointer;";
        del.onclick = () => deleteVaultDocPhoto(customerName, activeTab, idx, mergedMeta);
        right.appendChild(del);

        bar.appendChild(right);
        card.appendChild(bar);
        listEl.appendChild(card);
      });
    }

    if (isFormBucket) {
      document.getElementById("pb-sign-new-form-btn").onclick = () => {
        mcOpenAgreementFormSafe({
          customerName,
          mobileNumber: mergedMeta.phone || "",
          itemName,
          imei: mergedMeta.imei || "",
          itemPrice: String(currentDue || entry.total_price || 0),
          purchaseDate: entry.purchase_date || new Date().toLocaleDateString("en-IN"),
          onSignedPng: (png) => {
            const latest = getKistVaultEntry(customerName);
            saveKistVaultEntry(customerName, { form_photos: [...latest.form_photos, png] });
            openFullKistPassbookModal(customerName, mergedMeta, "form_photos");
          }
        });
      };
    }

    const handleBucketFiles = async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      const latest = getKistVaultEntry(customerName);
      const added = [];
      for (const f of files) added.push(await mcCompressImageFallback(f, 950, 0.84));
      saveKistVaultEntry(customerName, { [activeTab]: [...latest[activeTab], ...added] });
      openFullKistPassbookModal(customerName, mergedMeta, activeTab);
    };

    document.getElementById("pb-capture-bucket-input").addEventListener("change", handleBucketFiles);
    document.getElementById("pb-upload-bucket-input").addEventListener("change", handleBucketFiles);
  }
};

window.deleteVaultDocPhoto = function (customerName, bucketKey, index, meta = {}) {
  if (!confirm("Delete this photo?")) return;
  const latest = getKistVaultEntry(customerName);
  const arr = [...(latest[bucketKey] || [])];
  arr.splice(index, 1);
  saveKistVaultEntry(customerName, { [bucketKey]: arr });
  openFullKistPassbookModal(customerName, meta, bucketKey);
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initEnhancedKistLedger);
} else {
  initEnhancedKistLedger();
}
