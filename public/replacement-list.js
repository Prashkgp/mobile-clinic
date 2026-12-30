// =========================================================
// MOBILE CLINIC — REPLACE (FOLDERS/PARTS) & RETURN (MOBILES)
// Synced across all phones via Firestore shopLists/replacement_list
// =========================================================
(function () {
  const MC_REP_STORAGE_KEY = "mc_replacement_list_v1";
  const MC_SUPPLIERS_KEY = "mc_delhi_folder_suppliers_v1";

  const REP_REASONS = [
    "Damaged Display",
    "Touch Issue",
    "Line / Spot",
    "Broken Glass",
    "Dead / Faulty",
    "Wrong Model",
    "Missing Part"
  ];

  const MOBILE_RETURN_REASONS = [
    "Defective",
    "Dead / DOA",
    "Wrong Model",
    "Box Damaged",
    "Battery Issue",
    "Customer Return",
    "Other"
  ];

  let repCloudBound = false;
  let lastCloudSig = "";
  let listMode = "replacement"; // "replacement" | "mobile_return"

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

  function todayIndian() {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  }

  function isMobileBucketItem(item) {
    if (!item) return false;
    if (typeof window.mcGetItemSectionBucket === "function") {
      return window.mcGetItemSectionBucket(item) === "mobile";
    }
    return /mobile|phone/i.test(String(item.category || ""));
  }

  function isMobileScope() {
    return window.mcActiveStockSectionScope === "mobile";
  }

  function isEntryMobileReturn(entry) {
    if (!entry) return false;
    if (entry.entryType === "mobile_return") return true;
    if (entry.entryType === "replacement") return false;
    if (entry.section === "mobile") return true;
    return /mobile|phone/i.test(String(entry.category || ""));
  }

  function getSuppliers() {
    try {
      const raw = JSON.parse(localStorage.getItem(MC_SUPPLIERS_KEY) || "[]");
      if (Array.isArray(raw) && raw.length > 0) {
        return Array.from(new Set(raw.map((s) => String(s || "").trim()).filter(Boolean)));
      }
    } catch {}
    return ["Pink Box", "KLP", "UV"];
  }

  function getMobileSalers() {
    if (typeof window.mcGetSectionSalers === "function") {
      const list = window.mcGetSectionSalers("mobile", "saler") || [];
      return Array.from(
        new Set(list.map((s) => String(s?.name || "").trim()).filter(Boolean))
      );
    }
    return [];
  }

  function getAutoSalerForMobile(item) {
    if (!item || !item.name) return "";
    if (typeof window.getItemSalerInfo === "function") {
      const info = window.getItemSalerInfo(item.name);
      if (info && info.saler) return String(info.saler).trim();
    }
    return "";
  }

  function loadList() {
    try {
      const raw = JSON.parse(localStorage.getItem(MC_REP_STORAGE_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.filter((r) => r && typeof r === "object" && r.itemName);
    } catch {
      return [];
    }
  }

  function normalizeEntry(entry) {
    const qty = Math.max(1, Math.min(999, Math.round(Number(entry.qty) || 1)));
    const mobileFlag =
      entry.entryType === "mobile_return" ||
      (!entry.entryType && (entry.section === "mobile" || /mobile|phone/i.test(String(entry.category || ""))));
    return {
      id: String(entry.id || `${mobileFlag ? "ret" : "rep"}_${Date.now()}_${Math.floor(Math.random() * 1000)}`).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64),
      entryType: mobileFlag ? "mobile_return" : "replacement",
      itemId: entry.itemId != null && entry.itemId !== "" ? String(entry.itemId).slice(0, 40) : "",
      itemName: String(entry.itemName || "").trim().slice(0, 160),
      category: String(entry.category || (mobileFlag ? "Mobile Phones" : "Folder")).trim().slice(0, 60),
      box: String(entry.box || "").trim().slice(0, 40),
      compat: String(entry.compat || "").trim().slice(0, 240),
      qty,
      supplier: String(entry.supplier || "").trim().slice(0, 80),
      reason: String(entry.reason || (mobileFlag ? "Defective" : "Damaged Display")).trim().slice(0, 80),
      note: String(entry.note || "").trim().slice(0, 200),
      section: String(entry.section || (mobileFlag ? "mobile" : "")).trim().slice(0, 20),
      status: entry.status === "replaced" ? "replaced" : "pending",
      deductedFromStock: Boolean(entry.deductedFromStock),
      addedDate: String(entry.addedDate || todayIndian()).trim().slice(0, 20),
      addedBy: String(entry.addedBy || "").trim().slice(0, 80),
      replacedDate: String(entry.replacedDate || "").trim().slice(0, 20),
      updatedAtMs: Number(entry.updatedAtMs || Date.now())
    };
  }

  function saveList(list, skipCloud = false) {
    const clean = (Array.isArray(list) ? list : [])
      .map(normalizeEntry)
      .filter((r) => r.itemName)
      .slice(0, 300);
    try {
      localStorage.setItem(MC_REP_STORAGE_KEY, JSON.stringify(clean));
    } catch {}
    lastCloudSig = JSON.stringify(clean);
    if (
      !skipCloud &&
      window.mcFirebase &&
      typeof window.mcFirebase.saveShopList === "function" &&
      window.mcFirebase.getState?.()?.user
    ) {
      void window.mcFirebase.saveShopList("replacement_list", { listData: clean });
    }
    refreshIndicators();
    return clean;
  }

  function getCurrentUserLabel() {
    try {
      const fb = window.mcFirebase?.getState?.();
      if (fb?.workerDoc?.name) return String(fb.workerDoc.name);
      if (fb?.user?.displayName) return String(fb.user.displayName);
      if (fb?.user?.email) return String(fb.user.email).split("@")[0];
    } catch {}
    return "Shop";
  }

  function canDeleteRep() {
    if (typeof window.mcIsShopAdmin === "function" && window.mcIsShopAdmin()) return true;
    if (typeof window.mcGetEffectivePermissions === "function") {
      return window.mcGetEffectivePermissions().canDelete !== false;
    }
    return true;
  }

  function findStockItem(itemId, itemName) {
    const inv = Array.isArray(window.inventory) ? window.inventory : [];
    if (itemId != null && itemId !== "") {
      const byId = inv.find((p) => String(p.id) === String(itemId));
      if (byId) return byId;
    }
    if (itemName) {
      const low = String(itemName).trim().toLowerCase();
      return inv.find((p) => String(p.name || "").trim().toLowerCase() === low) || null;
    }
    return null;
  }

  function getPendingCountForItem(item) {
    if (!item) return 0;
    const idStr = item.id != null ? String(item.id) : "";
    const lowName = String(item.name || "").trim().toLowerCase();
    return loadList().reduce((sum, r) => {
      if (r.status !== "pending") return sum;
      const matchId = idStr && r.itemId && String(r.itemId) === idStr;
      const matchName = !r.itemId && lowName && String(r.itemName || "").trim().toLowerCase() === lowName;
      return matchId || matchName ? sum + (Number(r.qty) || 1) : sum;
    }, 0);
  }

  function getPendingTotals(mode = "replacement") {
    const wantMobile = mode === "mobile_return";
    const pending = loadList().filter((r) => r.status === "pending" && isEntryMobileReturn(r) === wantMobile);
    const totalQty = pending.reduce((s, r) => s + (Number(r.qty) || 1), 0);
    return { rows: pending.length, qty: totalQty };
  }

  function refreshIndicators() {
    const repTotals = getPendingTotals("replacement");
    const retTotals = getPendingTotals("mobile_return");
    const mobileViewActive = isMobileScope();

    // 1) Hub footer Replace List button badge (Delhi replacements only)
    const hubBtn = document.getElementById("mc-hub-replace-btn");
    if (hubBtn) {
      const badgeSlot = hubBtn.querySelector(".mc-hub-tool-badge");
      if (badgeSlot) {
        badgeSlot.innerHTML = repTotals.qty > 0 ? `<span class="mc-rep-pill-count">${repTotals.qty}</span>` : "";
      } else {
        hubBtn.innerHTML = repTotals.qty > 0 ? `Replace List <span class="mc-rep-pill-count">${repTotals.qty}</span>` : `Replace List`;
      }
    }

    // 2) Delhi Purchase List slim reminder banner (replacements only)
    const delhiBanner = document.getElementById("delhi-summary");
    let reminder = document.getElementById("mc-delhi-rep-reminder");
    if (delhiBanner && !delhiBanner.classList.contains("hidden")) {
      if (!reminder) {
        reminder = document.createElement("div");
        reminder.id = "mc-delhi-rep-reminder";
        reminder.className = "mc-delhi-rep-reminder";
        delhiBanner.parentNode?.insertBefore(reminder, delhiBanner.nextSibling);
      }
      if (repTotals.rows > 0) {
        reminder.style.display = "flex";
        reminder.innerHTML = `
          <span><strong>${repTotals.qty} damaged pc${repTotals.qty > 1 ? "s" : ""}</strong> (${repTotals.rows} item${repTotals.rows > 1 ? "s" : ""}) to replace in Delhi</span>
          <button type="button" class="mc-delhi-rep-open-btn">View list →</button>
        `;
        reminder.querySelector(".mc-delhi-rep-open-btn").onclick = () => openReplacementListModal("", "replacement");
      } else {
        reminder.style.display = "none";
      }
    } else if (reminder) {
      reminder.style.display = "none";
    }

    // 3) Header row button: "Return" in Mobile Phones, "Replace" in Folders/Parts
    const invCard = document.querySelector("#view-inventory .mc-inventory-card");
    const headRow = invCard?.querySelector(".mc-inv-head-row") || invCard?.querySelector(".section-header");
    if (headRow) {
      let repBtn = document.getElementById("mc-inv-rep-quick-btn");
      if (!repBtn) {
        repBtn = document.createElement("button");
        repBtn.id = "mc-inv-rep-quick-btn";
        repBtn.type = "button";
        repBtn.className = "mc-inv-rep-quick-btn";
      }
      repBtn.onclick = () =>
        openReplacementListModal("", mobileViewActive ? "mobile_return" : "replacement");

      const addFolderBtn = document.getElementById("mc-folders-quick-add-btn");
      if (addFolderBtn && addFolderBtn.parentElement === headRow) {
        headRow.insertBefore(repBtn, addFolderBtn);
      } else if (repBtn.parentElement !== headRow) {
        headRow.appendChild(repBtn);
      }

      const activeQty = mobileViewActive ? retTotals.qty : repTotals.qty;
      repBtn.classList.toggle("has-pending", activeQty > 0);
      repBtn.style.height = "36px";
      repBtn.style.fontSize = "12px";
      repBtn.style.padding = "0 11px";
      repBtn.title = mobileViewActive ? "Open Mobile Returns List" : "Open Delhi Replacement List";
      repBtn.innerHTML = mobileViewActive
        ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg><span>Return${activeQty > 0 ? ` (${activeQty})` : ""}</span>`
        : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg><span>Replace${activeQty > 0 ? ` (${activeQty})` : ""}</span>`;
    }

    // 4) Patch existing visible rows' Return/Replace icon & badge
    document.querySelectorAll("#inventory-list tr.mc-inv-row").forEach((tr) => {
      const id = tr.dataset.itemId;
      const item = findStockItem(id);
      if (!item) return;
      const isMob = isMobileBucketItem(item);
      const cnt = getPendingCountForItem(item);
      const btn = tr.querySelector(".mc-rep-row-btn");
      if (btn) {
        btn.classList.toggle("has-rep", cnt > 0);
        btn.title = isMob
          ? cnt > 0
            ? `${cnt} marked to return to saler`
            : "Return phone to fixed saler"
          : cnt > 0
          ? `${cnt} marked for replacement`
          : "Mark damaged for Delhi replacement";
      }
      const itemCell = tr.querySelector(".mc-col-item");
      if (!itemCell) return;
      let metaEl = itemCell.querySelector(".mc-mobile-meta");
      const existingTag = metaEl?.querySelector(".mc-meta-rep");
      const tagLabel = `${isMob ? "Ret" : "Rep"}: ${cnt}`;
      if (cnt > 0) {
        if (!metaEl) {
          metaEl = document.createElement("div");
          metaEl.className = "mc-mobile-meta";
          const titleLine = itemCell.querySelector(".mc-item-title-line");
          if (titleLine && titleLine.nextSibling) itemCell.insertBefore(metaEl, titleLine.nextSibling);
          else itemCell.appendChild(metaEl);
        }
        if (existingTag) {
          existingTag.textContent = tagLabel;
        } else {
          if (metaEl.innerHTML.trim()) {
            const sep = document.createElement("span");
            sep.className = "mc-meta-sep";
            sep.textContent = " · ";
            metaEl.appendChild(sep);
          }
          const tag = document.createElement("span");
          tag.className = "mc-meta-rep";
          tag.textContent = tagLabel;
          metaEl.appendChild(tag);
        }
      } else if (existingTag) {
        const prev = existingTag.previousSibling;
        if (prev && prev.nodeType === 1 && prev.classList?.contains("mc-meta-sep")) prev.remove();
        existingTag.remove();
        if (metaEl && !metaEl.textContent.trim()) metaEl.remove();
      }
    });
  }

  // =========================================================
  // MODAL 1: ADD / EDIT (MOBILE RETURN TO SALER OR DELHI REPLACE)
  // =========================================================
  function openMarkReplacementModal(itemOrId = null, existingEntry = null, forcedMode = null) {
    document.getElementById("mc-mark-replace-modal")?.remove();
    const dark = isDark();
    const stockItem =
      typeof itemOrId === "object" && itemOrId
        ? itemOrId
        : itemOrId != null && itemOrId !== ""
        ? findStockItem(itemOrId)
        : existingEntry?.itemId
        ? findStockItem(existingEntry.itemId, existingEntry.itemName)
        : null;

    const isEditing = Boolean(existingEntry && existingEntry.id);
    const isMobReturn =
      forcedMode === "mobile_return" ||
      (forcedMode !== "replacement" &&
        ((isEditing && isEntryMobileReturn(existingEntry)) ||
          isMobileBucketItem(stockItem) ||
          (!stockItem && !isEditing && isMobileScope())));

    const reasonPool = isMobReturn ? MOBILE_RETURN_REASONS : REP_REASONS;
    const chipList = isMobReturn ? getMobileSalers() : getSuppliers();
    let selectedReason = existingEntry?.reason || (isMobReturn ? "Defective" : "Damaged Display");
    let selectedSupplier =
      existingEntry?.supplier || (isMobReturn ? getAutoSalerForMobile(stockItem) : "");
    const curStock = stockItem ? Number(stockItem.stock || 0) : 0;

    const cardBg = dark ? "#111827" : "#ffffff";
    const fg = dark ? "#f8fafc" : "#0f172a";
    const muted = dark ? "#94a3b8" : "#64748b";
    const border = dark ? "#334155" : "#cbd5e1";
    const inputBg = dark ? "#0f172a" : "#f8fafc";
    const chipBg = dark ? "#1e293b" : "#f1f5f9";

    const overlay = document.createElement("div");
    overlay.id = "mc-mark-replace-modal";
    overlay.className = "mc-rep-overlay";
    overlay.innerHTML = `
      <div class="mc-rep-sheet" role="dialog" aria-modal="true" style="background:${cardBg}; color:${fg}; border-color:${border};">
        <div class="mc-rep-head">
          <div>
            <h3 style="margin:0; font-size:17px; font-weight:800;">
              ${isEditing
                ? isMobReturn
                  ? "Edit Mobile Return"
                  : "Edit Replacement Item"
                : isMobReturn
                ? "Return Phone to Fixed Saler"
                : "Mark for Delhi Replacement"}
            </h3>
            <div style="font-size:12px; color:${muted}; margin-top:2px;">
              ${stockItem
                ? `Current stock: <strong>${curStock} pcs</strong>${stockItem.box_serial ? ` · Box #${esc(stockItem.box_serial)}` : ""}`
                : isMobReturn
                ? "Track phones being returned to your fixed salers."
                : "Add any damaged folder or part to replace in Delhi."}
            </div>
          </div>
          <button type="button" class="mc-rep-x" data-close-mr="1" aria-label="Close" style="background:${chipBg}; color:${fg}; border-color:${border};">✕</button>
        </div>

        <form id="mc-mr-form" class="mc-rep-form">
          <div class="mc-rep-scroll-body">
            <div class="mc-rep-field">
              <label style="color:${muted};">${isMobReturn ? "Mobile Phone Model *" : "Item / Folder Name *"}</label>
              <input id="mc-mr-name" type="text" required placeholder="${isMobReturn ? "e.g. Vivo Y20 4+64" : "e.g. Vivo Y20 (Incell)"}" value="${esc(existingEntry?.itemName || stockItem?.name || "")}"
                style="background:${inputBg}; color:${fg}; border-color:${border};" />
            </div>

            ${
              isMobReturn
                ? `<input id="mc-mr-cat" type="hidden" value="Mobile Phones" /><input id="mc-mr-box" type="hidden" value="" />`
                : `
                <div class="mc-rep-row-2">
                  <div class="mc-rep-field">
                    <label style="color:${muted};">Category</label>
                    <select id="mc-mr-cat" style="background:${inputBg}; color:${fg}; border-color:${border};">
                      ${["Folder", "Body Panel", "Battery", "Cables", "Headphones", "Accessories"]
                        .map((c) => {
                          const sel = (existingEntry?.category || stockItem?.category || "Folder") === c ? "selected" : "";
                          return `<option value="${esc(c)}" ${sel}>${esc(c)}</option>`;
                        })
                        .join("")}
                    </select>
                  </div>
                  <div class="mc-rep-field">
                    <label style="color:${muted};">Box #</label>
                    <input id="mc-mr-box" type="text" placeholder="Optional" value="${esc(existingEntry?.box || stockItem?.box_serial || "")}"
                      style="background:${inputBg}; color:${fg}; border-color:${border};" />
                  </div>
                </div>`
            }

            <div class="mc-rep-field">
              <label style="color:${muted};">${isMobReturn ? "Return Qty" : "Damaged Qty"}</label>
              <div class="mc-sfq-stepper" style="max-width:160px;">
                <button type="button" id="mc-mr-qty-minus" aria-label="Decrease">−</button>
                <input id="mc-mr-qty" type="number" min="1" max="999" value="${Number(existingEntry?.qty || 1)}" inputmode="numeric" />
                <button type="button" id="mc-mr-qty-plus" aria-label="Increase">+</button>
              </div>
            </div>

            <div class="mc-rep-field">
              <label style="color:${muted};">${isMobReturn ? "Return Reason" : "Issue / Reason"}</label>
              <div class="mc-rep-chips" id="mc-mr-reason-chips">
                ${reasonPool
                  .map(
                    (r) => `<button type="button" class="mc-rep-chip ${selectedReason === r ? "active" : ""}" data-reason="${esc(r)}">${esc(r)}</button>`
                  )
                  .join("")}
              </div>
            </div>

            <div class="mc-rep-field">
              <label style="color:${muted};">${isMobReturn ? "Fixed Saler (Return To)" : "Delhi Shop / Supplier"}</label>
              ${
                chipList.length
                  ? `<div class="mc-rep-chips" id="mc-mr-sup-chips" style="margin-bottom:6px;">
                      ${chipList
                        .map(
                          (s) => `<button type="button" class="mc-rep-chip ${selectedSupplier.toLowerCase() === s.toLowerCase() ? "active" : ""}" data-sup="${esc(s)}">${esc(s)}</button>`
                        )
                        .join("")}
                    </div>`
                  : ""
              }
              <input id="mc-mr-sup" type="text" placeholder="${isMobReturn ? "Type or pick fixed saler name" : "Type or pick supplier (e.g. Pink Box, KLP)"}" value="${esc(selectedSupplier)}"
                style="background:${inputBg}; color:${fg}; border-color:${border};" />
            </div>

            <div class="mc-rep-field">
              <label style="color:${muted};">${isMobReturn ? "IMEI / Note (Optional)" : "Note (Optional)"}</label>
              <input id="mc-mr-note" type="text" placeholder="${isMobReturn ? "e.g. IMEI, seal broken, screen dead" : "e.g. Green line on right side, sealed packed"}" value="${esc(existingEntry?.note || (isMobReturn && stockItem?.barcode ? `IMEI: ${stockItem.barcode}` : ""))}"
                style="background:${inputBg}; color:${fg}; border-color:${border};" />
            </div>

            ${
              !isEditing && stockItem && curStock > 0
                ? `
              <label class="mc-rep-check-box" style="background:${dark ? "rgba(245,158,11,0.12)" : "#fffbeb"}; border-color:${dark ? "rgba(245,158,11,0.35)" : "#fde68a"}; color:${dark ? "#fcd34d" : "#92400e"};">
                <input id="mc-mr-deduct" type="checkbox" checked />
                <span>${isMobReturn ? "Subtract returned phone qty from stock right now" : "Subtract damaged qty from shop stock right now"}</span>
              </label>`
                : ""
            }
          </div>

          <div class="mc-rep-actions" style="background:${cardBg};">
            <button type="button" class="mc-rep-btn-sec" data-close-mr="1" style="background:${chipBg}; color:${fg}; border-color:${border};">Cancel</button>
            <button type="submit" class="mc-rep-btn-pri">${isEditing ? "Save Changes" : isMobReturn ? "Add to Return List" : "Add to Replacement List"}</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target.closest("[data-close-mr]")) close();
    });

    const qtyInp = document.getElementById("mc-mr-qty");
    document.getElementById("mc-mr-qty-minus").onclick = () => {
      qtyInp.value = String(Math.max(1, (parseInt(qtyInp.value, 10) || 1) - 1));
    };
    document.getElementById("mc-mr-qty-plus").onclick = () => {
      qtyInp.value = String(Math.min(999, (parseInt(qtyInp.value, 10) || 1) + 1));
    };

    const supInp = document.getElementById("mc-mr-sup");
    overlay.querySelectorAll("#mc-mr-reason-chips .mc-rep-chip").forEach((btn) => {
      btn.onclick = () => {
        selectedReason = btn.dataset.reason || reasonPool[0];
        overlay.querySelectorAll("#mc-mr-reason-chips .mc-rep-chip").forEach((b) => b.classList.toggle("active", b === btn));
      };
    });
    overlay.querySelectorAll("#mc-mr-sup-chips .mc-rep-chip").forEach((btn) => {
      btn.onclick = () => {
        selectedSupplier = selectedSupplier === btn.dataset.sup ? "" : btn.dataset.sup;
        supInp.value = selectedSupplier;
        overlay.querySelectorAll("#mc-mr-sup-chips .mc-rep-chip").forEach((b) => b.classList.toggle("active", b.dataset.sup === selectedSupplier));
      };
    });
    supInp.addEventListener("input", () => {
      selectedSupplier = supInp.value.trim();
      overlay.querySelectorAll("#mc-mr-sup-chips .mc-rep-chip").forEach((b) =>
        b.classList.toggle("active", b.dataset.sup.toLowerCase() === selectedSupplier.toLowerCase())
      );
    });

    document.getElementById("mc-mr-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const nameVal = document.getElementById("mc-mr-name").value.trim();
      if (!nameVal) {
        toast("Please enter the item name.", true);
        return;
      }
      const qtyVal = Math.max(1, Math.min(999, parseInt(qtyInp.value, 10) || 1));
      const deductCb = document.getElementById("mc-mr-deduct");
      const shouldDeduct = Boolean(!isEditing && stockItem && deductCb && deductCb.checked);

      const list = loadList();
      if (isEditing) {
        const idx = list.findIndex((r) => String(r.id) === String(existingEntry.id));
        if (idx >= 0) {
          list[idx] = normalizeEntry({
            ...list[idx],
            entryType: isMobReturn ? "mobile_return" : "replacement",
            itemName: nameVal,
            category: document.getElementById("mc-mr-cat").value,
            box: document.getElementById("mc-mr-box").value.trim(),
            qty: qtyVal,
            reason: selectedReason,
            supplier: supInp.value.trim(),
            note: document.getElementById("mc-mr-note").value.trim(),
            updatedAtMs: Date.now()
          });
          saveList(list);
        }
        toast(`Updated "${nameVal}"`);
      } else {
        const newRec = normalizeEntry({
          id: `${isMobReturn ? "ret" : "rep"}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          entryType: isMobReturn ? "mobile_return" : "replacement",
          itemId: stockItem ? String(stockItem.id) : "",
          itemName: nameVal,
          category: document.getElementById("mc-mr-cat").value,
          box: document.getElementById("mc-mr-box").value.trim(),
          compat: stockItem?.compatible_models || "",
          qty: qtyVal,
          reason: selectedReason,
          supplier: supInp.value.trim(),
          note: document.getElementById("mc-mr-note").value.trim(),
          section: isMobReturn ? "mobile" : window.mcActiveStockSectionScope || "",
          status: "pending",
          deductedFromStock: shouldDeduct,
          addedDate: todayIndian(),
          addedBy: getCurrentUserLabel(),
          updatedAtMs: Date.now()
        });
        list.unshift(newRec);
        saveList(list);

        if (shouldDeduct && typeof window.changeStock === "function") {
          const deductQty = Math.min(qtyVal, Number(stockItem.stock || 0));
          if (deductQty > 0) {
            await window.changeStock(stockItem.id, -deductQty);
          }
        }
        toast(
          isMobReturn
            ? shouldDeduct
              ? `Added ${qtyVal}× "${nameVal}" to Return List & updated stock`
              : `Added ${qtyVal}× "${nameVal}" to Return List`
            : shouldDeduct
            ? `Added ${qtyVal}× "${nameVal}" to Replacement List & updated stock`
            : `Added ${qtyVal}× "${nameVal}" to Replacement List`
        );
      }

      close();
      if (document.getElementById("mc-replacement-list-modal")) {
        renderReplacementListBody();
      }
    });
  }

  // =========================================================
  // MODAL 2: LIST (MOBILE RETURNS OR DELHI REPLACEMENTS)
  // =========================================================
  let repStatusFilter = "pending"; // "pending" | "replaced" | "all"
  let repSupplierFilter = "";
  let repSearchQuery = "";

  function buildWhatsAppShareText(items, mode) {
    const isMob = mode === "mobile_return";
    if (!items.length) return isMob ? "No pending mobile returns." : "No pending replacements.";
    const grouped = new Map();
    items.forEach((r) => {
      const sup = r.supplier || (isMob ? "Fixed Saler" : "General / Delhi Shop");
      if (!grouped.has(sup)) grouped.set(sup, []);
      grouped.get(sup).push(r);
    });
    const lines = [
      isMob
        ? `*Mobile Clinic — Mobile Return List* (${todayIndian()})`
        : `*Mobile Clinic — Delhi Replacement List* (${todayIndian()})`,
      ""
    ];
    for (const [sup, arr] of grouped.entries()) {
      lines.push(`*${sup}* (${arr.reduce((s, r) => s + r.qty, 0)} pcs)`);
      arr.forEach((r, i) => {
        const boxTxt = r.box ? ` [Box #${r.box}]` : "";
        const noteTxt = r.note ? ` — ${r.note}` : "";
        lines.push(`${i + 1}. ${r.itemName}${boxTxt} × ${r.qty} (${r.reason})${noteTxt}`);
      });
      lines.push("");
    }
    return lines.join("\n").trim();
  }

  function promptMarkReplaced(entry) {
    document.getElementById("mc-rep-confirm-done")?.remove();
    const isMob = isEntryMobileReturn(entry);
    const dark = isDark();
    const cardBg = dark ? "#111827" : "#ffffff";
    const fg = dark ? "#f8fafc" : "#0f172a";
    const muted = dark ? "#94a3b8" : "#64748b";
    const border = dark ? "#334155" : "#e2e8f0";
    const stockItem = findStockItem(entry.itemId, entry.itemName);

    const pop = document.createElement("div");
    pop.id = "mc-rep-confirm-done";
    pop.className = "mc-rep-overlay";
    pop.style.zIndex = "10210";
    pop.innerHTML = `
      <div class="mc-rep-sheet" role="dialog" aria-modal="true" style="background:${cardBg}; color:${fg}; border-color:${border}; max-width:380px;">
        <h3 style="margin:0 0 6px; font-size:17px; font-weight:800;">
          ${isMob ? "Mark as Returned?" : "Mark as Replaced?"}
        </h3>
        <div style="font-size:13px; color:${muted}; line-height:1.45; margin-bottom:14px;">
          <strong style="color:${fg};">${Number(entry.qty)}× ${esc(entry.itemName)}</strong>
          ${entry.supplier ? ` · ${esc(entry.supplier)}` : ""}
        </div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          ${
            stockItem && entry.deductedFromStock
              ? `<button type="button" id="mc-rcd-addstock" class="mc-rep-btn-pri">${isMob ? "Returned & Add Back to Stock (+)" : "Replaced & Add Back to Stock (+)"}</button>`
              : ""
          }
          <button type="button" id="mc-rcd-only" class="mc-rep-btn-sec" style="background:${dark ? "#1e293b" : "#f1f5f9"}; color:${fg}; border-color:${border};">
            ${isMob ? "Just Mark Returned (No Stock Change)" : "Just Mark Replaced (No Stock Change)"}
          </button>
          <button type="button" data-close-rcd="1" class="mc-rep-btn-sec" style="background:transparent; color:${muted}; border-color:transparent;">Cancel</button>
        </div>
      </div>
    `;
    document.body.appendChild(pop);
    const closePop = () => pop.remove();
    pop.addEventListener("click", (e) => {
      if (e.target === pop || e.target.closest("[data-close-rcd]")) closePop();
    });

    const commit = async (addBack) => {
      const list = loadList();
      const idx = list.findIndex((r) => String(r.id) === String(entry.id));
      if (idx >= 0) {
        list[idx].status = "replaced";
        list[idx].replacedDate = todayIndian();
        list[idx].updatedAtMs = Date.now();
        saveList(list);
      }
      if (addBack && stockItem && typeof window.changeStock === "function") {
        await window.changeStock(stockItem.id, Number(entry.qty) || 1);
        toast(isMob ? `Returned & added +${entry.qty} back to stock` : `Replaced & added +${entry.qty} back to stock`);
      } else {
        toast(isMob ? `Marked "${entry.itemName}" as returned` : `Marked "${entry.itemName}" as replaced`);
      }
      closePop();
      renderReplacementListBody();
    };

    document.getElementById("mc-rcd-only").onclick = () => void commit(false);
    document.getElementById("mc-rcd-addstock")?.addEventListener("click", () => void commit(true));
  }

  function renderReplacementListBody() {
    const modal = document.getElementById("mc-replacement-list-modal");
    if (!modal) return;
    const isMob = listMode === "mobile_return";
    const body = modal.querySelector("#mc-repl-list-body");
    const countEl = modal.querySelector("#mc-repl-summary-text");
    const supBar = modal.querySelector("#mc-repl-sup-bar");
    const tabsEl = modal.querySelector("#mc-repl-tabs");
    if (!body) return;

    const all = loadList().filter((r) => isEntryMobileReturn(r) === isMob);
    const pendingAll = all.filter((r) => r.status === "pending");
    const doneAll = all.filter((r) => r.status === "replaced");
    const pendingQty = pendingAll.reduce((s, r) => s + (Number(r.qty) || 1), 0);

    if (countEl) {
      countEl.textContent =
        pendingQty > 0
          ? isMob
            ? `${pendingQty} phone${pendingQty > 1 ? "s" : ""} pending return to fixed salers`
            : `${pendingQty} pc${pendingQty > 1 ? "s" : ""} (${pendingAll.length} item${pendingAll.length > 1 ? "s" : ""}) to replace on next Delhi trip`
          : isMob
          ? "No pending phone returns"
          : "All caught up — no pending replacements";
    }

    if (tabsEl) {
      tabsEl.innerHTML = [
        ["pending", `Pending (${pendingAll.length})`],
        ["replaced", `${isMob ? "Returned" : "Replaced"} (${doneAll.length})`],
        ["all", `All (${all.length})`]
      ]
        .map(
          ([k, lbl]) =>
            `<button type="button" class="mc-rep-tab ${repStatusFilter === k ? "active" : ""}" data-st="${k}">${lbl}</button>`
        )
        .join("");
      tabsEl.querySelectorAll(".mc-rep-tab").forEach((b) => {
        b.onclick = () => {
          repStatusFilter = b.dataset.st;
          renderReplacementListBody();
        };
      });
    }

    const supSet = new Set();
    all.forEach((r) => {
      if (r.supplier) supSet.add(r.supplier);
    });
    if (supBar) {
      if (supSet.size > 0) {
        supBar.style.display = "flex";
        const sups = Array.from(supSet).sort();
        supBar.innerHTML = [
          `<button type="button" class="mc-rep-chip ${!repSupplierFilter ? "active" : ""}" data-sup="">${isMob ? "All Salers" : "All Shops"}</button>`,
          ...sups.map(
            (s) =>
              `<button type="button" class="mc-rep-chip ${repSupplierFilter.toLowerCase() === s.toLowerCase() ? "active" : ""}" data-sup="${esc(s)}">${esc(s)}</button>`
          )
        ].join("");
        supBar.querySelectorAll(".mc-rep-chip").forEach((b) => {
          b.onclick = () => {
            repSupplierFilter = b.dataset.sup || "";
            renderReplacementListBody();
          };
        });
      } else {
        supBar.style.display = "none";
      }
    }

    let items = all;
    if (repStatusFilter !== "all") items = items.filter((r) => r.status === repStatusFilter);
    if (repSupplierFilter) {
      items = items.filter((r) => (r.supplier || "").toLowerCase() === repSupplierFilter.toLowerCase());
    }
    const q = repSearchQuery.trim().toLowerCase();
    if (q) {
      items = items.filter((r) => {
        const blob = `${r.itemName} ${r.box} ${r.compat} ${r.supplier} ${r.reason} ${r.note} ${r.category}`.toLowerCase();
        return blob.includes(q);
      });
    }

    if (items.length === 0) {
      body.innerHTML = `
        <div class="mc-rep-empty">
          <div style="font-size:14px; font-weight:700; margin-bottom:4px;">
            ${isMob
              ? repStatusFilter === "pending"
                ? "No phones waiting to return"
                : "No matching return records"
              : repStatusFilter === "pending"
              ? "No damaged items waiting for replacement"
              : "No matching replacement records"}
          </div>
          <div style="font-size:12.5px; opacity:0.75; margin-bottom:14px;">
            ${isMob
              ? "Tap the return button on any mobile phone or use <strong>+ Add Return</strong> above."
              : "Tap the swap icon on any stock item or use <strong>+ Add Damaged</strong> above."}
          </div>
        </div>
      `;
      return;
    }

    const allowDel = canDeleteRep();
    body.innerHTML = items
      .map((r) => {
        const isDone = r.status === "replaced";
        return `
          <div class="mc-rep-card ${isDone ? "is-done" : ""}" data-rep-id="${esc(r.id)}">
            <div class="mc-rep-card-top">
              <div class="mc-rep-card-main">
                <div class="mc-rep-card-title">${esc(r.itemName)}</div>
                <div class="mc-rep-card-meta">
                  ${r.box ? `<span class="mc-box-highlight mc-box-highlight-sm">Box #${esc(r.box)}</span>` : ""}
                  <span class="mc-rep-reason-pill">${esc(r.reason)}</span>
                  ${r.supplier ? `<span class="mc-rep-sup-tag">${esc(r.supplier)}</span>` : ""}
                </div>
                ${r.note ? `<div class="mc-rep-card-note">${esc(r.note)}</div>` : ""}
                <div class="mc-rep-card-date">
                  Added: ${esc(r.addedDate)}${r.addedBy ? ` · ${esc(r.addedBy)}` : ""}${isDone && r.replacedDate ? ` · ${isMob ? "Returned" : "Replaced"}: ${esc(r.replacedDate)}` : ""}
                </div>
              </div>
              <div class="mc-rep-qty-badge ${isDone ? "is-done" : ""}">
                <span>${Number(r.qty)}</span>
                <small>pcs</small>
              </div>
            </div>
            <div class="mc-rep-card-actions">
              ${
                isDone
                  ? `<button type="button" class="mc-rep-act-btn" data-act="reopen" data-id="${esc(r.id)}">Move to Pending</button>`
                  : `<button type="button" class="mc-rep-act-btn primary" data-act="done" data-id="${esc(r.id)}">✓ ${isMob ? "Mark Returned" : "Mark Replaced"}</button>`
              }
              <button type="button" class="mc-rep-act-btn" data-act="edit" data-id="${esc(r.id)}">Edit</button>
              ${
                allowDel
                  ? `<button type="button" class="mc-rep-act-btn danger" data-act="del" data-id="${esc(r.id)}">Delete</button>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");

    body.querySelectorAll("[data-act]").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        const list = loadList();
        const entry = list.find((r) => String(r.id) === String(id));
        if (!entry) return;

        if (act === "done") {
          promptMarkReplaced(entry);
        } else if (act === "reopen") {
          entry.status = "pending";
          entry.replacedDate = "";
          entry.updatedAtMs = Date.now();
          saveList(list);
          renderReplacementListBody();
        } else if (act === "edit") {
          openMarkReplacementModal(entry.itemId || null, entry, isMob ? "mobile_return" : "replacement");
        } else if (act === "del") {
          const ok =
            typeof window.mcConfirmAction === "function"
              ? await window.mcConfirmAction(`Remove "${entry.itemName}" from ${isMob ? "Return List" : "Replacement List"}?`)
              : true;
          if (!ok) return;
          saveList(list.filter((r) => String(r.id) !== String(id)));
          toast(`Removed "${entry.itemName}"`);
          renderReplacementListBody();
        }
      };
    });
  }

  function openReplacementListModal(initialSupplier = "", mode = null) {
    document.getElementById("mc-replacement-list-modal")?.remove();
    listMode = mode || (isMobileScope() ? "mobile_return" : "replacement");
    const isMob = listMode === "mobile_return";
    repStatusFilter = "pending";
    repSupplierFilter = initialSupplier || "";
    repSearchQuery = "";

    const dark = isDark();
    const cardBg = dark ? "#0f172a" : "#f8fafc";
    const sheetBg = dark ? "#111827" : "#ffffff";
    const fg = dark ? "#f8fafc" : "#0f172a";
    const muted = dark ? "#94a3b8" : "#64748b";
    const border = dark ? "#334155" : "#e2e8f0";

    const overlay = document.createElement("div");
    overlay.id = "mc-replacement-list-modal";
    overlay.className = "mc-rep-overlay";
    overlay.innerHTML = `
      <div class="mc-rep-sheet mc-rep-sheet-tall" role="dialog" aria-modal="true" style="background:${cardBg}; color:${fg}; border-color:${border};">
        <div class="mc-rep-list-header" style="background:${sheetBg}; border-bottom:1px solid ${border};">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
            <div>
              <h3 style="margin:0; font-size:18px; font-weight:800;">${isMob ? "Mobile Returns (Salers)" : "Delhi Replacement List"}</h3>
              <div id="mc-repl-summary-text" style="font-size:12.5px; color:${muted}; margin-top:2px;"></div>
            </div>
            <button type="button" class="mc-rep-x" data-close-rl="1" aria-label="Close" style="background:${cardBg}; color:${fg}; border-color:${border};">✕</button>
          </div>
          <div style="display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;">
            <button type="button" id="mc-repl-add-btn" class="mc-rep-btn-pri" style="flex:1; min-width:135px; min-height:38px; padding:8px 12px; font-size:13px;">${isMob ? "+ Add Return" : "+ Add Damaged"}</button>
            <button type="button" id="mc-repl-share-btn" class="mc-rep-btn-sec" style="flex:1; min-width:125px; min-height:38px; padding:8px 12px; font-size:13px; background:${cardBg}; color:${fg}; border-color:${border};">Share / Copy</button>
          </div>
          <div id="mc-repl-tabs" class="mc-rep-tabs" style="margin-top:10px;"></div>
          <input id="mc-repl-search" type="text" placeholder="${isMob ? "Search model, saler, IMEI, or reason..." : "Search model, box #, supplier, or reason..."}"
            style="width:100%; margin-top:8px; padding:9px 12px; border-radius:10px; border:1px solid ${border}; background:${cardBg}; color:${fg}; font-size:13.5px; box-sizing:border-box;" />
          <div id="mc-repl-sup-bar" class="mc-rep-chips mc-hide-scrollbar" style="margin-top:8px; display:none;"></div>
        </div>
        <div id="mc-repl-list-body" class="mc-rep-list-body"></div>
      </div>
    `;

    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target.closest("[data-close-rl]")) close();
    });

    document.getElementById("mc-repl-add-btn").onclick = () =>
      openMarkReplacementModal(null, null, isMob ? "mobile_return" : "replacement");
    document.getElementById("mc-repl-search").addEventListener("input", (e) => {
      repSearchQuery = e.target.value || "";
      renderReplacementListBody();
    });
    document.getElementById("mc-repl-share-btn").onclick = async () => {
      const pending = loadList().filter((r) => r.status === "pending" && isEntryMobileReturn(r) === isMob);
      const text = buildWhatsAppShareText(
        repSupplierFilter ? pending.filter((r) => (r.supplier || "").toLowerCase() === repSupplierFilter.toLowerCase()) : pending,
        listMode
      );
      if (typeof window.mcOpenWhatsAppShareModal === "function") {
        window.mcOpenWhatsAppShareModal({
          title: isMob ? "Mobile Return List" : "Delhi Replacement List",
          message: text
        });
      } else if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          toast(isMob ? "Return list copied!" : "Replacement list copied!");
        } catch {
          toast("Could not copy list", true);
        }
      }
    };

    renderReplacementListBody();
  }

  function bindCloudSync() {
    if (repCloudBound) return;
    if (!window.mcFirebase || typeof window.mcFirebase.subscribe !== "function") {
      setTimeout(bindCloudSync, 400);
      return;
    }
    repCloudBound = true;
    window.mcFirebase.subscribe((state) => {
      const cloudList = state?.shopLists?.replacement_list?.listData;
      if (Array.isArray(cloudList)) {
        const clean = cloudList.map(normalizeEntry).filter((r) => r.itemName);
        const sig = JSON.stringify(clean);
        if (sig !== lastCloudSig) {
          lastCloudSig = sig;
          try {
            localStorage.setItem(MC_REP_STORAGE_KEY, sig);
          } catch {}
          refreshIndicators();
          if (document.getElementById("mc-replacement-list-modal")) {
            renderReplacementListBody();
          }
        }
      }
    });
  }

  window.mcGetReplacementList = loadList;
  window.mcGetPendingReplacementCountForItem = getPendingCountForItem;
  window.mcOpenMarkReplacementModal = (itemOrId = null, existingEntry = null) =>
    openMarkReplacementModal(itemOrId, existingEntry, null);
  window.mcOpenMarkReturnModal = (itemOrId = null, existingEntry = null) =>
    openMarkReplacementModal(itemOrId, existingEntry, "mobile_return");
  window.mcOpenReplacementListModal = (initialSupplier = "") =>
    openReplacementListModal(initialSupplier, "replacement");
  window.mcOpenMobileReturnListModal = (initialSaler = "") =>
    openReplacementListModal(initialSaler, "mobile_return");
  window.mcRefreshReplacementIndicators = refreshIndicators;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      bindCloudSync();
      setTimeout(refreshIndicators, 250);
    });
  } else {
    bindCloudSync();
    setTimeout(refreshIndicators, 250);
  }
})();
