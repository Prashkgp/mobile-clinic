// =========================================================
// MOBILE CLINIC — GLOBAL INDIAN DATE DISPLAY (dd/mm/yyyy)
// Ensures every <input type="date"> visually renders dd/mm/yyyy
// on ALL phones regardless of device/browser locale (e.g. US mm/dd/yyyy).
// Keeps original element ID, ISO value (YYYY-MM-DD), required & events intact.
// =========================================================
(function () {
  if (window.__mcIndianDateInit) return;
  window.__mcIndianDateInit = true;

  function isoToDmy(iso) {
    const s = String(iso || "").trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return "";
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function formatIndianDateNow(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yy = d.getFullYear();
    return `${dd}/${mm}/${yy}`;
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
        gap: 6px;
        min-height: 38px;
        width: 100%;
        box-sizing: border-box;
        font-variant-numeric: tabular-nums;
        overflow: hidden;
        cursor: pointer;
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
        opacity: 0.7;
        pointer-events: none;
        display: inline-flex;
        align-items: center;
      }
      .mc-indian-date-wrap > input[type="date"].mc-indian-date-native {
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        opacity: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        cursor: pointer !important;
        background: transparent !important;
        z-index: 2 !important;
        -webkit-appearance: none;
        appearance: none;
      }
    `;
    document.head.appendChild(style);
  }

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

  // Intercept programmatic `input.value = "2026-12-21"` so overlay stays fresh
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
    const keepPad = origStyle.match(/padding\s*:\s*([^;]+)/i)?.[1] || "8px 10px";
    const keepFontSize = origStyle.match(/font-size\s*:\s*([^;]+)/i)?.[1] || cs.fontSize || "13px";
    const keepFontWeight = origStyle.match(/font-weight\s*:\s*([^;]+)/i)?.[1] || cs.fontWeight || "700";

    wrap.style.cssText = [
      keepWidth ? `width:${keepWidth}` : "width:100%",
      keepFlex ? `flex:${keepFlex}` : "",
      keepMargin,
      `border:${keepBorder}`,
      `background:${keepBg}`,
      `color:${keepColor}`,
      `border-radius:${keepRadius}`,
      `padding:${keepPad}`,
      `font-size:${keepFontSize}`,
      `font-weight:${keepFontWeight}`,
      "min-height:38px"
    ]
      .filter(Boolean)
      .join("; ");

    if (cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.backgroundColor === "transparent") {
      const dark = document.body.classList.contains("dark-mode") || document.documentElement.classList.contains("dark");
      wrap.style.background = dark ? "#0f172a" : "#ffffff";
    }

    const label = document.createElement("span");
    label.className = "mc-indian-date-text";

    const icon = document.createElement("span");
    icon.className = "mc-indian-date-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;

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

    // Tapping anywhere on wrapper opens native calendar picker
    wrap.addEventListener("click", (e) => {
      if (e.target === input && typeof input.showPicker === "function") {
        try {
          input.showPicker();
        } catch {}
      }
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
            if (node instanceof Element && !node.hasAttribute("data-mc-indian-wrap")) {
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
