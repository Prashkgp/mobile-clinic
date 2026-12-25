// =========================================================
// MOBILE CLINIC — GLOBAL INDIAN DATE PICKER (dd/mm/yyyy)
// Replaces unreliable native <input type="date"> popups on
// mobile WebViews/iframes with a fast, tactile Indian calendar
// sheet while keeping the original input element ID, ISO value
// (YYYY-MM-DD), min/max, required & change/input events intact.
// =========================================================
(function () {
  if (window.__mcIndianDateInit) return;
  window.__mcIndianDateInit = true;

  const MONTHS_FULL = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const MONTHS_SHORT = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];
  const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DAYS_MON_FIRST = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function toIso(y, mZero, d) {
    return `${y}-${pad2(mZero + 1)}-${pad2(d)}`;
  }

  function getTodayIso() {
    const d = new Date();
    return toIso(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function shiftIso(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return toIso(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function parseIso(iso) {
    const m = String(iso || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    if (mo < 0 || mo > 11 || d < 1 || d > 31) return null;
    return { y, mo, d };
  }

  function isoToDmy(iso) {
    const p = parseIso(iso);
    if (!p) return "";
    return `${pad2(p.d)}/${pad2(p.mo + 1)}/${p.y}`;
  }

  function isoToPretty(iso) {
    const p = parseIso(iso);
    if (!p) return "Pick a date";
    const dt = new Date(p.y, p.mo, p.d);
    return `${pad2(p.d)} ${MONTHS_SHORT[p.mo]} ${p.y} · ${DAYS_SHORT[dt.getDay()]}`;
  }

  function formatIndianDateNow(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  function normalizeToDmy(raw) {
    if (!raw) return "";
    const s = String(raw).trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) return `${dmy[1].padStart(2, "0")}/${dmy[2].padStart(2, "0")}/${dmy[3]}`;
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return formatIndianDateNow(d);
    return s;
  }

  function isDark() {
    return (
      document.body.classList.contains("dark-mode") ||
      document.documentElement.classList.contains("dark")
    );
  }

  window.mcFormatIndianDate = formatIndianDateNow;
  window.mcNormalizeDateToDmy = normalizeToDmy;
  window.mcIsoToDmy = isoToDmy;

  function ensureStyles() {
    if (document.getElementById("mc-indian-date-css")) return;
    const style = document.createElement("style");
    style.id = "mc-indian-date-css";
    style.textContent = `
      .mc-indian-date-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-height: 38px;
        box-sizing: border-box;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.1s ease;
      }
      .mc-indian-date-wrap:hover {
        border-color: #0f766e !important;
      }
      .mc-indian-date-wrap:active {
        transform: scale(0.985);
      }
      .mc-indian-date-text {
        font-size: inherit;
        font-weight: inherit;
        color: inherit;
        line-height: 1.2;
        white-space: nowrap;
        pointer-events: none;
        letter-spacing: 0.01em;
      }
      .mc-indian-date-text.is-empty {
        opacity: 0.55;
      }
      .mc-indian-date-icon {
        flex-shrink: 0;
        color: #0f766e;
        pointer-events: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        opacity: 0.9;
      }
      body.dark-mode .mc-indian-date-icon {
        color: #2dd4bf;
      }
      .mc-indian-date-wrap > input[type="date"].mc-indian-date-native {
        display: none !important;
      }

      /* Custom Calendar Modal Sheet */
      #mc-cal-modal {
        position: fixed;
        inset: 0;
        z-index: 10990;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 14px;
        background: rgba(15, 23, 42, 0.58);
        backdrop-filter: blur(5px);
        animation: mcCalFade 0.14s ease-out;
      }
      @keyframes mcCalFade {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes mcCalPop {
        from { opacity: 0; transform: translateY(10px) scale(0.97); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .mc-cal-card {
        width: 100%;
        max-width: 344px;
        background: #ffffff;
        color: #0f172a;
        border: 1px solid #e2e8f0;
        border-radius: 22px;
        padding: 16px;
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.32);
        animation: mcCalPop 0.16s ease-out;
        font-variant-numeric: tabular-nums;
      }
      body.dark-mode .mc-cal-card {
        background: #111827;
        color: #f8fafc;
        border-color: #1f2937;
        box-shadow: 0 28px 64px rgba(0, 0, 0, 0.6);
      }
      .mc-cal-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 10px;
        margin-bottom: 12px;
      }
      .mc-cal-eyebrow {
        font-size: 10.5px;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: #0f766e;
      }
      body.dark-mode .mc-cal-eyebrow {
        color: #2dd4bf;
      }
      .mc-cal-selected-title {
        font-size: 17px;
        font-weight: 800;
        letter-spacing: -0.015em;
        margin-top: 2px;
      }
      .mc-cal-close {
        width: 32px;
        height: 32px;
        border-radius: 10px;
        border: 1px solid #e2e8f0;
        background: #f8fafc;
        color: #0f172a;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
      }
      body.dark-mode .mc-cal-close {
        background: #1e293b;
        border-color: #334155;
        color: #f8fafc;
      }
      .mc-cal-quick {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
        margin-bottom: 12px;
      }
      .mc-cal-qbtn {
        border: 1px solid #e2e8f0;
        background: #f8fafc;
        color: #334155;
        border-radius: 10px;
        padding: 7px 6px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      body.dark-mode .mc-cal-qbtn {
        background: #1e293b;
        border-color: #334155;
        color: #cbd5e1;
      }
      .mc-cal-qbtn.is-active {
        background: #0f766e;
        border-color: #0f766e;
        color: #ffffff;
      }
      .mc-cal-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 10px;
        padding: 4px;
        border-radius: 13px;
        background: #f1f5f9;
      }
      body.dark-mode .mc-cal-nav {
        background: #1e293b;
      }
      .mc-cal-nav-btn {
        width: 34px;
        height: 34px;
        border-radius: 10px;
        border: none;
        background: #ffffff;
        color: #0f172a;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
        flex-shrink: 0;
      }
      body.dark-mode .mc-cal-nav-btn {
        background: #0f172a;
        color: #f8fafc;
      }
      .mc-cal-selects {
        display: flex;
        align-items: center;
        gap: 5px;
        flex: 1;
        justify-content: center;
      }
      .mc-cal-sel {
        border: 1px solid transparent;
        background: transparent;
        color: inherit;
        font-size: 13.5px;
        font-weight: 800;
        padding: 4px 4px;
        border-radius: 8px;
        cursor: pointer;
      }
      body.dark-mode .mc-cal-sel option {
        background: #111827;
        color: #f8fafc;
      }
      .mc-cal-dow {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 2px;
        margin-bottom: 4px;
        text-align: center;
        font-size: 10.5px;
        font-weight: 800;
        color: #64748b;
      }
      .mc-cal-dow span:last-child {
        color: #e11d48;
      }
      body.dark-mode .mc-cal-dow span:last-child {
        color: #fb7185;
      }
      .mc-cal-grid {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 4px;
      }
      .mc-cal-day {
        height: 38px;
        border-radius: 11px;
        border: 1px solid transparent;
        background: transparent;
        color: inherit;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background 0.12s ease, transform 0.1s ease;
      }
      .mc-cal-day:hover:not(:disabled) {
        background: rgba(15, 118, 110, 0.1);
      }
      .mc-cal-day:active:not(:disabled) {
        transform: scale(0.92);
      }
      .mc-cal-day.is-out {
        opacity: 0.32;
        font-weight: 600;
      }
      .mc-cal-day.is-sun:not(.is-selected) {
        color: #e11d48;
      }
      body.dark-mode .mc-cal-day.is-sun:not(.is-selected) {
        color: #fb7185;
      }
      .mc-cal-day.is-today:not(.is-selected) {
        border-color: #0f766e;
        background: rgba(15, 118, 110, 0.08);
        color: #0f766e;
        font-weight: 800;
      }
      body.dark-mode .mc-cal-day.is-today:not(.is-selected) {
        border-color: #2dd4bf;
        background: rgba(45, 212, 191, 0.14);
        color: #5eead4;
      }
      .mc-cal-day.is-selected {
        background: #0f766e;
        color: #ffffff;
        font-weight: 800;
        box-shadow: 0 4px 12px rgba(15, 118, 110, 0.35);
      }
      .mc-cal-day:disabled {
        opacity: 0.22;
        cursor: not-allowed;
        text-decoration: line-through;
      }
      .mc-cal-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 13px;
        padding-top: 11px;
        border-top: 1px solid #e2e8f0;
      }
      body.dark-mode .mc-cal-foot {
        border-top-color: #1f2937;
      }
      .mc-cal-fbtn {
        padding: 8px 14px;
        border-radius: 10px;
        font-size: 12.5px;
        font-weight: 800;
        cursor: pointer;
        border: 1px solid #e2e8f0;
        background: #f8fafc;
        color: inherit;
      }
      body.dark-mode .mc-cal-fbtn {
        background: #1e293b;
        border-color: #334155;
      }
      .mc-cal-fbtn.is-primary {
        background: #0f766e;
        border-color: #0f766e;
        color: #fff;
        margin-left: auto;
      }
    `;
    document.head.appendChild(style);
  }

  function openCalendarPicker(opts = {}) {
    ensureStyles();
    document.getElementById("mc-cal-modal")?.remove();

    const todayIso = getTodayIso();
    const yestIso = shiftIso(1);
    const twoAgoIso = shiftIso(2);

    const minIso = opts.min && parseIso(opts.min) ? opts.min : "";
    const maxIso = opts.max && parseIso(opts.max) ? opts.max : "";
    const allowClear = !opts.required;
    const titleText = opts.title || "Select date";

    let selectedIso = parseIso(opts.value) ? opts.value.slice(0, 10) : "";
    const initParts = parseIso(selectedIso) || parseIso(todayIso);
    let viewYear = initParts.y;
    let viewMonth = initParts.mo;

    const modal = document.createElement("div");
    modal.id = "mc-cal-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", titleText);

    const curYear = new Date().getFullYear();
    const startYear = Math.min(curYear - 8, viewYear - 2);
    const endYear = Math.max(curYear + 3, viewYear + 2);
    const yearOpts = [];
    for (let y = startYear; y <= endYear; y++) yearOpts.push(y);

    modal.innerHTML = `
      <div class="mc-cal-card">
        <div class="mc-cal-head">
          <div>
            <div class="mc-cal-eyebrow">${titleText}</div>
            <div class="mc-cal-selected-title" id="mc-cal-sel-title">${isoToPretty(selectedIso || todayIso)}</div>
          </div>
          <button type="button" class="mc-cal-close" id="mc-cal-close" aria-label="Close calendar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div class="mc-cal-quick">
          <button type="button" class="mc-cal-qbtn" data-qiso="${todayIso}">Today</button>
          <button type="button" class="mc-cal-qbtn" data-qiso="${yestIso}">Yesterday</button>
          <button type="button" class="mc-cal-qbtn" data-qiso="${twoAgoIso}">2 days ago</button>
        </div>

        <div class="mc-cal-nav">
          <button type="button" class="mc-cal-nav-btn" id="mc-cal-prev" aria-label="Previous month">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <div class="mc-cal-selects">
            <select class="mc-cal-sel" id="mc-cal-month" aria-label="Month">
              ${MONTHS_FULL.map((m, idx) => `<option value="${idx}">${m}</option>`).join("")}
            </select>
            <select class="mc-cal-sel" id="mc-cal-year" aria-label="Year">
              ${yearOpts.map((y) => `<option value="${y}">${y}</option>`).join("")}
            </select>
          </div>
          <button type="button" class="mc-cal-nav-btn" id="mc-cal-next" aria-label="Next month">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>

        <div class="mc-cal-dow">
          ${DAYS_MON_FIRST.map((d) => `<span>${d}</span>`).join("")}
        </div>
        <div class="mc-cal-grid" id="mc-cal-grid"></div>

        <div class="mc-cal-foot">
          ${allowClear ? `<button type="button" class="mc-cal-fbtn" id="mc-cal-clear" style="color:#dc2626;">Clear</button>` : `<span style="font-size:11.5px; opacity:0.6; font-weight:700;">dd/mm/yyyy</span>`}
          <button type="button" class="mc-cal-fbtn is-primary" id="mc-cal-done">Done</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const gridEl = modal.querySelector("#mc-cal-grid");
    const monthSel = modal.querySelector("#mc-cal-month");
    const yearSel = modal.querySelector("#mc-cal-year");
    const titleEl = modal.querySelector("#mc-cal-sel-title");

    const close = () => {
      document.removeEventListener("keydown", onKey);
      modal.remove();
    };
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);

    const commit = (iso) => {
      close();
      if (typeof opts.onSelect === "function") {
        opts.onSelect(iso);
      }
    };

    const isDisabled = (iso) => {
      if (minIso && iso < minIso) return true;
      if (maxIso && iso > maxIso) return true;
      return false;
    };

    const renderGrid = () => {
      monthSel.value = String(viewMonth);
      yearSel.value = String(viewYear);
      titleEl.textContent = selectedIso ? isoToPretty(selectedIso) : "Pick a date";

      modal.querySelectorAll(".mc-cal-qbtn").forEach((b) => {
        const iso = b.dataset.qiso;
        b.classList.toggle("is-active", iso === selectedIso);
        b.disabled = isDisabled(iso);
      });

      const firstOfMonth = new Date(viewYear, viewMonth, 1);
      // Monday-first index (0=Mon .. 6=Sun)
      const lead = (firstOfMonth.getDay() + 6) % 7;
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      const daysInPrev = new Date(viewYear, viewMonth, 0).getDate();

      const cells = [];
      for (let i = 0; i < 42; i++) {
        let y = viewYear;
        let m = viewMonth;
        let dayNum;
        let isOut = false;

        if (i < lead) {
          isOut = true;
          m = viewMonth - 1;
          if (m < 0) { m = 11; y -= 1; }
          dayNum = daysInPrev - lead + 1 + i;
        } else if (i >= lead + daysInMonth) {
          isOut = true;
          m = viewMonth + 1;
          if (m > 11) { m = 0; y += 1; }
          dayNum = i - (lead + daysInMonth) + 1;
        } else {
          dayNum = i - lead + 1;
        }

        const iso = toIso(y, m, dayNum);
        const isSun = i % 7 === 6;
        const isToday = iso === todayIso;
        const isSelected = iso === selectedIso;
        const dis = isDisabled(iso);

        cells.push(
          `<button type="button" class="mc-cal-day${isOut ? " is-out" : ""}${isSun ? " is-sun" : ""}${isToday ? " is-today" : ""}${isSelected ? " is-selected" : ""}" data-iso="${iso}" ${dis ? "disabled" : ""}>${dayNum}</button>`
        );
      }

      gridEl.innerHTML = cells.join("");
      gridEl.querySelectorAll(".mc-cal-day").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedIso = btn.dataset.iso;
          commit(selectedIso);
        });
      });
    };

    modal.querySelector("#mc-cal-prev").addEventListener("click", () => {
      viewMonth -= 1;
      if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
      renderGrid();
    });
    modal.querySelector("#mc-cal-next").addEventListener("click", () => {
      viewMonth += 1;
      if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
      renderGrid();
    });
    monthSel.addEventListener("change", () => {
      viewMonth = Number(monthSel.value);
      renderGrid();
    });
    yearSel.addEventListener("change", () => {
      viewYear = Number(yearSel.value);
      renderGrid();
    });
    modal.querySelectorAll(".mc-cal-qbtn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!btn.disabled) commit(btn.dataset.qiso);
      });
    });
    modal.querySelector("#mc-cal-clear")?.addEventListener("click", () => commit(""));
    modal.querySelector("#mc-cal-done").addEventListener("click", () => close());
    modal.querySelector("#mc-cal-close").addEventListener("click", () => close());
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });

    renderGrid();
  }

  window.mcOpenCalendarPicker = openCalendarPicker;

  function syncLabel(input, labelEl) {
    if (!input || !labelEl) return;
    const dmy = isoToDmy(input.value);
    if (dmy) {
      labelEl.textContent = dmy;
      labelEl.classList.remove("is-empty");
    } else {
      labelEl.textContent = "dd/mm/yyyy";
      labelEl.classList.add("is-empty");
    }
  }

  // Intercept programmatic `input.value = "2026-12-21"` so visible label stays fresh
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

  function upgradeDateInput(input) {
    if (!(input instanceof HTMLInputElement)) return;
    if (input.type !== "date") return;
    if (input.dataset.mcIndianWrapped === "1") {
      syncLabel(input, input.parentElement?.querySelector(".mc-indian-date-text"));
      return;
    }
    if (input.dataset.mcNoIndianDate === "1") return;
    if (!input.parentElement) return;

    ensureStyles();
    input.dataset.mcIndianWrapped = "1";

    const wrap = document.createElement("span");
    wrap.className = "mc-indian-date-wrap";
    wrap.setAttribute("data-mc-indian-wrap", "1");
    wrap.setAttribute("role", "button");
    wrap.setAttribute("tabindex", "0");

    // Copy visual box styles from the original input onto the wrapper
    const origStyle = input.getAttribute("style") || "";
    const cs = window.getComputedStyle(input);
    const keepWidth = origStyle.match(/width\s*:\s*([^;]+)/i)?.[1] || "";
    const keepFlex = origStyle.match(/flex\s*:\s*([^;]+)/i)?.[1] || "";
    const keepMargin = origStyle.match(/margin[^:]*:\s*([^;]+)/gi)?.join("; ") || "";
    const keepBorder = origStyle.match(/border\s*:\s*([^;]+)/i)?.[1] || cs.border || "1px solid #cbd5e1";
    const keepBg = origStyle.match(/background(?:-color)?\s*:\s*([^;]+)/i)?.[1] || cs.backgroundColor || "transparent";
    const keepColor = origStyle.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i)?.[1] || cs.color || "inherit";
    const keepRadius = origStyle.match(/border-radius\s*:\s*([^;]+)/i)?.[1] || cs.borderRadius || "10px";
    const keepPad = origStyle.match(/padding\s*:\s*([^;]+)/i)?.[1] || "8px 11px";
    const keepFontSize = origStyle.match(/font-size\s*:\s*([^;]+)/i)?.[1] || cs.fontSize || "13px";
    const keepFontWeight = origStyle.match(/font-weight\s*:\s*([^;]+)/i)?.[1] || cs.fontWeight || "700";

    const isPillLike = /999px/i.test(keepRadius);
    wrap.style.cssText = [
      keepWidth ? `width:${keepWidth}` : isPillLike ? "width:auto" : "width:100%",
      keepFlex ? `flex:${keepFlex}` : "",
      keepMargin,
      `border:${keepBorder}`,
      `background:${keepBg}`,
      `color:${keepColor}`,
      `border-radius:${keepRadius}`,
      `padding:${keepPad}`,
      `font-size:${keepFontSize}`,
      `font-weight:${keepFontWeight}`,
      isPillLike ? "min-height:32px" : "min-height:38px"
    ]
      .filter(Boolean)
      .join("; ");

    if (cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.backgroundColor === "transparent") {
      wrap.style.background = isDark() ? "#0f172a" : "#ffffff";
    }

    const label = document.createElement("span");
    label.className = "mc-indian-date-text";

    const icon = document.createElement("span");
    icon.className = "mc-indian-date-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;

    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(label);
    wrap.appendChild(icon);
    wrap.appendChild(input);

    input.classList.add("mc-indian-date-native");
    input.setAttribute("lang", "en-GB");

    syncLabel(input, label);

    const onUpdate = () => syncLabel(input, label);
    input.addEventListener("input", onUpdate);
    input.addEventListener("change", onUpdate);

    const openForInput = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (input.disabled) return;
      // Pick up associated <label for="..."> text if available for nice context
      let lblText = "Select date";
      if (input.id) {
        const assoc = document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
        if (assoc && assoc.textContent.trim()) lblText = assoc.textContent.trim().slice(0, 32);
      }
      openCalendarPicker({
        value: input.value,
        min: input.getAttribute("min") || "",
        max: input.getAttribute("max") || "",
        required: input.required,
        title: lblText,
        onSelect: (iso) => {
          if (valueDesc && valueDesc.set) {
            valueDesc.set.call(input, iso);
          } else {
            input.value = iso;
          }
          syncLabel(input, label);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
    };

    wrap.addEventListener("click", openForInput);
    wrap.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") openForInput(e);
    });

    if (valueDesc && valueDesc.set && valueDesc.get) {
      try {
        Object.defineProperty(input, "value", {
          configurable: true,
          enumerable: true,
          get() {
            return valueDesc.get.call(this);
          },
          set(val) {
            valueDesc.set.call(this, val);
            syncLabel(this, label);
          }
        });
      } catch {}
    }
  }

  function scanRoot(root) {
    if (!root) return;
    if (root instanceof HTMLInputElement && root.type === "date") {
      upgradeDateInput(root);
      return;
    }
    if (typeof root.querySelectorAll === "function") {
      root.querySelectorAll('input[type="date"]').forEach(upgradeDateInput);
    }
  }

  function boot() {
    scanRoot(document);
    let busy = false;
    const mo = new MutationObserver((mutations) => {
      if (busy) return;
      let needsScan = false;
      for (const m of mutations) {
        if (m.type === "childList" && m.addedNodes.length) {
          for (const node of m.addedNodes) {
            if (node instanceof Element && !node.hasAttribute("data-mc-indian-wrap") && node.id !== "mc-cal-modal") {
              if (node.tagName === "INPUT" || node.querySelector?.('input[type="date"]')) {
                needsScan = true;
                break;
              }
            }
          }
        }
        if (needsScan) break;
      }
      if (!needsScan) return;
      busy = true;
      try {
        scanRoot(document);
      } finally {
        busy = false;
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
