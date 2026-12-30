// =========================================================
// MOBILE CLINIC — DAILY & PAST-DAY EARNINGS VIEWER
// View earnings for Today, Yesterday, or ANY past date across:
// All · New Phones · 2nd Hand · Repairing · Folders · Parts
// =========================================================
(function () {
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

  function canViewCost() {
    if (typeof window.mcIsShopAdmin === "function" && window.mcIsShopAdmin()) return true;
    if (typeof window.mcGetEffectivePermissions === "function") {
      return window.mcGetEffectivePermissions().viewCostPrice !== false;
    }
    return true;
  }

  function fmtInr(n) {
    return "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
  }

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function yesterdayIso() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function isoToDisplay(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return "";
  }

  function dateToIso(raw) {
    const s = String(raw || "").trim();
    const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
    return "";
  }

  function getBills() {
    try {
      const fb = window.mcFirebase?.getState?.();
      if (fb && Array.isArray(fb.transactions) && fb.transactions.length > 0) {
        return fb.transactions;
      }
    } catch {}
    try {
      const cached = JSON.parse(localStorage.getItem("mc_bills_transactions_cache_v1") || "[]");
      if (Array.isArray(cached)) return cached;
    } catch {}
    return [];
  }

  function getSecondHand() {
    try {
      if (typeof window.mcGetSecondHandPhonesForShare === "function") {
        const merged = window.mcGetSecondHandPhonesForShare();
        if (Array.isArray(merged)) return merged;
      }
    } catch {}
    try {
      const fb = window.mcFirebase?.getState?.();
      if (fb && Array.isArray(fb.secondHandPhones) && fb.secondHandPhones.length > 0) {
        return fb.secondHandPhones;
      }
    } catch {}
    try {
      const cached = JSON.parse(localStorage.getItem("mc_secondhand_phones_v1") || "[]");
      if (Array.isArray(cached)) return cached;
    } catch {}
    return [];
  }

  function getRepairing() {
    try {
      const fb = window.mcFirebase?.getState?.();
      if (fb && Array.isArray(fb.shopLists?.repairing_jobs?.listData)) {
        return fb.shopLists.repairing_jobs.listData;
      }
    } catch {}
    try {
      const cached = JSON.parse(localStorage.getItem("mc_repairing_jobs_v1") || "[]");
      if (Array.isArray(cached)) return cached;
    } catch {}
    return [];
  }

  function classifyBillLineItem(li, txNotes, invMap) {
    const nm = String(li?.name || "").trim();
    const low = nm.toLowerCase();
    const notesLow = String(txNotes || "").toLowerCase();
    if (/\(2nd\s*hand\)/i.test(nm) || notesLow.includes("2nd hand phone")) {
      return "secondhand_bill";
    }
    const invItem = invMap.get(low);
    if (invItem) {
      const cat = String(invItem.category || "").toLowerCase();
      if (/folder|display/.test(cat)) return "folders";
      if (/mobile|phone/.test(cat)) return "mobile";
      return "parts";
    }
    if (/\b(folder|display|lcd|incell|oled|amoled|super\s*amoled|tft|combo|screen|gx|dd|diamond|crown)\b/i.test(nm)) {
      return "folders";
    }
    if (
      /\bimei\b/.test(notesLow) ||
      (/\b(redmi|xiaomi|vivo|oppo|realme|samsung|oneplus|iphone|poco|iqoo|motorola|moto|infinix|tecno|nokia|pixel|nothing|narzo|nord)\b/i.test(nm) &&
        !/\b(cover|glass|charger|cable|battery|earphone|headphone|neckband|buds|panel|jack|ic|speaker|mic|touch|back)\b/i.test(nm))
    ) {
      return "mobile";
    }
    return "parts";
  }

  function computeDayData(targetIso) {
    const inv = Array.isArray(window.inventory) ? window.inventory : [];
    const invMap = new Map();
    inv.forEach((p) => {
      if (p?.name) invMap.set(String(p.name).trim().toLowerCase(), p);
    });

    const res = {
      mobile: { label: "New Phones", total: 0, profit: 0, count: 0, rows: [] },
      secondhand: { label: "2nd Hand", total: 0, profit: 0, count: 0, rows: [] },
      repairing: { label: "Repairing", total: 0, profit: 0, count: 0, rows: [] },
      folders: { label: "Folders", total: 0, profit: 0, count: 0, rows: [] },
      parts: { label: "Parts", total: 0, profit: 0, count: 0, rows: [] }
    };

    // 1) Sale Bills → New Phones, Folders, Parts
    getBills().forEach((tx) => {
      if (!tx || tx.type !== "sale") return;
      if (dateToIso(tx.txDate) !== targetIso) return;
      const items = Array.isArray(tx.items) ? tx.items : [];
      items.forEach((li) => {
        const bucket = classifyBillLineItem(li, tx.notes, invMap);
        if (bucket === "secondhand_bill") return; // counted cleanly from secondHandPhones below
        const qty = Math.max(1, Number(li?.qty) || 1);
        const rate = Number(li?.rate) || 0;
        const amt = qty * rate;
        const invMatch = invMap.get(String(li?.name || "").trim().toLowerCase());
        const buy = invMatch ? Number(invMatch.buy_price) || 0 : 0;
        const estProfit = buy > 0 ? amt - buy * qty : 0;
        const target = res[bucket];
        if (!target) return;
        target.total += amt;
        target.profit += estProfit;
        target.count += qty;
        target.rows.push({
          title: `${li?.name || "Item"}${qty > 1 ? ` × ${qty}` : ""}`,
          sub: `${tx.partyName || "Customer"}${tx.billNumber ? ` · ${tx.billNumber}` : ""}${tx.paymentMethod ? ` · ${tx.paymentMethod}` : ""}`,
          amount: amt,
          profit: buy > 0 ? estProfit : null
        });
      });
    });

    // 2) 2nd Hand Phones sold on date
    getSecondHand().forEach((it) => {
      if (!it || it.status !== "SOLD") return;
      if (dateToIso(it.soldDate) !== targetIso) return;
      const sell = Number(it.sellPrice) || 0;
      const buy = Number(it.price) || 0;
      const profit = sell - buy;
      res.secondhand.total += sell;
      res.secondhand.profit += profit;
      res.secondhand.count += 1;
      res.secondhand.rows.push({
        title: it.mobileName || "2nd Hand Phone",
        sub: `Buyer: ${it.buyerName || "—"}`,
        amount: sell,
        profit
      });
    });

    // 3) Repairing Phones repaired on date
    getRepairing().forEach((j) => {
      if (!j || j.status !== "repaired") return;
      if (dateToIso(j.statusDate) !== targetIso) return;
      const charge = Number(j.repairCharge) || 0;
      res.repairing.total += charge;
      res.repairing.profit += charge;
      res.repairing.count += 1;
      res.repairing.rows.push({
        title: `${j.serialNo ? `${j.serialNo} · ` : ""}${j.mobileName || "Phone"}`,
        sub: `${j.customerName || "Customer"}${j.returned ? ` · Returned ${j.returnedDate}` : " · Not returned yet"}`,
        amount: charge,
        profit: null
      });
    });

    const grandTotal =
      res.mobile.total + res.secondhand.total + res.repairing.total + res.folders.total + res.parts.total;
    const grandProfit =
      res.mobile.profit + res.secondhand.profit + res.repairing.profit + res.folders.profit + res.parts.profit;
    const grandCount =
      res.mobile.count + res.secondhand.count + res.repairing.count + res.folders.count + res.parts.count;

    return { ...res, grandTotal, grandProfit, grandCount };
  }

  window.mcGetDailyEarningsSummary = function (targetIso) {
    return computeDayData(targetIso || todayIso());
  };

  window.mcOpenDailyEarningsModal = function (defaultTab = "all", initialIso = "") {
    document.getElementById("mc-daily-earnings-modal")?.remove();
    let selectedIso = initialIso || todayIso();
    let activeTab = ["all", "mobile", "secondhand", "repairing", "folders", "parts"].includes(defaultTab)
      ? defaultTab
      : "all";

    const dark = isDark();
    const borderCol = dark ? "#1f2937" : "#e2e8f0";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const mutedCol = dark ? "#94a3b8" : "#64748b";
    const showCost = canViewCost();

    const modal = document.createElement("div");
    modal.id = "mc-daily-earnings-modal";
    modal.style.cssText =
      "position:fixed; inset:0; z-index:10140; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:12px;";
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });

    const render = () => {
      const data = computeDayData(selectedIso);
      const tIso = todayIso();
      const yIso = yesterdayIso();
      const dayLabel =
        selectedIso === tIso
          ? `Today (${isoToDisplay(selectedIso)})`
          : selectedIso === yIso
          ? `Yesterday (${isoToDisplay(selectedIso)})`
          : isoToDisplay(selectedIso);

      const pillStyle = (on) =>
        `border:1px solid ${on ? "#0f766e" : borderCol}; background:${on ? "#0f766e" : subBg}; color:${on ? "#fff" : "inherit"}; padding:6px 11px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer; white-space:nowrap;`;

      const tabs = [
        { key: "all", label: "All", val: data.grandTotal },
        { key: "mobile", label: "New Phones", val: data.mobile.total },
        { key: "secondhand", label: "2nd Hand", val: data.secondhand.total },
        { key: "repairing", label: "Repairing", val: data.repairing.total },
        { key: "folders", label: "Folders", val: data.folders.total },
        { key: "parts", label: "Parts", val: data.parts.total }
      ];

      const cur = activeTab === "all" ? null : data[activeTab];
      const rows =
        activeTab === "all"
          ? [
              ...data.mobile.rows.map((r) => ({ ...r, tag: "New Phone" })),
              ...data.secondhand.rows.map((r) => ({ ...r, tag: "2nd Hand" })),
              ...data.repairing.rows.map((r) => ({ ...r, tag: "Repairing" })),
              ...data.folders.rows.map((r) => ({ ...r, tag: "Folder" })),
              ...data.parts.rows.map((r) => ({ ...r, tag: "Part" }))
            ]
          : cur.rows;

      const shownTotal = activeTab === "all" ? data.grandTotal : cur.total;
      const shownCount = activeTab === "all" ? data.grandCount : cur.count;
      const shownProfit = activeTab === "all" ? data.grandProfit : cur.profit;

      modal.innerHTML = `
        <div style="max-width:520px; width:100%; max-height:88vh; display:flex; flex-direction:column; background:${dark ? "#111827" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border:1px solid ${borderCol}; border-radius:20px; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.4);">
          <div style="padding:15px 16px 12px; border-bottom:1px solid ${borderCol}; flex-shrink:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
              <div>
                <h3 style="margin:0; font-size:17px; font-weight:800;">Daily Earnings</h3>
                <div style="font-size:12px; color:${mutedCol}; margin-top:1px;">${esc(dayLabel)}</div>
              </div>
              <button type="button" id="mc-de-close" style="border:1px solid ${borderCol}; width:34px; height:34px; border-radius:10px; background:${subBg}; color:inherit; font-weight:800; cursor:pointer;">✕</button>
            </div>

            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
              <button type="button" class="mc-de-day-btn" data-iso="${tIso}" style="${pillStyle(selectedIso === tIso)}">Today</button>
              <button type="button" class="mc-de-day-btn" data-iso="${yIso}" style="${pillStyle(selectedIso === yIso)}">Yesterday</button>
              <input type="date" id="mc-de-date-inp" value="${esc(selectedIso)}"
                style="padding:5px 10px; border-radius:999px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-size:12px; font-weight:700;" />
            </div>

            <div style="display:flex; gap:6px; overflow-x:auto; padding-bottom:2px;">
              ${tabs.map((t) => `<button type="button" class="mc-de-tab-btn" data-tab="${t.key}" style="${pillStyle(activeTab === t.key)}">${esc(t.label)} (${fmtInr(t.val)})</button>`).join("")}
            </div>
          </div>

          <div style="padding:12px 16px 18px; overflow-y:auto; flex:1;">
            <div style="display:grid; grid-template-columns:${showCost && activeTab !== "repairing" ? "1fr 1fr" : "1fr"}; gap:8px; margin-bottom:12px; font-variant-numeric:tabular-nums;">
              <div style="padding:11px 12px; border-radius:13px; background:${dark ? "rgba(5,150,105,0.16)" : "#f0fdf4"}; border:1px solid ${dark ? "rgba(16,185,129,0.35)" : "#bbf7d0"}; text-align:center;">
                <div style="font-size:10px; font-weight:800; color:${dark ? "#6ee7b7" : "#065f46"}; text-transform:uppercase;">${activeTab === "repairing" ? "Repaired Value" : "Total Sale"} (${shownCount})</div>
                <div style="font-size:19px; font-weight:800; color:#059669; margin-top:2px;">${fmtInr(shownTotal)}</div>
              </div>
              ${
                showCost && activeTab !== "repairing"
                  ? `<div style="padding:11px 12px; border-radius:13px; background:${dark ? "rgba(217,119,6,0.16)" : "#fffbeb"}; border:1px solid ${dark ? "rgba(245,158,11,0.35)" : "#fde68a"}; text-align:center;">
                      <div style="font-size:10px; font-weight:800; color:${dark ? "#fcd34d" : "#92400e"}; text-transform:uppercase;">Est. Profit</div>
                      <div style="font-size:19px; font-weight:800; color:${shownProfit >= 0 ? "#d97706" : "#dc2626"}; margin-top:2px;">${shownProfit >= 0 ? "+" : ""}${fmtInr(shownProfit)}</div>
                    </div>`
                  : ""
              }
            </div>

            ${
              activeTab === "all"
                ? `<div style="display:grid; grid-template-columns:repeat(2,1fr); gap:6px; margin-bottom:12px; font-variant-numeric:tabular-nums;">
                    ${["mobile", "secondhand", "repairing", "folders", "parts"].map((k) => {
                      const s = data[k];
                      return `<button type="button" class="mc-de-tab-btn" data-tab="${k}" style="padding:8px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; text-align:left; cursor:pointer;">
                        <div style="font-size:10.5px; font-weight:700; color:${mutedCol};">${esc(s.label)} (${s.count})</div>
                        <div style="font-size:14px; font-weight:800; color:#059669; margin-top:1px;">${fmtInr(s.total)}</div>
                      </button>`;
                    }).join("")}
                  </div>`
                : ""
            }

            <div style="display:flex; flex-direction:column; gap:7px;">
              ${
                rows.length
                  ? rows
                      .map(
                        (r) => `
                  <div style="padding:9px 11px; border-radius:11px; border:1px solid ${borderCol}; background:${subBg}; display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                    <div style="min-width:0;">
                      <div style="font-size:13px; font-weight:800; word-break:break-word;">${esc(r.title)}</div>
                      <div style="font-size:11px; color:${mutedCol}; margin-top:1px;">${r.tag ? `<strong style="color:#0f766e;">${esc(r.tag)}</strong> · ` : ""}${esc(r.sub)}</div>
                    </div>
                    <div style="text-align:right; flex-shrink:0; font-variant-numeric:tabular-nums;">
                      <div style="font-size:13px; font-weight:800; color:#059669;">${fmtInr(r.amount)}</div>
                      ${showCost && r.profit !== null && r.profit !== undefined ? `<div style="font-size:10.5px; font-weight:700; color:${r.profit >= 0 ? "#d97706" : "#dc2626"};">${r.profit >= 0 ? "+" : ""}${fmtInr(r.profit)}</div>` : ""}
                    </div>
                  </div>`
                      )
                      .join("")
                  : `<div style="text-align:center; padding:26px 12px; color:${mutedCol}; font-size:13px; font-weight:700;">No entries recorded for ${esc(dayLabel)}.</div>`
              }
            </div>
          </div>
        </div>`;

      modal.querySelector("#mc-de-close")?.addEventListener("click", () => modal.remove());
      modal.querySelectorAll(".mc-de-day-btn").forEach((b) => {
        b.addEventListener("click", () => {
          selectedIso = b.dataset.iso || todayIso();
          render();
        });
      });
      modal.querySelector("#mc-de-date-inp")?.addEventListener("change", (e) => {
        if (e.target.value) {
          selectedIso = e.target.value;
          render();
        }
      });
      modal.querySelectorAll(".mc-de-tab-btn").forEach((b) => {
        b.addEventListener("click", () => {
          activeTab = b.dataset.tab || "all";
          render();
        });
      });
    };

    render();
  };
})();
