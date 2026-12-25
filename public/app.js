let inventory = [];
let currentFilter = "all";      // 'all' or 'delhi'
let currentCategory = "all";    // 'all', 'Mobile Phones', 'Folder', 'Battery', 'Cables', 'Headphones', 'Other'

const itemForm = document.getElementById("item-form");
const restockForm = document.getElementById("restock-form");
const restockSearchInput = document.getElementById("restock-search-input");
const existingItemsDatalist = document.getElementById("existing-items-datalist");
const inventoryList = document.getElementById("inventory-list");

function formatINR(amount) {
  return "₹" + Number(amount).toLocaleString("en-IN");
}

function buildSampleInventoryItems() {
  return [
    {
      id: -201,
      _isSample: true,
      name: "iPhone 13 Display GX",
      category: "Folder",
      box_serial: "22",
      compatible_models: "iPhone 13, 13 Mini",
      barcode: "8901122334455",
      stock: 8,
      min_limit: 3,
      buy_price: 2100,
      sell_price: 3200
    },
    {
      id: -202,
      _isSample: true,
      name: "Vivo Y20 Folder",
      category: "Folder",
      box_serial: "14",
      compatible_models: "Y20, Y20i, Y12s, Y20s",
      barcode: "8902233445566",
      stock: 11,
      min_limit: 5,
      buy_price: 1180,
      sell_price: 1850
    },
    {
      id: -203,
      _isSample: true,
      name: "Type-C Fast Charger 25W",
      category: "Cables",
      box_serial: "04",
      compatible_models: null,
      barcode: "8903344556677",
      stock: 18,
      min_limit: 6,
      buy_price: 350,
      sell_price: 650
    },
    {
      id: -204,
      _isSample: true,
      name: "Samsung A15 Back Panel",
      category: "Body Panel",
      box_serial: "09",
      compatible_models: "Samsung A15 4G / 5G",
      barcode: "8904455667788",
      stock: 2,
      min_limit: 6,
      buy_price: 300,
      sell_price: 550
    },
    {
      id: -205,
      _isSample: true,
      name: "OnePlus Nord CE 3 Battery",
      category: "Battery",
      box_serial: "17",
      compatible_models: null,
      barcode: "8905566778899",
      stock: 1,
      min_limit: 5,
      buy_price: 680,
      sell_price: 1250
    }
  ];
}

// Track in-flight stock/limit updates so a background refresh never reverts a fresh tap
const mcInFlightMutations = new Map();
let mcLastInventorySig = "";
let mcSyncInProgress = false;
let mcProductsRealtimeChannel = null;

function mcComputeInventorySig(list) {
  if (!Array.isArray(list)) return "";
  return list
    .map(
      (p) =>
        `${p.id}|${p.name || ""}|${p.category || ""}|${p.box_serial || ""}|${p.compatible_models || ""}|${p.barcode || ""}|${Number(p.stock || 0)}|${Number(p.min_limit || 0)}|${Number(p.buy_price || 0)}|${Number(p.sell_price || 0)}`
    )
    .join(";;");
}

function mcMarkInFlight(id) {
  if (id == null) return;
  mcInFlightMutations.set(String(id), Date.now());
}

function mcIsRecentlyMutated(id) {
  const ts = mcInFlightMutations.get(String(id));
  if (!ts) return false;
  if (Date.now() - ts > 6000) {
    mcInFlightMutations.delete(String(id));
    return false;
  }
  return true;
}

function mcShouldPauseAutoRender() {
  // Never yank focus while user is actively editing an input inside an open modal
  if (document.getElementById("mc-edit-item-overlay")) return true;
  if (document.getElementById("mc-shop-folder-quick-modal")) return true;
  if (document.getElementById("mc-finder-addstock-modal")) return true;
  return false;
}

function mcApplyServerInventoryRows(data, { allowInPlaceOnly = false } = {}) {
  const prevById = new Map(inventory.map((p) => [String(p.id), p]));
  const merged = data.map((row) => {
    const key = String(row.id);
    if (mcIsRecentlyMutated(key) && prevById.has(key)) {
      return prevById.get(key);
    }
    return row;
  });

  const nextSig = mcComputeInventorySig(merged);
  if (nextSig === mcLastInventorySig) return false;

  const sameIds =
    merged.length === inventory.length &&
    merged.every((item, idx) => inventory[idx] && String(inventory[idx].id) === String(item.id));

  inventory = merged;
  window.inventory = inventory;
  mcLastInventorySig = nextSig;

  if (sameIds && allowInPlaceOnly) {
    let needsFullRender = false;
    for (const item of merged) {
      const prev = prevById.get(String(item.id));
      if (!prev) {
        needsFullRender = true;
        break;
      }
      const structuralChanged =
        prev.name !== item.name ||
        prev.category !== item.category ||
        (prev.box_serial || "") !== (item.box_serial || "") ||
        (prev.compatible_models || "") !== (item.compatible_models || "") ||
        Number(prev.buy_price || 0) !== Number(item.buy_price || 0) ||
        Number(prev.sell_price || 0) !== Number(item.sell_price || 0);
      if (structuralChanged) {
        needsFullRender = true;
        break;
      }
      if (Number(prev.stock) !== Number(item.stock) || Number(prev.min_limit) !== Number(item.min_limit)) {
        const patched = document.querySelector(`#inventory-list tr.mc-inv-row[data-item-id="${item.id}"]`);
        if (patched) mcPatchInventoryRowInPlace(item);
        else if (currentFilter === "delhi") needsFullRender = true;
      }
    }
    if (needsFullRender && !mcShouldPauseAutoRender()) {
      renderTable();
    } else if (!needsFullRender) {
      updateSearchSuggestions();
      if (typeof window.mcRefreshReplacementIndicators === "function") {
        window.mcRefreshReplacementIndicators();
      }
    }
  } else if (!mcShouldPauseAutoRender()) {
    renderTable();
  }
  return true;
}

// 1. FETCH ALL ITEMS FROM SUPABASE CLOUD DATABASE (OR SAMPLE ITEMS WHEN EMPTY)
async function mcFetchAllProductsPaged() {
  const PAGE = 1000;
  let all = [];
  let from = 0;
  for (let i = 0; i < 10; i++) {
    const { data, error } = await db
      .from("products")
      .select("*")
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    if (!Array.isArray(data) || data.length === 0) break;
    all = all.concat(data);
    if (data.length < PAGE) break;
    from += PAGE;
  }
  return { data: all, error: null };
}

async function loadInventory() {
  const hasRealItems = inventory.length > 0 && inventory.some((it) => !it._isSample && Number(it.id) >= 0);
  if (!hasRealItems) {
    inventoryList.innerHTML = `<tr><td colspan="7" style="text-align:center;">⏳ Loading live shop stock...</td></tr>`;
  }

  const { data, error } = await mcFetchAllProductsPaged();

  if (error) {
    console.warn("Stock sync warning:", error.message || error);
    // Keep real loaded stock on transient offline/network blips instead of wiping with sample data
    if (hasRealItems) {
      renderTable();
      return;
    }
    inventory = buildSampleInventoryItems();
    window.inventory = inventory;
    mcLastInventorySig = mcComputeInventorySig(inventory);
    renderTable();
    return;
  }

  if (!Array.isArray(data) || data.length === 0) {
    if (hasRealItems) {
      renderTable();
      return;
    }
    inventory = buildSampleInventoryItems();
    window.inventory = inventory;
    mcLastInventorySig = mcComputeInventorySig(inventory);
    renderTable();
    return;
  }

  inventory = data;
  window.inventory = inventory;
  mcLastInventorySig = mcComputeInventorySig(inventory);
  renderTable();
}

// Silent background sync across all phones (no spinner, no flicker, zero DOM work if unchanged)
async function mcSilentSyncInventory() {
  if (mcSyncInProgress) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  if (!window.db) return false;
  mcSyncInProgress = true;
  try {
    const { data, error } = await mcFetchAllProductsPaged();
    if (error || !Array.isArray(data) || data.length === 0) return false;
    return mcApplyServerInventoryRows(data, { allowInPlaceOnly: true });
  } catch {
    return false;
  } finally {
    mcSyncInProgress = false;
  }
}

// Subscribe to Supabase Realtime postgres_changes on `products` for instant (<500ms) updates
function mcStartInventoryRealtimeSync() {
  if (!window.db || typeof db.channel !== "function" || mcProductsRealtimeChannel) return;
  try {
    mcProductsRealtimeChannel = db
      .channel("mc-products-live-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        (payload) => {
          const ev = payload?.eventType;
          const rowNew = payload?.new;
          const rowOld = payload?.old;

          if (ev === "INSERT" && rowNew && rowNew.id != null) {
            const existsIdx = inventory.findIndex((p) => String(p.id) === String(rowNew.id));
            if (existsIdx >= 0) inventory[existsIdx] = rowNew;
            else {
              // Remove sample placeholder items once a real DB item arrives
              inventory = inventory.filter((p) => !p._isSample && Number(p.id) >= 0);
              inventory.push(rowNew);
            }
            window.inventory = inventory;
            mcLastInventorySig = mcComputeInventorySig(inventory);
            if (!mcShouldPauseAutoRender()) renderTable();
            return;
          }

          if (ev === "UPDATE" && rowNew && rowNew.id != null) {
            const key = String(rowNew.id);
            if (mcIsRecentlyMutated(key)) return;
            const idx = inventory.findIndex((p) => String(p.id) === key);
            if (idx < 0) {
              void mcSilentSyncInventory();
              return;
            }
            const prev = inventory[idx];
            inventory[idx] = { ...prev, ...rowNew };
            window.inventory = inventory;
            mcLastInventorySig = mcComputeInventorySig(inventory);

            const structuralChanged =
              prev.name !== rowNew.name ||
              prev.category !== rowNew.category ||
              (prev.box_serial || "") !== (rowNew.box_serial || "") ||
              (prev.compatible_models || "") !== (rowNew.compatible_models || "") ||
              Number(prev.buy_price || 0) !== Number(rowNew.buy_price || 0) ||
              Number(prev.sell_price || 0) !== Number(rowNew.sell_price || 0);
            if (structuralChanged && !mcShouldPauseAutoRender()) {
              renderTable();
            } else {
              const rowEl = document.querySelector(`#inventory-list tr.mc-inv-row[data-item-id="${rowNew.id}"]`);
              if (rowEl) mcPatchInventoryRowInPlace(inventory[idx]);
              else if (currentFilter === "delhi" && !mcShouldPauseAutoRender()) renderTable();
            }
            return;
          }

          if (ev === "DELETE" && rowOld && rowOld.id != null) {
            const delKey = String(rowOld.id);
            const before = inventory.length;
            inventory = inventory.filter((p) => String(p.id) !== delKey);
            if (inventory.length !== before) {
              window.inventory = inventory;
              mcLastInventorySig = mcComputeInventorySig(inventory);
              if (!mcShouldPauseAutoRender()) renderTable();
            }
          }
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void mcSilentSyncInventory();
        }
      });
  } catch {
    mcProductsRealtimeChannel = null;
  }
}

// Bulletproof fallback sync: works on every phone even if Realtime publication is off in Supabase
if (!window.__mcStockAutoSyncBound) {
  window.__mcStockAutoSyncBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void mcSilentSyncInventory();
    }
  });
  window.addEventListener("focus", () => {
    void mcSilentSyncInventory();
  });
  window.addEventListener("online", () => {
    void mcSilentSyncInventory();
  });
  setInterval(() => {
    if (document.visibilityState === "visible") {
      void mcSilentSyncInventory();
    }
  }, 8000);
}

// 2. TOGGLE BETWEEN "NEW ITEM" AND "RESTOCK EXISTING"
function setFormMode(mode) {
  const newBtn = document.getElementById("btn-new-mode");
  const restockBtn = document.getElementById("btn-restock-mode");

  if (mode === "new") {
    itemForm.classList.remove("hidden");
    restockForm.classList.add("hidden");
    newBtn.classList.add("active");
    restockBtn.classList.remove("active");
  } else {
    itemForm.classList.add("hidden");
    restockForm.classList.remove("hidden");
    newBtn.classList.remove("active");
    restockBtn.classList.add("active");
    updateSearchSuggestions();
    restockSearchInput.focus();
  }
}

// 3. TOGGLE BETWEEN "ALL STOCK" AND "DELHI PURCHASE LIST"
function setFilter(filterType) {
  currentFilter = filterType;
  document.getElementById("filter-all").classList.toggle("active", filterType === "all");
  document.getElementById("filter-delhi").classList.toggle("active", filterType === "delhi");
  renderTable();
}

// 4. FILTER BY CATEGORY PILL
function setCategoryFilter(category) {
  currentCategory = category;

  document.querySelectorAll(".cat-pill").forEach((pill) => {
    const isMatch =
      (category === "all" && pill.textContent.includes("All Categories")) ||
      pill.textContent.includes(category);
    pill.classList.toggle("active", isMatch);
  });

  renderTable();
}

function mcDeriveCompatibleModels(folderName) {
  let clean = String(folderName || "").trim();
  if (!clean) return "";
  clean = clean.replace(/\b(folder|display|combo|lcd|incell|oled|og|gx|dd|universal|screen|touch|original|copy|diamond|crown|big|full)\b/gi, " ");
  clean = clean.replace(/\s+/g, " ").replace(/^[-–—/,+\s]+|[-–—/,+\s]+$/g, "").trim();
  return clean || String(folderName || "").trim();
}

let mcCompatManuallyEdited = false;

function mcBindFolderCompatAutofill() {
  const nameInp = document.getElementById("item-name");
  const compatInp = document.getElementById("compatible-models");
  if (!nameInp || !compatInp || nameInp.dataset.mcAutofillBound === "1") return;
  nameInp.dataset.mcAutofillBound = "1";

  compatInp.addEventListener("input", () => {
    mcCompatManuallyEdited = compatInp.value.trim().length > 0;
  });

  nameInp.addEventListener("input", () => {
    const selectedCat = (document.getElementById("item-category")?.value || "").toLowerCase();
    const isFolder = selectedCat.includes("folder") || selectedCat.includes("display");
    if (!isFolder || mcCompatManuallyEdited) return;
    compatInp.value = mcDeriveCompatibleModels(nameInp.value);
  });
}

const MC_ITEM_META_KEY = "mc_item_meta_v1";

function mcLoadItemMetaMap() {
  try { return JSON.parse(localStorage.getItem(MC_ITEM_META_KEY) || "{}"); } catch { return {}; }
}

function mcGetItemMeta(itemOrId, nameFallback) {
  const map = mcLoadItemMetaMap();
  const id = typeof itemOrId === "object" && itemOrId ? itemOrId.id : itemOrId;
  const name = typeof itemOrId === "object" && itemOrId ? itemOrId.name : nameFallback;
  const idKey = id != null && id !== "" ? `id:${String(id)}` : "";
  const nameKey = name ? `n:${String(name).trim().toLowerCase()}` : "";
  return (idKey && map[idKey]) || (nameKey && map[nameKey]) || {};
}

function mcSaveItemMeta(itemId, itemName, meta) {
  const map = mcLoadItemMetaMap();
  const clean = {};
  if (meta && typeof meta.company === "string") clean.company = meta.company.trim();
  if (itemId != null && itemId !== "") map[`id:${String(itemId)}`] = { ...(map[`id:${String(itemId)}`] || {}), ...clean };
  if (itemName) map[`n:${String(itemName).trim().toLowerCase()}`] = { ...(map[`n:${String(itemName).trim().toLowerCase()}`] || {}), ...clean };
  try { localStorage.setItem(MC_ITEM_META_KEY, JSON.stringify(map)); } catch {}
}

window.mcGetItemMeta = mcGetItemMeta;
window.mcSaveItemMeta = mcSaveItemMeta;

// Auto-show "Fits Models", "Company / Brand" (Folder only), and single "Box #" field in New Item form
function toggleCategoryFields() {
  mcBindFolderCompatAutofill();
  const selectedCat = document.getElementById("item-category").value;
  const lowCat = String(selectedCat || "").toLowerCase();
  const compatInput = document.getElementById("compatible-models");
  const companyInput = document.getElementById("folder-company");
  const boxInput = document.getElementById("box-serial");
  const isFolder = lowCat.includes("folder") || lowCat.includes("display");
  const isMobile = lowCat.includes("mobile") || lowCat.includes("phone");

  if (isFolder) {
    compatInput.classList.remove("hidden");
    if (companyInput) companyInput.classList.remove("hidden");
    const nameVal = document.getElementById("item-name")?.value || "";
    if (!mcCompatManuallyEdited && nameVal.trim()) {
      compatInput.value = mcDeriveCompatibleModels(nameVal);
    }
  } else {
    compatInput.classList.add("hidden");
    compatInput.value = "";
    if (companyInput) {
      companyInput.classList.add("hidden");
      companyInput.value = "";
    }
    mcCompatManuallyEdited = false;
  }

  // Keep Item Name placeholder matched to the selected category
  const nameInput = document.getElementById("item-name");
  const isPartsScope = window.mcActiveStockSectionScope === "parts";
  if (nameInput) {
    nameInput.required = !isPartsScope;
    nameInput.placeholder = isMobile
      ? "Phone model (e.g., Vivo Y20, Redmi 12)"
      : isFolder
      ? "Folder name (e.g., Vivo Y20 Folder)"
      : isPartsScope
      ? "Specific name (optional — auto-fills)"
      : "Part / accessory name (e.g., Battery, Back Panel)";
  }

  // Ask Box # ONLY ONCE — show for everything except Mobile Phones
  if (!isMobile) {
    boxInput.classList.remove("hidden");
  } else {
    boxInput.classList.add("hidden");
    boxInput.value = "";
  }

  // Optional Saler Name toggle (Choose / + New) + auto-fill mobile # for Mobile Phones only
  const mobileSalerWrap = document.getElementById("mobile-saler-wrap");
  if (mobileSalerWrap) {
    if (isMobile) {
      mobileSalerWrap.classList.remove("hidden");
      mobileSalerWrap.style.display = "flex";
      mcSetupMobileSalerField();
    } else {
      mobileSalerWrap.classList.add("hidden");
      mobileSalerWrap.style.display = "none";
      const sInp = document.getElementById("mobile-saler");
      const sPhone = document.getElementById("mobile-saler-phone");
      const sSel = document.getElementById("mobile-saler-select");
      if (sInp) sInp.value = "";
      if (sPhone) sPhone.value = "";
      if (sSel) sSel.value = "";
    }
  }
  const barcodeInp = document.getElementById("barcode");
  const barcode2Inp = document.getElementById("barcode-2");
  if (barcodeInp) barcodeInp.placeholder = isMobile ? "IMEI 1 (15 digits)" : "IMEI / Barcode";
  if (barcode2Inp) {
    if (isMobile) {
      barcode2Inp.classList.remove("hidden");
    } else {
      barcode2Inp.classList.add("hidden");
      barcode2Inp.value = "";
    }
  }
  if (typeof updateSearchSuggestions === "function") updateSearchSuggestions();
}

let mcMobileSalerMode = "saved"; // "saved" | "new"
let mcMobileSalerBound = false;

function mcGetMobileSalersList() {
  return typeof window.mcGetSectionSalers === "function"
    ? (window.mcGetSectionSalers("mobile", "saler") || [])
    : [];
}

function mcRefreshMobileSalerOptions(preselectName = "") {
  const salerSel = document.getElementById("mobile-saler-select");
  const salerList = document.getElementById("mobile-saler-list");
  const salers = mcGetMobileSalersList();
  if (salerList) {
    salerList.innerHTML = salers
      .map((s) => `<option value="${mcEscInv(s.name || "")}"></option>`)
      .join("");
  }
  if (salerSel) {
    salerSel.innerHTML = [
      `<option value="">${salers.length ? "-- Select Saler (optional) --" : "-- No salers added yet --"}</option>`,
      ...salers.map((s) => {
        const selected = preselectName && String(s.name || "").trim().toLowerCase() === preselectName.trim().toLowerCase();
        return `<option value="${mcEscInv(s.name || "")}" data-phone="${mcEscInv(s.phone || "")}" ${selected ? "selected" : ""}>${mcEscInv(s.name || "")}${s.phone ? ` (${mcEscInv(s.phone)})` : ""}</option>`;
      }),
      `<option value="__new__">+ Add New Saler...</option>`
    ].join("");
  }
}

function mcSetMobileSalerMode(nextMode, clearPhone = false) {
  mcMobileSalerMode = nextMode === "new" ? "new" : "saved";
  const savedBtn = document.getElementById("mobile-saler-mode-saved");
  const newBtn = document.getElementById("mobile-saler-mode-new");
  const salerSel = document.getElementById("mobile-saler-select");
  const salerInp = document.getElementById("mobile-saler");
  const phoneInp = document.getElementById("mobile-saler-phone");

  const isNew = mcMobileSalerMode === "new";
  if (savedBtn) {
    savedBtn.style.background = !isNew ? "#0f766e" : "transparent";
    savedBtn.style.color = !isNew ? "#fff" : "var(--muted)";
  }
  if (newBtn) {
    newBtn.style.background = isNew ? "#0f766e" : "transparent";
    newBtn.style.color = isNew ? "#fff" : "var(--muted)";
  }
  if (salerSel) salerSel.classList.toggle("hidden", isNew);
  if (salerInp) {
    salerInp.classList.toggle("hidden", !isNew);
    if (!isNew) salerInp.value = "";
  }
  if (clearPhone && phoneInp) phoneInp.value = "";
}

function mcSetupMobileSalerField() {
  const salerSel = document.getElementById("mobile-saler-select");
  const salerInp = document.getElementById("mobile-saler");
  const phoneInp = document.getElementById("mobile-saler-phone");
  const savedBtn = document.getElementById("mobile-saler-mode-saved");
  const newBtn = document.getElementById("mobile-saler-mode-new");

  mcRefreshMobileSalerOptions(salerSel && salerSel.value !== "__new__" ? salerSel.value : "");
  const hasSalers = mcGetMobileSalersList().length > 0;
  mcSetMobileSalerMode(hasSalers ? mcMobileSalerMode : "new", false);

  if (mcMobileSalerBound) return;
  mcMobileSalerBound = true;

  savedBtn?.addEventListener("click", () => {
    mcRefreshMobileSalerOptions("");
    mcSetMobileSalerMode("saved", true);
    if (salerSel) salerSel.value = "";
  });
  newBtn?.addEventListener("click", () => {
    mcSetMobileSalerMode("new", true);
    salerInp?.focus();
  });

  salerSel?.addEventListener("change", () => {
    if (salerSel.value === "__new__") {
      mcSetMobileSalerMode("new", true);
      salerInp?.focus();
      return;
    }
    const chosen = mcGetMobileSalersList().find(
      (s) => String(s.name || "").trim().toLowerCase() === salerSel.value.trim().toLowerCase()
    );
    if (phoneInp) phoneInp.value = chosen?.phone || "";
  });

  salerInp?.addEventListener("input", () => {
    const typed = salerInp.value.trim().toLowerCase();
    if (!typed) {
      if (phoneInp) phoneInp.value = "";
      return;
    }
    const matched = mcGetMobileSalersList().find(
      (s) => String(s.name || "").trim().toLowerCase() === typed
    );
    if (matched && phoneInp) {
      phoneInp.value = matched.phone || "";
    }
  });
}
window.toggleCategoryFields = toggleCategoryFields;

// 5. UPDATE ITEM-NAME SEARCH SUGGESTIONS FOR RESTOCKING (SCOPED TO ACTIVE SECTION)
function updateSearchSuggestions() {
  existingItemsDatalist.innerHTML = "";
  const scope = window.mcActiveStockSectionScope || "all";

  inventory.forEach((item) => {
    if (scope !== "all" && typeof mcGetItemSectionBucket === "function") {
      if (mcGetItemSectionBucket(item) !== scope) return;
    }
    const option = document.createElement("option");
    const boxTag = item.box_serial ? ` | Box #${item.box_serial}` : "";
    option.value = `${item.name} (Stock: ${item.stock}${boxTag})`;
    existingItemsDatalist.appendChild(option);
  });
}

// 6. DRAW THE TABLE ON SCREEN
function mcEscInv(val) {
  return String(val == null ? "" : val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const MC_ICON_EDIT = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`;
const MC_ICON_TRASH = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`;

function mcGetItemSectionBucket(item) {
  const cat = String(item?.category || "").toLowerCase();
  const name = String(item?.name || "").toLowerCase();
  if (cat.includes("folder") || cat.includes("display") || /\b(folder|display|lcd|incell|oled|combo)\b/.test(name)) {
    return "folders";
  }
  if (cat.includes("mobile") || cat.includes("phone")) {
    return "mobile";
  }
  return "parts";
}
window.mcGetItemSectionBucket = mcGetItemSectionBucket;

function mcParseBoxQuery(raw) {
  const q = String(raw || "").trim().toLowerCase();
  if (!q) return { isBoxExplicit: false, isPlainNum: false, boxVal: "" };
  const explicit = q.match(/^(?:box\s*#?\s*|#|b\s*#?\s*)([a-z0-9\-]+)$/i);
  if (explicit) return { isBoxExplicit: true, isPlainNum: false, boxVal: explicit[1].toLowerCase() };
  if (/^\d{1,4}[a-z]?$/i.test(q)) return { isBoxExplicit: false, isPlainNum: true, boxVal: q };
  return { isBoxExplicit: false, isPlainNum: false, boxVal: "" };
}
window.mcParseBoxQuery = mcParseBoxQuery;

function mcHighlightMatch(rawText, rawQuery) {
  const safe = mcEscInv(rawText);
  const q = String(rawQuery || "").trim();
  if (!q || !safe) return safe;
  const boxInfo = mcParseBoxQuery(q);
  if (boxInfo.isBoxExplicit) return safe;
  const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  try {
    const rx = new RegExp(`(${escapedQ})`, "gi");
    return safe.replace(rx, `<mark class="mc-search-hit">$1</mark>`);
  } catch {
    return safe;
  }
}
window.mcHighlightMatch = mcHighlightMatch;

function mcOpenBoxPickerModal(sortedBoxes, scopedInventory) {
  document.getElementById("mc-box-picker-modal")?.remove();
  const dark = document.body.classList.contains("dark-mode");
  const activeBox = String(window.mcActiveFolderBoxFilter || "").trim().toLowerCase();
  const totalFolders = scopedInventory.length;
  const cardBg = dark ? "#111827" : "#ffffff";
  const fg = dark ? "#f8fafc" : "#0f172a";
  const muted = dark ? "#94a3b8" : "#64748b";
  const border = dark ? "#334155" : "#cbd5e1";

  const overlay = document.createElement("div");
  overlay.id = "mc-box-picker-modal";
  overlay.className = "mc-rep-overlay";
  overlay.innerHTML = `
    <div class="mc-rep-sheet mc-rep-sheet-tall" role="dialog" aria-modal="true" style="height:min(78dvh, 560px); background:${cardBg}; color:${fg}; border-color:${border};">
      <div class="mc-rep-list-header" style="border-bottom:1px solid ${border};">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div>
            <h3 style="margin:0; font-size:17px; font-weight:800;">Select Box #</h3>
            <div style="font-size:12px; color:${muted}; margin-top:2px;">Tap any box to view or add folders inside it</div>
          </div>
          <button type="button" class="mc-rep-x" data-close-bp="1" aria-label="Close" style="background:${dark ? "#1e293b" : "#f1f5f9"}; color:${fg}; border-color:${border};">✕</button>
        </div>
        <input id="mc-bp-search" type="text" placeholder="Type box number (e.g. 1, 2, 12)..."
          style="width:100%; margin-top:10px; padding:9px 12px; border-radius:10px; border:1px solid ${border}; background:${dark ? "#0f172a" : "#f8fafc"}; color:${fg}; font-size:13.5px; box-sizing:border-box;" />
      </div>
      <div id="mc-bp-body" class="mc-rep-list-body">
        <div class="mc-box-grid" id="mc-bp-grid"></div>
      </div>
      <div class="mc-rep-actions" style="background:${cardBg};">
        <button type="button" id="mc-bp-add-new-box" class="mc-rep-btn-pri" style="background:#0f766e;">+ Add Folder / Empty Box Card</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target.closest("[data-close-bp]")) close();
  });

  const renderGrid = (q = "") => {
    const grid = document.getElementById("mc-bp-grid");
    if (!grid) return;
    const ql = q.trim().toLowerCase().replace(/^box\s*#?\s*|#/i, "");
    const list = ql ? sortedBoxes.filter(([name]) => name.toLowerCase().includes(ql)) : sortedBoxes;
    const tiles = [];
    if (!ql) {
      tiles.push(`
        <button type="button" class="mc-box-tile ${!activeBox ? "active" : ""}" data-pick-box="">
          <strong>All Boxes</strong>
          <span>${totalFolders} folder${totalFolders === 1 ? "" : "s"}</span>
        </button>
      `);
    }
    list.forEach(([boxName, info]) => {
      const act = activeBox === boxName.toLowerCase();
      const emptyTxt = info.empty > 0 ? ` · ${info.empty} empty` : "";
      tiles.push(`
        <button type="button" class="mc-box-tile ${act ? "active" : ""}" data-pick-box="${mcEscInv(boxName)}">
          <strong>Box #${mcEscInv(boxName)}</strong>
          <span>${info.count} card${info.count === 1 ? "" : "s"}${emptyTxt}</span>
        </button>
      `);
    });
    if (ql && tiles.length === 0) {
      grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:24px 10px; color:${muted}; font-size:13px;">No Box #${mcEscInv(ql)} yet. Tap below to add it!</div>`;
    } else {
      grid.innerHTML = tiles.join("");
    }
    grid.querySelectorAll("[data-pick-box]").forEach((btn) => {
      btn.onclick = () => {
        window.mcActiveFolderBoxFilter = btn.dataset.pickBox || "";
        close();
        renderTable();
      };
    });
  };

  renderGrid("");
  document.getElementById("mc-bp-search").addEventListener("input", (e) => renderGrid(e.target.value));
  document.getElementById("mc-bp-add-new-box").onclick = () => {
    const typed = (document.getElementById("mc-bp-search").value || "").trim().replace(/^box\s*#?\s*|#/i, "");
    close();
    if (typeof window.mcOpenShopFolderQuickAddModal === "function") {
      window.mcOpenShopFolderQuickAddModal(typed || window.mcActiveFolderBoxFilter || "");
    }
  };
}
window.mcOpenBoxPickerModal = mcOpenBoxPickerModal;

const MC_FOLDER_BRAND_PATTERNS = [
  ["Vivo", /\b(vivo|iqoo)\b/i],
  ["Samsung", /\b(samsung|galaxy)\b/i],
  ["Oppo", /\b(oppo)\b/i],
  ["Realme", /\b(realme|narzo)\b/i],
  ["Mi / Redmi", /\b(redmi|xiaomi|mi\s*\d|mi\s*a\d|mi\s*note)\b/i],
  ["OnePlus", /\b(oneplus|one\s*plus|nord)\b/i],
  ["iPhone", /\b(iphone|apple)\b/i],
  ["Poco", /\b(poco)\b/i],
  ["Motorola", /\b(motorola|moto\b)/i],
  ["Infinix", /\b(infinix)\b/i],
  ["Tecno", /\b(tecno|camon|spark)\b/i],
  ["Nokia", /\b(nokia)\b/i],
  ["Nothing", /\b(nothing|cmf)\b/i],
  ["Google Pixel", /\b(pixel)\b/i],
  ["Itel", /\b(itel)\b/i],
  ["Lava", /\b(lava)\b/i],
  ["Micromax", /\b(micromax)\b/i]
];

function mcDetectFolderCompany(item) {
  const meta = typeof mcGetItemMeta === "function" ? mcGetItemMeta(item) : {};
  if (meta && meta.company && String(meta.company).trim()) {
    const c = String(meta.company).trim();
    const low = c.toLowerCase();
    if (low === "mi" || low === "redmi" || low === "xiaomi" || low === "mi/redmi") return "Mi / Redmi";
    if (low === "infinix/tecno") return "Infinix";
    return c;
  }
  const text = `${item?.name || ""} ${item?.compatible_models || ""}`;
  for (const [label, re] of MC_FOLDER_BRAND_PATTERNS) {
    if (re.test(text)) return label;
  }
  return "";
}

function mcRenderFolderBoxFilterBar(scopedInventory, sectionScope) {
  const controls = document.querySelector("#view-inventory .mc-inventory-card .table-controls");
  if (!controls || !controls.parentNode) return;
  let wrap = document.getElementById("mc-folder-box-bar-wrap");
  if (sectionScope !== "folders") {
    if (wrap) wrap.style.display = "none";
    window.mcActiveFolderBoxFilter = "";
    window.mcActiveFolderCompanyFilter = "";
    return;
  }
  const counts = new Map();
  const compCounts = new Map();
  scopedInventory.forEach((item) => {
    const b = String(item.box_serial || "").trim();
    if (b) {
      const cur = counts.get(b) || { count: 0, empty: 0 };
      cur.count += 1;
      if (Number(item.stock || 0) === 0) cur.empty += 1;
      counts.set(b, cur);
    }
    const comp = mcDetectFolderCompany(item);
    if (comp) {
      compCounts.set(comp, (compCounts.get(comp) || 0) + 1);
    }
  });
  if (counts.size === 0 && compCounts.size === 0) {
    if (wrap) wrap.style.display = "none";
    return;
  }
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = "mc-folder-box-bar-wrap";
    controls.parentNode.insertBefore(wrap, controls.nextSibling);
  }
  wrap.style.display = "block";
  const activeBox = String(window.mcActiveFolderBoxFilter || "").trim();
  const activeLow = activeBox.toLowerCase();
  const activeComp = String(window.mcActiveFolderCompanyFilter || "").trim();
  const sorted = Array.from(counts.entries()).sort((a, b) => {
    const na = parseFloat(a[0]);
    const nb = parseFloat(b[0]);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return a[0].localeCompare(b[0]);
  });
  const sortedCompanies = Array.from(compCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const activeInfo = activeBox ? sorted.find(([n]) => n.toLowerCase() === activeLow)?.[1] : null;
  const pickerLabel = activeBox
    ? `Box #${mcEscInv(activeBox)}${activeInfo ? ` (${activeInfo.count})` : ""}`
    : `All Boxes (${sorted.length})`;

  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const selBg = dark ? "#0f172a" : "#ffffff";
  const selBorder = activeComp ? "#0f766e" : (dark ? "#334155" : "#cbd5e1");

  wrap.innerHTML = `
    <div class="mc-box-picker-row" style="gap:6px;">
      <select id="mc-folder-company-select" aria-label="Filter by company"
        style="flex:1; min-width:0; min-height:40px; padding:0 10px; border-radius:11px; border:1.5px solid ${selBorder}; background:${selBg}; color:inherit; font-size:12.5px; font-weight:700; cursor:pointer;">
        <option value="">All Companies (${sortedCompanies.length})</option>
        ${sortedCompanies
          .map(([cName, cnt]) => {
            const sel = activeComp.toLowerCase() === cName.toLowerCase() ? "selected" : "";
            return `<option value="${mcEscInv(cName)}" ${sel}>${mcEscInv(cName)} (${cnt})</option>`;
          })
          .join("")}
      </select>
      ${
        sorted.length > 0
          ? `<button type="button" id="mc-box-picker-trigger" class="mc-box-picker-btn" style="flex:1; min-width:0;">
               <span style="overflow:hidden; text-overflow:ellipsis;">${pickerLabel}</span>
               <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="flex-shrink:0;"><polyline points="6 9 12 15 18 9"/></svg>
             </button>`
          : ""
      }
      ${
        activeBox
          ? `<button type="button" id="mc-box-clear-cur" class="mc-box-clear-btn" aria-label="Show all boxes">✕</button>`
          : ""
      }
    </div>
    ${
      activeBox
        ? `<div style="margin-top:6px; display:flex; justify-content:flex-end;">
             <button type="button" id="mc-box-add-in-cur" class="mc-box-add-in-btn">+ Add in Box #${mcEscInv(activeBox)}</button>
           </div>`
        : ""
    }
    ${
      sorted.length > 0 && sorted.length <= 8
        ? `<div class="mc-box-filter-bar" id="mc-folder-box-bar">
             <button type="button" class="mc-box-chip ${!activeLow ? "active" : ""}" data-box="">All</button>
             ${sorted
               .map(([boxName, info]) => {
                 const act = activeLow === boxName.toLowerCase();
                 return `<button type="button" class="mc-box-chip ${act ? "active" : ""}" data-box="${mcEscInv(boxName)}">#${mcEscInv(boxName)}<span class="mc-box-chip-count">(${info.count})</span></button>`;
               })
               .join("")}
           </div>`
        : ""
    }
  `;

  document.getElementById("mc-folder-company-select")?.addEventListener("change", (e) => {
    window.mcActiveFolderCompanyFilter = e.target.value || "";
    renderTable();
  });
  document.getElementById("mc-box-picker-trigger")?.addEventListener("click", () => mcOpenBoxPickerModal(sorted, scopedInventory));
  document.getElementById("mc-box-clear-cur")?.addEventListener("click", () => {
    window.mcActiveFolderBoxFilter = "";
    renderTable();
  });
  document.getElementById("mc-box-add-in-cur")?.addEventListener("click", () => {
    if (typeof window.mcOpenShopFolderQuickAddModal === "function") {
      window.mcOpenShopFolderQuickAddModal(activeBox);
    }
  });
  wrap.querySelectorAll(".mc-box-chip").forEach((btn) => {
    btn.onclick = () => {
      const picked = btn.dataset.box || "";
      window.mcActiveFolderBoxFilter = picked && picked.toLowerCase() === activeLow ? "" : picked;
      renderTable();
    };
  });
}

function renderTable() {
  window.inventory = inventory;
  inventoryList.innerHTML = "";
  const rawSearchQuery = (document.getElementById("table-search")?.value || "").trim();
  const searchQuery = rawSearchQuery.toLowerCase();
  const boxInfo = mcParseBoxQuery(rawSearchQuery);
  const sectionScope = window.mcActiveStockSectionScope || "all";
  const ringCat = String(window.mcActiveStockCatFilter || "ALL");
  const ringSub = String(window.mcActiveStockSubFilter || "").toLowerCase().trim();

  const normalizeBucket =
    typeof window.mcNormalizeStockCategoryBucket === "function"
      ? window.mcNormalizeStockCategoryBucket
      : (raw) => String(raw || "").trim().toLowerCase();

  let scopedInventory = inventory;
  if (sectionScope && sectionScope !== "all") {
    scopedInventory = scopedInventory.filter((item) => mcGetItemSectionBucket(item) === sectionScope);
  }

  mcRenderFolderBoxFilterBar(scopedInventory, sectionScope);
  const activeBoxChip = sectionScope === "folders" ? String(window.mcActiveFolderBoxFilter || "").trim().toLowerCase() : "";
  const activeCompChip = sectionScope === "folders" ? String(window.mcActiveFolderCompanyFilter || "").trim().toLowerCase() : "";

  function mcIsEmptyBoxPlaceholder(it) {
    if (Number(it?.stock || 0) > 0) return false;
    const isFolder = mcGetItemSectionBucket(it) === "folders";
    const hasEmptyName = /\bempty\s*box\b/i.test(String(it?.name || ""));
    return isFolder || hasEmptyName;
  }

  const lowStockItems = scopedInventory.filter(
    (item) => Number(item.stock) <= Number(item.min_limit) && !mcIsEmptyBoxPlaceholder(item)
  );
  let itemsToDisplay = currentFilter === "delhi" ? lowStockItems : scopedInventory;

  if (ringCat && ringCat !== "ALL" && ringCat !== "all") {
    const targetBucket = normalizeBucket(ringCat);
    itemsToDisplay = itemsToDisplay.filter((item) => {
      const itemBucket = normalizeBucket(item.category || "Accessories");
      const rawCatLow = String(item.category || "").toLowerCase();
      return itemBucket === targetBucket || rawCatLow === ringCat.toLowerCase();
    });
  } else if (currentCategory !== "all") {
    const targetBucket = normalizeBucket(currentCategory);
    itemsToDisplay = itemsToDisplay.filter((item) => {
      const itemBucket = normalizeBucket(item.category || "Accessories");
      return (item.category || "Accessories") === currentCategory || itemBucket === targetBucket;
    });
  }

  if (ringSub) {
    itemsToDisplay = itemsToDisplay.filter((item) => {
      const blob = `${item.name || ""} ${item.category || ""} ${item.compatible_models || ""}`.toLowerCase();
      return blob.includes(ringSub);
    });
  }

  if (activeCompChip) {
    itemsToDisplay = itemsToDisplay.filter(
      (item) => mcDetectFolderCompany(item).toLowerCase() === activeCompChip
    );
  }

  if (activeBoxChip) {
    itemsToDisplay = itemsToDisplay.filter(
      (item) => String(item.box_serial || "").trim().toLowerCase() === activeBoxChip
    );
  }

  if (searchQuery) {
    if (boxInfo.isBoxExplicit) {
      itemsToDisplay = itemsToDisplay.filter(
        (item) => String(item.box_serial || "").trim().toLowerCase() === boxInfo.boxVal
      );
    } else if (boxInfo.isPlainNum) {
      const exactBoxMatches = itemsToDisplay.filter(
        (item) => String(item.box_serial || "").trim().toLowerCase() === boxInfo.boxVal
      );
      if (exactBoxMatches.length > 0 && sectionScope === "folders") {
        itemsToDisplay = exactBoxMatches;
      } else {
        const textMatches = itemsToDisplay.filter((item) => {
          const matchName = String(item.name || "").toLowerCase().includes(searchQuery);
          const matchModels = item.compatible_models && String(item.compatible_models).toLowerCase().includes(searchQuery);
          const matchBarcode = item.barcode && String(item.barcode).toLowerCase().includes(searchQuery);
          return matchName || matchModels || matchBarcode;
        });
        const seen = new Set(exactBoxMatches.map((x) => x.id));
        itemsToDisplay = [...exactBoxMatches, ...textMatches.filter((x) => !seen.has(x.id))];
      }
    } else {
      itemsToDisplay = itemsToDisplay.filter((item) => {
        const matchName = String(item.name || "").toLowerCase().includes(searchQuery);
        const matchCat = String(item.category || "").toLowerCase().includes(searchQuery);
        const matchModels =
          item.compatible_models &&
          String(item.compatible_models).toLowerCase().includes(searchQuery);
        const matchBox =
          item.box_serial &&
          (`box #${item.box_serial}`.toLowerCase().includes(searchQuery) ||
            `box ${item.box_serial}`.toLowerCase().includes(searchQuery) ||
            String(item.box_serial).toLowerCase().includes(searchQuery));
        const matchBarcode =
          item.barcode && String(item.barcode).toLowerCase().includes(searchQuery);

        return matchName || matchCat || matchModels || matchBox || matchBarcode;
      });
    }
  }

  const delhiSummary = document.getElementById("delhi-summary");
  if (currentFilter === "delhi") {
    delhiSummary.classList.remove("hidden");
    document.getElementById("delhi-count").textContent = itemsToDisplay.length;

    const estCost = itemsToDisplay.reduce((total, item) => {
      const needed = Math.max(1, item.min_limit * 2 - item.stock);
      return total + needed * item.buy_price;
    }, 0);
    document.getElementById("delhi-budget").textContent = formatINR(estCost);
  } else {
    delhiSummary.classList.add("hidden");
  }

  // Mobile Phones Stock Summary Strip (In Stock · Stock Value · Sold ↗ — matching 2nd Hand style)
  mcRenderMobileSummaryBar(scopedInventory, sectionScope, currentFilter === "delhi");

  if (itemsToDisplay.length === 0) {
    const addLabel =
      sectionScope === "mobile"
        ? "+ Add First Mobile Phone"
        : sectionScope === "folders"
        ? "+ Add First Folder"
        : sectionScope === "parts"
        ? "+ Add First Part / Accessory"
        : "+ Add First Item";
    const emptyMsg =
      sectionScope === "mobile"
        ? "No mobile phones in stock yet."
        : sectionScope === "folders"
        ? (boxInfo.isBoxExplicit || activeBoxChip ? `No folders found in Box #${mcEscInv(boxInfo.boxVal || activeBoxChip)}.` : "No folders in stock yet.")
        : "No matching items found.";
    const canAdd =
      typeof window.mcGetEffectivePermissions !== "function" ||
      window.mcGetEffectivePermissions().restock !== false;
    inventoryList.innerHTML = `<tr class="mc-inv-empty"><td colspan="7" style="text-align:center; padding:28px 14px; color:var(--muted); font-size:13.5px;">
      <div style="margin-bottom:${canAdd ? "12px" : "0"};">${emptyMsg}</div>
      ${canAdd ? `<button type="button" id="mc-empty-add-first-btn" style="border:none; border-radius:10px; background:#0f766e; color:#fff; padding:10px 18px; font-size:13px; font-weight:700; cursor:pointer;">${addLabel}</button>` : ""}
    </td></tr>`;
    document.getElementById("mc-empty-add-first-btn")?.addEventListener("click", () => {
      if (typeof window.mcOpenSectionAddStock === "function") {
        window.mcOpenSectionAddStock(sectionScope === "all" ? "parts" : sectionScope);
      } else if (typeof window.switchIsolatedWorkspace === "function") {
        window.switchIsolatedWorkspace("restock");
      }
    });
    updateSearchSuggestions();
    return;
  }

  const isFiltering = Boolean(searchQuery || activeBoxChip || activeCompChip);
  const invTable = inventoryList.closest("table");
  if (invTable) {
    if (isFiltering) invTable.dataset.mcSearchActive = "1";
    else delete invTable.dataset.mcSearchActive;
  }

  itemsToDisplay.forEach((item) => {
    const stockNum = Number(item.stock || 0);
    const isEmpty = stockNum === 0;
    const isLow = stockNum <= Number(item.min_limit);
    const row = document.createElement("tr");
    row.className = isEmpty
      ? "mc-inv-row is-empty mc-clickable-stock-row"
      : isLow
      ? "mc-inv-row low-stock mc-clickable-stock-row"
      : "mc-inv-row in-stock mc-clickable-stock-row";
    row.dataset.itemId = String(item.id);
    row.dataset.category = String(item.category || "Accessories");
    row.dataset.section = mcGetItemSectionBucket(item);
    row.style.cursor = "pointer";

    const isFolderItem = mcGetItemSectionBucket(item) === "folders";
    const boxRaw = String(item.box_serial || "").trim();
    const isBoxHit = Boolean(
      boxRaw &&
      (
        (activeBoxChip && boxRaw.toLowerCase() === activeBoxChip) ||
        ((boxInfo.isBoxExplicit || boxInfo.isPlainNum) && boxRaw.toLowerCase() === boxInfo.boxVal)
      )
    );
    const boxText = boxRaw ? `Box #${mcEscInv(boxRaw)}` : "";
    const boxDisplay = boxText
      ? `<span class="${isFolderItem ? "mc-box-highlight" : "box-meta"}${isBoxHit ? " mc-box-hit" : ""}">${boxText}</span>`
      : `<span class="box-empty">—</span>`;

    const itemMeta = isFolderItem ? mcGetItemMeta(item) : {};
    const companyText = itemMeta.company ? String(itemMeta.company).trim() : "";
    const showCategoryText =
      item.category &&
      String(item.category).toLowerCase() !== "other" &&
      !(sectionScope === "folders" && isFolderItem);

    const isMobileItem = mcGetItemSectionBucket(item) === "mobile";
    const salerInfo = isMobileItem && typeof window.getItemSalerInfo === "function"
      ? window.getItemSalerInfo(item.name)
      : null;
    const salerLabel = salerInfo && salerInfo.saler ? String(salerInfo.saler).trim() : "";

    const pendingRepQty =
      typeof window.mcGetPendingReplacementCountForItem === "function"
        ? window.mcGetPendingReplacementCountForItem(item)
        : 0;
    const metaParts = [];
    if (companyText) metaParts.push(`<strong>${mcEscInv(companyText)}</strong>`);
    if (boxText) metaParts.push(isFolderItem ? `<span class="mc-box-highlight mc-box-highlight-sm${isBoxHit ? " mc-box-hit" : ""}">${boxText}</span>` : boxText);
    if (showCategoryText) metaParts.push(mcEscInv(item.category));
    if (isEmpty) metaParts.push(`<span class="mc-meta-empty">Empty</span>`);
    else if (isLow) metaParts.push(`<span class="mc-meta-low">Low</span>`);
    if (pendingRepQty > 0) metaParts.push(`<span class="mc-meta-rep">Rep: ${pendingRepQty}</span>`);
    const salerLineHtml = isMobileItem
      ? `<div class="mc-mobile-saler-line" style="font-size:11.5px; font-weight:700; color:${salerLabel ? "#0f766e" : "var(--muted)"}; margin-top:2px;">Saler: ${salerLabel ? mcEscInv(salerLabel) : "Not added"}</div>`
      : "";
    const mobileMetaLine = (metaParts.length
      ? `<div class="mc-mobile-meta">${metaParts.join(`<span class="mc-meta-sep"> · </span>`)}</div>`
      : "") + salerLineHtml;

    const categoryDesktop = showCategoryText
      ? `<span class="cat-meta">${companyText ? `${mcEscInv(companyText)} · ` : ""}${mcEscInv(item.category)}</span>`
      : companyText
      ? `<span class="cat-meta">${mcEscInv(companyText)}</span>`
      : "";

    const highlightQuery = boxInfo.isPlainNum && isBoxHit ? "" : rawSearchQuery;
    const itemNameHtml = highlightQuery ? mcHighlightMatch(item.name, highlightQuery) : mcEscInv(item.name);
    const compatDisplay =
      isFolderItem && item.compatible_models
        ? `<div class="compat-list${highlightQuery ? " is-searching" : ""}">Fits: ${highlightQuery ? mcHighlightMatch(item.compatible_models, highlightQuery) : mcEscInv(item.compatible_models)}</div>`
        : "";

    // Show "—" cleanly when optional Buy/Sell prices were left blank
    const hasPrices = Number(item.buy_price) > 0 || Number(item.sell_price) > 0;
    const buySpan = item.buy_price > 0
      ? `<span class="mc-cost-sensitive">${formatINR(item.buy_price)}</span>`
      : "—";
    const sellSpan = item.sell_price > 0 ? formatINR(item.sell_price) : "—";
    const priceDisplay = hasPrices
      ? `${buySpan}<span class="mc-price-sep"> / </span>${sellSpan}`
      : `<span style="color:var(--muted);">No price</span>`;

    row.innerHTML = `
      <td class="mc-col-box">${boxDisplay}</td>
      <td class="mc-col-item">
        <div class="mc-item-title-line">
          <strong class="mc-item-name">${itemNameHtml}</strong>${categoryDesktop}
        </div>
        ${mobileMetaLine}
        ${compatDisplay}
      </td>
      <td class="mc-col-stock">
        <span class="mc-stock-num ${isEmpty ? "is-empty" : isLow ? "is-low" : "is-ok"}">${stockNum}</span>
        <span class="mc-stock-unit">${isEmpty ? "empty" : "pcs"}</span>
      </td>
      <td class="mc-col-limit">
        <div class="limit-control">
          <span class="mc-limit-lbl">Min</span>
          <button type="button" class="limit-btn" onclick="changeLimit(${item.id}, -1)" aria-label="Decrease alert limit">−</button>
          <span class="mc-limit-val">${Number(item.min_limit)}</span>
          <button type="button" class="limit-btn" onclick="changeLimit(${item.id}, 1)" aria-label="Increase alert limit">+</button>
        </div>
      </td>
      <td class="mc-col-price">${priceDisplay}</td>
      <td class="mc-col-status">
        <span class="mc-status-text ${isEmpty ? "is-empty" : isLow ? "is-low" : "is-ok"}">
          ${isEmpty ? "Empty Box" : isLow ? "Buy in Delhi" : "In stock"}
        </span>
      </td>
      <td class="mc-col-actions">
        <div class="action-group">
          <button type="button" class="mc-rep-row-btn ${pendingRepQty > 0 ? "has-rep" : ""}" onclick="event.stopPropagation(); mcOpenMarkReplacementModal(${item.id})" title="${pendingRepQty > 0 ? `${pendingRepQty} marked for replacement` : "Mark damaged for Delhi replacement"}" aria-label="Mark ${mcEscInv(item.name)} for replacement">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
          </button>
          <button type="button" class="edit-btn" onclick="editItem(${item.id})" title="Edit item" aria-label="Edit ${mcEscInv(item.name)}">${MC_ICON_EDIT}</button>
          <button type="button" class="delete-btn" onclick="deleteItem(${item.id})" title="Remove item" aria-label="Remove ${mcEscInv(item.name)}">${MC_ICON_TRASH}</button>
        </div>
      </td>
    `;

    row.addEventListener("click", (ev) => {
      if (ev.target.closest("button, a, input, select, .action-group, .limit-control")) return;
      const isMobileRow = mcGetItemSectionBucket(item) === "mobile";
      if (isMobileRow) {
        mcOpenMobileDetailsModal(item);
        return;
      }
      if (typeof window.mcCanOpenSellPopup === "function" && !window.mcCanOpenSellPopup()) return;
      if (typeof window.mcOpenItemSellSheet === "function") {
        window.mcOpenItemSellSheet(item.id);
      }
    });

    inventoryList.appendChild(row);
  });

  if (typeof window.decorateInventoryRowsWithSaler === "function") {
    try {
      window.decorateInventoryRowsWithSaler();
    } catch {}
  }

  updateSearchSuggestions();
  if (typeof window.mcRefreshReplacementIndicators === "function") {
    try {
      window.mcRefreshReplacementIndicators();
    } catch {}
  }
}

// 7. SAVE A BRAND NEW ITEM / FOLDER TO SUPABASE (Default limit 5, Optional prices)
itemForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const pillCat = (document.getElementById("mc-restock-cat-sel")?.value || "").trim();
  const subCatVal = (document.getElementById("mc-restock-sub-sel")?.value || "").trim();
  const nativeCat = document.getElementById("item-category").value;
  const selectedCategory = pillCat || nativeCat;
  const isFolderCat = /folder|display/i.test(selectedCategory);
  const isMobileCat = /mobile|phone/i.test(selectedCategory);
  const isPartsScope = window.mcActiveStockSectionScope === "parts";
  const mobileSalerSelVal = (document.getElementById("mobile-saler-select")?.value || "").trim();
  const mobileSalerTxtVal = (document.getElementById("mobile-saler")?.value || "").trim();
  const mobileSalerVal = isMobileCat
    ? (mcMobileSalerMode === "new" ? mobileSalerTxtVal : (mobileSalerSelVal !== "__new__" ? mobileSalerSelVal : mobileSalerTxtVal))
    : "";
  const mobileSalerPhoneVal = isMobileCat
    ? (document.getElementById("mobile-saler-phone")?.value || "").trim()
    : "";
  const minLimitInput = document.getElementById("min-limit").value;
  const buyPriceInput = document.getElementById("buy-price").value;
  const sellPriceInput = document.getElementById("sell-price").value;
  const rawNameVal = document.getElementById("item-name").value.trim();
  const compatRaw = document.getElementById("compatible-models").value.trim();

  const companyVal = isFolderCat
    ? (document.getElementById("folder-company")?.value || "").trim()
    : (document.getElementById("parts-company")?.value || "").trim();

  if (isPartsScope && !companyVal) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Please choose or enter a Company / Brand first.");
    }
    document.getElementById("parts-company")?.focus();
    return;
  }

  const prettyCat = String(selectedCategory || "").replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  const itemNameVal =
    rawNameVal ||
    (isPartsScope
      ? [companyVal, prettyCat, subCatVal].filter(Boolean).join(" ")
      : "");

  if (!itemNameVal) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Please enter an item name.");
    }
    document.getElementById("item-name")?.focus();
    return;
  }

  const rawBar1 = (document.getElementById("barcode")?.value || "").trim();
  const rawBar2 = isMobileCat ? (document.getElementById("barcode-2")?.value || "").trim() : "";
  const combinedBarcode = isMobileCat
    ? ([rawBar1, rawBar2].filter(Boolean).join(" / ") || null)
    : (rawBar1 || null);

  const newItem = {
    name: itemNameVal,
    category: selectedCategory,
    box_serial: document.getElementById("box-serial").value.trim() || null,
    compatible_models: isFolderCat ? (compatRaw || mcDeriveCompatibleModels(itemNameVal) || null) : null,
    barcode: combinedBarcode,
    stock: Number(document.getElementById("stock-qty").value),
    min_limit: minLimitInput !== "" ? Number(minLimitInput) : 5,
    buy_price: buyPriceInput !== "" ? Number(buyPriceInput) : 0,
    sell_price: sellPriceInput !== "" ? Number(sellPriceInput) : 0
  };

  const { data: insertedRows, error } = await db.from("products").insert([newItem]).select();

  if (error) {
    alert("Error saving item: " + error.message);
    return;
  }

  if (companyVal && (isFolderCat || isPartsScope)) {
    const insertedId = Array.isArray(insertedRows) && insertedRows[0] ? insertedRows[0].id : null;
    mcSaveItemMeta(insertedId, newItem.name, { company: companyVal });
  }

  if (mobileSalerVal) {
    if (typeof window.recordItemSaler === "function") {
      window.recordItemSaler(newItem.name, mobileSalerVal, mobileSalerPhoneVal);
    }
    if (typeof window.mcGetSectionSalers === "function" && typeof window.mcAddSectionSaler === "function") {
      const existingSalers = window.mcGetSectionSalers("mobile", "saler") || [];
      const existingMatch = existingSalers.find(
        (s) => String(s.name || "").trim().toLowerCase() === mobileSalerVal.toLowerCase()
      );
      if (!existingMatch) {
        window.mcAddSectionSaler("mobile", { name: mobileSalerVal, phone: mobileSalerPhoneVal, role: "saler" });
      } else if (mobileSalerPhoneVal && !existingMatch.phone) {
        window.mcAddSectionSaler("mobile", { name: existingMatch.name, phone: mobileSalerPhoneVal, role: existingMatch.role || "saler" });
      }
    }
  }

  let autoBillNo = "";
  if (newItem.stock > 0 && typeof window.mcAutoCreateBillFromExternal === "function") {
    try {
      const billName =
        newItem.compatible_models && !newItem.name.toLowerCase().includes(String(newItem.compatible_models).toLowerCase())
          ? `${newItem.name} — ${newItem.compatible_models}`
          : newItem.name;
      const savedTx = await window.mcAutoCreateBillFromExternal({
        type: "purchase",
        partyName: mobileSalerVal || "Shop Stock Entry",
        partyPhone: mobileSalerPhoneVal || "",
        items: [{ name: billName, qty: newItem.stock, rate: newItem.buy_price }],
        totalAmount: newItem.stock * newItem.buy_price,
        paymentMethod: "Cash",
        notes: "Auto-created from Add New Item"
      });
      autoBillNo = savedTx?.billNumber || "";
    } catch {}
  }

  itemForm.reset();
  mcCompatManuallyEdited = false;
  mcMobileSalerMode = mcGetMobileSalersList().length > 0 ? "saved" : "new";
  document.getElementById("min-limit").value = "5";
  toggleCategoryFields();
  loadInventory();
  if (typeof window.mcShowToast === "function") {
    window.mcShowToast(
      autoBillNo
        ? `✅ Added "${newItem.name}" to Stock & created Bill ${autoBillNo}`
        : `✅ Added "${newItem.name}" to Stock`
    );
  }
});

// 8. RESTOCK EXISTING ITEM BY NAME
restockForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const rawInput = restockSearchInput.value.trim();
  const cleanName = rawInput.replace(/\s*\(Stock:.*\)$/i, "").toLowerCase();
  const qtyToAdd = Number(document.getElementById("restock-qty").value);

  const matchedItem = inventory.find(
    (item) => item.name.toLowerCase() === cleanName
  );

  if (!matchedItem) {
    alert("Item not found! Please pick a matching item name from the suggestions or add it as a New Item.");
    return;
  }

  await changeStock(matchedItem.id, qtyToAdd);

  let autoBillNo = "";
  if (qtyToAdd > 0 && typeof window.mcAutoCreateBillFromExternal === "function") {
    try {
      const unitRate = Number(matchedItem.buy_price || 0);
      const billName =
        matchedItem.compatible_models && !String(matchedItem.name || "").toLowerCase().includes(String(matchedItem.compatible_models).toLowerCase())
          ? `${matchedItem.name} — ${matchedItem.compatible_models}`
          : matchedItem.name;
      const savedTx = await window.mcAutoCreateBillFromExternal({
        type: "purchase",
        partyName: "Shop Stock Restock",
        items: [{ name: billName, qty: qtyToAdd, rate: unitRate }],
        totalAmount: qtyToAdd * unitRate,
        paymentMethod: "Cash",
        notes: "Auto-created from Stock Restock"
      });
      autoBillNo = savedTx?.billNumber || "";
    } catch {}
  }

  restockForm.reset();
  if (typeof window.mcShowToast === "function") {
    window.mcShowToast(
      autoBillNo
        ? `✅ Restocked +${qtyToAdd} "${matchedItem.name}" & created Bill ${autoBillNo}`
        : `✅ Restocked +${qtyToAdd} "${matchedItem.name}"`
    );
  }
});

// Sync Purchase Bill items into Stock: restock existing matches OR add brand-new items
window.mcSyncPurchaseItemsToStock = async function (billItems, partyName) {
  let restockedCount = 0;
  let addedCount = 0;
  let touchedLiveDb = false;

  for (const line of billItems || []) {
    const cleanName = String(line.name || "").trim();
    const qty = Math.max(1, Number(line.qty) || 1);
    const rate = Math.max(0, Number(line.rate) || 0);
    const cat = String(line.category || "Accessories").trim() || "Accessories";
    if (!cleanName) continue;

    const match = inventory.find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
    if (match) {
      const nextStock = Number(match.stock || 0) + qty;
      const nextBuy = rate > 0 ? rate : Number(match.buy_price || 0);
      if (match._isSample || Number(match.id) < 0) {
        match.stock = nextStock;
        if (rate > 0) match.buy_price = nextBuy;
      } else {
        const { error } = await db
          .from("products")
          .update({ stock: nextStock, buy_price: nextBuy })
          .eq("id", match.id);
        if (!error) {
          match.stock = nextStock;
          match.buy_price = nextBuy;
          touchedLiveDb = true;
        }
      }
      restockedCount++;
    } else {
      const newItem = {
        name: cleanName,
        category: cat,
        box_serial: null,
        compatible_models: null,
        barcode: null,
        stock: qty,
        min_limit: 5,
        buy_price: rate,
        sell_price: 0
      };
      const hasOnlySamples = inventory.length > 0 && inventory.every((it) => it._isSample || Number(it.id) < 0);
      let insertedToDb = false;
      if (!hasOnlySamples) {
        const { error } = await db.from("products").insert([newItem]);
        if (!error) {
          insertedToDb = true;
          touchedLiveDb = true;
        }
      }
      if (!insertedToDb) {
        inventory.push({
          id: -(Date.now() + Math.floor(Math.random() * 1000)),
          _isSample: true,
          ...newItem
        });
      }
      addedCount++;
    }

    if (partyName && typeof window.recordItemSaler === "function") {
      try {
        window.recordItemSaler(cleanName, partyName);
      } catch {}
    }
  }

  if (touchedLiveDb) {
    await loadInventory();
  } else {
    renderTable();
  }
  if (typeof window.decorateInventoryRowsWithSaler === "function") {
    try {
      window.decorateInventoryRowsWithSaler();
    } catch {}
  }

  return { restockedCount, addedCount };
};

window.mcSyncSaleItemsToStock = async function (billItems) {
  let deductedCount = 0;
  let touchedLiveDb = false;

  for (const line of billItems || []) {
    const cleanName = String(line.name || "").trim();
    const qty = Math.max(1, Number(line.qty) || 1);
    if (!cleanName) continue;

    const match = inventory.find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
    if (match && Number(match.stock || 0) > 0) {
      const nextStock = Math.max(0, Number(match.stock || 0) - qty);
      if (match._isSample || Number(match.id) < 0) {
        match.stock = nextStock;
      } else {
        const { error } = await db
          .from("products")
          .update({ stock: nextStock })
          .eq("id", match.id);
        if (!error) {
          match.stock = nextStock;
          touchedLiveDb = true;
        }
      }
      deductedCount++;
    }
  }

  if (touchedLiveDb) {
    await loadInventory();
  } else {
    renderTable();
  }

  return { deductedCount };
};

// 9. ADJUST STOCK IN SUPABASE (+1, -1, OR BULK RESTOCK)
async function changeStock(id, amount) {
  const item = inventory.find((product) => String(product.id) === String(id));
  if (!item) return;

  if (item.stock + amount < 0) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Out of stock! Add this to your Delhi list.", true);
    }
    return;
  }

  const prevStock = Number(item.stock);
  const newStock = prevStock + amount;
  item.stock = newStock;
  window.inventory = inventory;
  mcLastInventorySig = mcComputeInventorySig(inventory);
  mcMarkInFlight(id);
  mcPatchInventoryRowInPlace(item);

  if (item._isSample || Number(id) < 0) return;

  const { error } = await db
    .from("products")
    .update({ stock: newStock })
    .eq("id", id);

  if (error) {
    mcInFlightMutations.delete(String(id));
    item.stock = prevStock;
    mcLastInventorySig = mcComputeInventorySig(inventory);
    mcPatchInventoryRowInPlace(item);
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Error updating stock: " + error.message, true);
    }
    return;
  }
  setTimeout(() => mcInFlightMutations.delete(String(id)), 1500);
}

// Helper: update a single inventory row in-place with zero table reload / flicker
function mcPatchInventoryRowInPlace(item) {
  if (!item) return;
  const row = document.querySelector(`#inventory-list tr.mc-inv-row[data-item-id="${item.id}"]`);
  if (!row) return;
  const stockNum = Number(item.stock || 0);
  const isEmpty = stockNum === 0;
  const isLow = stockNum <= Number(item.min_limit);
  row.classList.toggle("is-empty", isEmpty);
  row.classList.toggle("low-stock", !isEmpty && isLow);
  row.classList.toggle("in-stock", !isEmpty && !isLow);

  const stockEl = row.querySelector(".mc-stock-num");
  if (stockEl) {
    stockEl.textContent = String(stockNum);
    stockEl.classList.toggle("is-empty", isEmpty);
    stockEl.classList.toggle("is-low", !isEmpty && isLow);
    stockEl.classList.toggle("is-ok", !isEmpty && !isLow);
  }
  const unitEl = row.querySelector(".mc-stock-unit");
  if (unitEl) unitEl.textContent = isEmpty ? "empty" : "pcs";

  const limitEl = row.querySelector(".mc-limit-val");
  if (limitEl) limitEl.textContent = String(Number(item.min_limit));

  const statusEl = row.querySelector(".mc-status-text");
  if (statusEl) {
    statusEl.classList.toggle("is-empty", isEmpty);
    statusEl.classList.toggle("is-low", !isEmpty && isLow);
    statusEl.classList.toggle("is-ok", !isEmpty && !isLow);
    statusEl.textContent = isEmpty ? "Empty Box" : isLow ? "Buy in Delhi" : "In stock";
  }

  const itemCell = row.querySelector(".mc-col-item");
  if (itemCell) {
    let metaEl = itemCell.querySelector(".mc-mobile-meta");
    const lowSpan = metaEl ? metaEl.querySelector(".mc-meta-low") : null;
    if (isLow && !lowSpan) {
      if (!metaEl) {
        metaEl = document.createElement("div");
        metaEl.className = "mc-mobile-meta";
        const titleLine = itemCell.querySelector(".mc-item-title-line");
        if (titleLine && titleLine.nextSibling) itemCell.insertBefore(metaEl, titleLine.nextSibling);
        else itemCell.appendChild(metaEl);
      }
      if (metaEl.innerHTML.trim()) {
        const sep = document.createElement("span");
        sep.className = "mc-meta-sep";
        sep.textContent = " · ";
        metaEl.appendChild(sep);
      }
      const badge = document.createElement("span");
      badge.className = "mc-meta-low";
      badge.textContent = "Low stock";
      metaEl.appendChild(badge);
    } else if (!isLow && lowSpan) {
      const prev = lowSpan.previousSibling;
      if (prev && prev.nodeType === 1 && prev.classList?.contains("mc-meta-sep")) prev.remove();
      lowSpan.remove();
      if (metaEl && !metaEl.textContent.trim()) metaEl.remove();
    }
  }

  if (typeof updateDelhiSummaryOnly === "function") updateDelhiSummaryOnly();
  try {
    const delhiItems = inventory.filter((p) => {
      const stockNum = Number(p.stock);
      if (stockNum > Number(p.min_limit)) return false;
      if (stockNum <= 0 && (mcGetItemSectionBucket(p) === "folders" || /\bempty\s*box\b/i.test(String(p.name || "")))) {
        return false;
      }
      return true;
    });
    const dc = document.getElementById("delhi-count");
    if (dc) dc.textContent = String(delhiItems.length);
  } catch (_) {}
  try {
    const scope = window.mcActiveStockSectionScope || "all";
    if (scope === "mobile" && currentFilter !== "delhi") {
      mcRenderMobileSummaryBar(inventory.filter((p) => mcGetItemSectionBucket(p) === "mobile"), "mobile", false);
    }
  } catch (_) {}
}

// 10. ADJUST MINIMUM ALERT LIMIT IN SUPABASE (in-place, no full reload)
async function changeLimit(id, amount) {
  const item = inventory.find((product) => String(product.id) === String(id));
  if (!item) return;
  const prevLimit = Number(item.min_limit);
  if (prevLimit + amount < 0) return;

  const newLimit = prevLimit + amount;
  item.min_limit = newLimit;
  window.inventory = inventory;
  mcLastInventorySig = mcComputeInventorySig(inventory);
  mcMarkInFlight(id);
  mcPatchInventoryRowInPlace(item);

  if (item._isSample || Number(id) < 0) return;

  const { error } = await db
    .from("products")
    .update({ min_limit: newLimit })
    .eq("id", id);

  if (error) {
    mcInFlightMutations.delete(String(id));
    item.min_limit = prevLimit;
    mcLastInventorySig = mcComputeInventorySig(inventory);
    mcPatchInventoryRowInPlace(item);
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Error updating alert limit: " + error.message, true);
    }
    return;
  }
  setTimeout(() => mcInFlightMutations.delete(String(id)), 1500);
}

// 11. DELETE AN ITEM FROM SUPABASE
async function deleteItem(id) {
  if (typeof window.mcGetEffectivePermissions === "function" && window.mcGetEffectivePermissions().canDelete === false) {
    if (typeof window.mcShowToast === "function") window.mcShowToast("Only Shop Admin can delete items.", true);
    return;
  }
  const item = inventory.find((product) => String(product.id) === String(id));
  const itemLabel = item ? item.name : `item #${id}`;

  const confirmed =
    typeof window.mcConfirmAction === "function"
      ? await window.mcConfirmAction(`Are you sure you want to remove "${itemLabel}" from your shop inventory?`)
      : true;
  if (!confirmed) return;

  if (item?._isSample || Number(id) < 0) {
    inventory = inventory.filter((product) => String(product.id) !== String(id));
    renderTable();
    if (typeof window.mcShowToast === "function") window.mcShowToast(`Removed "${itemLabel}"`);
    return;
  }

  const { error } = await db.from("products").delete().eq("id", id);

  if (error) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Error deleting item: " + error.message, true);
    }
    return;
  }

  inventory = inventory.filter((product) => String(product.id) !== String(id));
  renderTable();
  if (typeof window.mcShowToast === "function") {
    window.mcShowToast(`Removed "${itemLabel}"`);
  }
  loadInventory();
}

// 12. EDIT AN EXISTING STOCK ITEM (CLEAN SHEET FOR MOBILE & DESKTOP)
function editItem(id) {
  const item = inventory.find((product) => String(product.id) === String(id));
  if (!item) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Could not find that item.", true);
    }
    return;
  }

  document.getElementById("mc-edit-item-overlay")?.remove();

  const defaultCats = ["Mobile Phones", "Folder", "Body Panel", "Battery", "Cables", "Headphones", "Accessories"];
  const safeItemCat = String(item.category || "").toLowerCase() === "other" ? "Accessories" : (item.category || "Accessories");
  const catOptions = Array.from(new Set([safeItemCat, ...defaultCats]));
  const existingMeta = mcGetItemMeta(item);
  const isFolderInit = /folder|display/i.test(safeItemCat);
  const isMobileInit = /mobile|phone/i.test(safeItemCat);
  const mobileSalers = mcGetMobileSalersList();
  const savedSalerInfo = typeof window.getItemSalerInfo === "function" ? window.getItemSalerInfo(item.name) : null;
  const savedSalerName = savedSalerInfo?.saler || "";
  const matchedSavedSaler = savedSalerName
    ? mobileSalers.find((s) => String(s.name || "").trim().toLowerCase() === savedSalerName.trim().toLowerCase())
    : null;
  const savedSalerPhone = savedSalerInfo?.phone || matchedSavedSaler?.phone || "";
  const isSavedInList = Boolean(matchedSavedSaler);
  const eiStartNewMode = Boolean((savedSalerName && !isSavedInList) || mobileSalers.length === 0);

  const overlay = document.createElement("div");
  overlay.id = "mc-edit-item-overlay";
  overlay.className = "mc-sheet-overlay";
  overlay.innerHTML = `
    <div class="mc-sheet-card" role="dialog" aria-modal="true" aria-labelledby="mc-edit-item-title">
      <div class="mc-sheet-head">
        <div>
          <h3 id="mc-edit-item-title" class="mc-sheet-title">Edit item</h3>
          <p class="mc-sheet-sub">${isMobileInit ? "Update phone details, saler, or prices." : "Update stock count, prices, or box number."}</p>
        </div>
        <button type="button" class="mc-sheet-close" data-edit-close="1" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <form id="mc-edit-item-form" class="mc-sheet-form">
        <div class="mc-field">
          <label for="mc-ei-name">Item name</label>
          <input id="mc-ei-name" type="text" required value="${mcEscInv(item.name)}" />
        </div>

        <div class="mc-field-row">
          <div class="mc-field">
            <label for="mc-ei-cat">Category</label>
            <select id="mc-ei-cat">
              ${catOptions.map((c) => `<option value="${mcEscInv(c)}" ${c === safeItemCat ? "selected" : ""}>${mcEscInv(c)}</option>`).join("")}
            </select>
          </div>
          <div class="mc-field">
            <label for="mc-ei-box">Box #</label>
            <input id="mc-ei-box" type="text" placeholder="Optional" value="${mcEscInv(item.box_serial || "")}" />
          </div>
        </div>

        <div class="mc-field" id="mc-ei-saler-wrap" style="display:${isMobileInit ? "flex" : "none"}; flex-direction:column; gap:7px;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <label for="mc-ei-saler-select" style="margin:0;">Saler (Bought From · Optional)</label>
            <div style="display:inline-flex; gap:4px; background:var(--toggle-bg, #e2e8f0); padding:3px; border-radius:9px;">
              <button type="button" id="mc-ei-saler-mode-saved" style="border:none; border-radius:7px; padding:3px 9px; font-size:11px; font-weight:800; cursor:pointer; background:${!eiStartNewMode ? "#0f766e" : "transparent"}; color:${!eiStartNewMode ? "#fff" : "var(--muted)"};">Choose</button>
              <button type="button" id="mc-ei-saler-mode-new" style="border:none; border-radius:7px; padding:3px 9px; font-size:11px; font-weight:800; cursor:pointer; background:${eiStartNewMode ? "#0f766e" : "transparent"}; color:${eiStartNewMode ? "#fff" : "var(--muted)"};">+ New</button>
            </div>
          </div>
          <select id="mc-ei-saler-select" class="${eiStartNewMode ? "hidden" : ""}">
            <option value="">${mobileSalers.length ? "-- Select Saler (optional) --" : "-- No salers added yet --"}</option>
            ${mobileSalers.map((s) => `<option value="${mcEscInv(s.name || "")}" ${isSavedInList && String(s.name || "").trim().toLowerCase() === savedSalerName.trim().toLowerCase() ? "selected" : ""}>${mcEscInv(s.name || "")}${s.phone ? ` (${mcEscInv(s.phone)})` : ""}</option>`).join("")}
            <option value="__new__">+ Add New Saler...</option>
          </select>
          <input id="mc-ei-saler-name" class="${eiStartNewMode ? "" : "hidden"}" type="text" list="mc-ei-saler-list" placeholder="Saler name (optional)" value="${mcEscInv(savedSalerName)}" autocomplete="off" />
          <datalist id="mc-ei-saler-list">${mobileSalers.map((s) => `<option value="${mcEscInv(s.name || "")}"></option>`).join("")}</datalist>
          <input id="mc-ei-saler-phone" type="tel" placeholder="Saler mobile # (auto-fills)" value="${mcEscInv(savedSalerPhone)}" autocomplete="off" />
        </div>

        <div class="mc-field" id="mc-ei-company-wrap" style="display:${isFolderInit ? "" : "none"};">
          <label for="mc-ei-company">Folder Company / Brand (optional)</label>
          <input id="mc-ei-company" type="text" list="folder-company-list" placeholder="e.g., Crown, GX, OG, Incell" value="${mcEscInv(existingMeta.company || "")}" />
        </div>

        <div class="mc-field-row">
          <div class="mc-field">
            <label for="mc-ei-stock">Current stock</label>
            <input id="mc-ei-stock" type="number" min="0" step="1" required value="${Number(item.stock ?? 0)}" />
          </div>
          <div class="mc-field">
            <label for="mc-ei-limit">Alert limit</label>
            <input id="mc-ei-limit" type="number" min="0" step="1" required value="${Number(item.min_limit ?? 5)}" />
          </div>
        </div>

        <div class="mc-field-row">
          <div class="mc-field">
            <label for="mc-ei-buy">Buy price (₹)</label>
            <input id="mc-ei-buy" type="number" min="0" step="1" placeholder="0" value="${Number(item.buy_price ?? 0) || ""}" />
          </div>
          <div class="mc-field">
            <label for="mc-ei-sell">Sell price (₹)</label>
            <input id="mc-ei-sell" type="number" min="0" step="1" placeholder="0" value="${Number(item.sell_price ?? 0) || ""}" />
          </div>
        </div>

        <div class="mc-field">
          <label for="mc-ei-compat">Compatible models (optional)</label>
          <input id="mc-ei-compat" type="text" placeholder="e.g., Y20, Y20i, Y12s" value="${mcEscInv(item.compatible_models || "")}" />
        </div>

        <div class="mc-field">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <label for="mc-ei-barcode" style="margin:0;">${isMobileInit ? "IMEI 1 (15 digits)" : "Barcode / IMEI (optional)"}</label>
            ${isMobileInit ? `<button type="button" onclick="window.mcShScanImeiPrompt && window.mcShScanImeiPrompt('mobile_edit')" style="border:none; border-radius:8px; background:#1d4ed8; color:#fff; padding:4px 10px; font-size:11.5px; font-weight:800; cursor:pointer;">📷 Scan IMEIs</button>` : ""}
          </div>
          <input id="mc-ei-barcode" type="text" placeholder="${isMobileInit ? "IMEI 1" : "Optional"}" value="${mcEscInv(String(item.barcode || "").split("/")[0]?.trim() || "")}" />
        </div>
        ${isMobileInit ? `
        <div class="mc-field">
          <label for="mc-ei-barcode-2">IMEI 2 (optional)</label>
          <input id="mc-ei-barcode-2" type="text" maxlength="15" inputmode="numeric" placeholder="Auto-fills on scan / optional" value="${mcEscInv(String(item.barcode || "").split("/")[1]?.trim() || "")}" />
        </div>` : ""}

        <div id="mc-ei-err" class="mc-sheet-err" style="display:none;"></div>

        <div class="mc-sheet-actions">
          <button type="button" class="mc-btn-secondary" data-edit-close="1">Cancel</button>
          <button type="submit" id="mc-ei-save" class="mc-btn-primary">Save changes</button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(overlay);

  const nameInput = document.getElementById("mc-ei-name");
  const errBox = document.getElementById("mc-ei-err");
  const saveBtn = document.getElementById("mc-ei-save");
  setTimeout(() => nameInput?.focus(), 40);

  let eiSalerMode = eiStartNewMode ? "new" : "saved";
  const eiSalerSel = document.getElementById("mc-ei-saler-select");
  const eiSalerInp = document.getElementById("mc-ei-saler-name");
  const eiSalerPhone = document.getElementById("mc-ei-saler-phone");
  const eiModeSavedBtn = document.getElementById("mc-ei-saler-mode-saved");
  const eiModeNewBtn = document.getElementById("mc-ei-saler-mode-new");

  function setEiSalerMode(nextMode, clearVals = false) {
    eiSalerMode = nextMode === "new" ? "new" : "saved";
    const isNew = eiSalerMode === "new";
    if (eiModeSavedBtn) {
      eiModeSavedBtn.style.background = !isNew ? "#0f766e" : "transparent";
      eiModeSavedBtn.style.color = !isNew ? "#fff" : "var(--muted)";
    }
    if (eiModeNewBtn) {
      eiModeNewBtn.style.background = isNew ? "#0f766e" : "transparent";
      eiModeNewBtn.style.color = isNew ? "#fff" : "var(--muted)";
    }
    eiSalerSel?.classList.toggle("hidden", isNew);
    eiSalerInp?.classList.toggle("hidden", !isNew);
    if (clearVals) {
      if (eiSalerSel) eiSalerSel.value = "";
      if (eiSalerInp) eiSalerInp.value = "";
      if (eiSalerPhone) eiSalerPhone.value = "";
    }
  }

  eiModeSavedBtn?.addEventListener("click", () => setEiSalerMode("saved", true));
  eiModeNewBtn?.addEventListener("click", () => {
    setEiSalerMode("new", true);
    eiSalerInp?.focus();
  });
  eiSalerSel?.addEventListener("change", () => {
    if (eiSalerSel.value === "__new__") {
      setEiSalerMode("new", true);
      eiSalerInp?.focus();
      return;
    }
    const found = mobileSalers.find(
      (s) => String(s.name || "").trim().toLowerCase() === eiSalerSel.value.trim().toLowerCase()
    );
    if (eiSalerPhone) eiSalerPhone.value = found?.phone || "";
  });
  eiSalerInp?.addEventListener("input", () => {
    const typed = eiSalerInp.value.trim().toLowerCase();
    if (!typed) {
      if (eiSalerPhone) eiSalerPhone.value = "";
      return;
    }
    const found = mobileSalers.find(
      (s) => String(s.name || "").trim().toLowerCase() === typed
    );
    if (found && eiSalerPhone) eiSalerPhone.value = found.phone || "";
  });

  const onEsc = (ev) => {
    if (ev.key === "Escape") closeModal();
  };
  const closeModal = () => {
    document.removeEventListener("keydown", onEsc);
    overlay.remove();
  };
  document.addEventListener("keydown", onEsc);

  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay || ev.target.closest("[data-edit-close]")) {
      closeModal();
    }
  });

  document.getElementById("mc-ei-cat")?.addEventListener("change", (ev) => {
    const compWrap = document.getElementById("mc-ei-company-wrap");
    if (compWrap) compWrap.style.display = /folder|display/i.test(ev.target.value) ? "" : "none";
    const sWrap = document.getElementById("mc-ei-saler-wrap");
    if (sWrap) sWrap.style.display = /mobile|phone/i.test(ev.target.value) ? "flex" : "none";
  });

  document.getElementById("mc-edit-item-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    errBox.style.display = "none";

    const nextName = nameInput.value.trim();
    if (!nextName) {
      errBox.textContent = "Please enter an item name.";
      errBox.style.display = "block";
      return;
    }

    const nextCat = document.getElementById("mc-ei-cat").value || "Accessories";
    const updated = {
      name: nextName,
      category: nextCat,
      box_serial: document.getElementById("mc-ei-box").value.trim() || null,
      stock: Math.max(0, Number(document.getElementById("mc-ei-stock").value || 0)),
      min_limit: Math.max(0, Number(document.getElementById("mc-ei-limit").value || 0)),
      buy_price: Math.max(0, Number(document.getElementById("mc-ei-buy").value || 0)),
      sell_price: Math.max(0, Number(document.getElementById("mc-ei-sell").value || 0)),
      compatible_models: document.getElementById("mc-ei-compat").value.trim() || null,
      barcode: (() => {
        const b1 = (document.getElementById("mc-ei-barcode")?.value || "").trim();
        const b2 = (document.getElementById("mc-ei-barcode-2")?.value || "").trim();
        return [b1, b2].filter(Boolean).join(" / ") || null;
      })()
    };

    const nextCompany = /folder|display/i.test(nextCat)
      ? (document.getElementById("mc-ei-company")?.value || "").trim()
      : "";
    if (/folder|display/i.test(nextCat)) {
      mcSaveItemMeta(id, nextName, { company: nextCompany });
    }

    const isMobileNext = /mobile|phone/i.test(nextCat);
    if (isMobileNext) {
      const nextSalerName = eiSalerMode === "new"
        ? (eiSalerInp?.value || "").trim()
        : ((eiSalerSel?.value || "").trim() !== "__new__" ? (eiSalerSel?.value || "").trim() : "");
      const nextSalerPhone = (eiSalerPhone?.value || "").trim();
      if (typeof window.recordItemSaler === "function") {
        window.recordItemSaler(nextName, nextSalerName, nextSalerPhone);
      }
      if (nextSalerName && typeof window.mcAddSectionSaler === "function") {
        const curList = mcGetMobileSalersList();
        const exists = curList.find(
          (s) => String(s.name || "").trim().toLowerCase() === nextSalerName.toLowerCase()
        );
        if (!exists) {
          window.mcAddSectionSaler("mobile", { name: nextSalerName, phone: nextSalerPhone, role: "saler" });
        } else if (nextSalerPhone && !exists.phone) {
          window.mcAddSectionSaler("mobile", { name: exists.name, phone: nextSalerPhone, role: exists.role || "saler" });
        }
      }
    }

    if (item._isSample || Number(id) < 0) {
      Object.assign(item, updated);
      renderTable();
      closeModal();
      if (typeof window.mcShowToast === "function") window.mcShowToast(`Updated "${nextName}"`);
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";

    const { error } = await db.from("products").update(updated).eq("id", id);
    if (error) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save changes";
      errBox.textContent = error.message || "Could not save changes.";
      errBox.style.display = "block";
      return;
    }

    Object.assign(item, updated);
    renderTable();
    closeModal();
    if (typeof window.mcShowToast === "function") window.mcShowToast(`Updated "${nextName}"`);
    loadInventory();
  });
}

window.editItem = editItem;
window.editProduct = editItem;
window.changeStock = changeStock;
window.changeLimit = changeLimit;
window.setCategoryFilter = setCategoryFilter;
window.renderTable = renderTable;
window.loadInventory = loadInventory;
window.mcSilentSyncInventory = mcSilentSyncInventory;
window.mcPatchInventoryRowInPlace = mcPatchInventoryRowInPlace;

// =========================================================
// MOBILE PHONES STOCK SUMMARY BAR, SOLD HISTORY & DETAILS POPUP
// =========================================================
function mcGetSoldNewMobileEntries(mobileInventory) {
  const mobileNames = new Set(
    (Array.isArray(mobileInventory) ? mobileInventory : []).map((it) =>
      String(it.name || "").trim().toLowerCase()
    )
  );
  let txList = [];
  try {
    const fb = window.mcFirebase?.getState?.();
    if (fb && Array.isArray(fb.transactions) && fb.transactions.length > 0) {
      txList = fb.transactions;
    }
  } catch (_) {}
  if (!txList.length) {
    try {
      const cached = JSON.parse(localStorage.getItem("mc_bills_transactions_cache_v1") || "[]");
      if (Array.isArray(cached)) txList = cached;
    } catch (_) {}
  }

  const entries = [];
  txList.forEach((tx) => {
    if (!tx || tx.type !== "sale") return;
    const items = Array.isArray(tx.items) ? tx.items : [];
    items.forEach((li) => {
      const nm = String(li?.name || "").trim();
      if (!nm || /\(2nd\s*hand\)/i.test(nm)) return;
      const low = nm.toLowerCase();
      const notesLow = String(tx.notes || "").toLowerCase();
      const isMatch =
        mobileNames.has(low) ||
        /\bimei\b/.test(notesLow) ||
        /\b(redmi|xiaomi|vivo|oppo|realme|samsung|oneplus|iphone|poco|iqoo|motorola|moto|infinix|tecno|nokia|pixel|nothing|narzo|nord)\b/i.test(nm) &&
        !/\b(folder|display|lcd|incell|oled|amoled|tft|combo|glass|cover|charger|cable|battery|earphone|headphone|neckband|buds|panel|jack|ic|speaker|mic)\b/i.test(nm);
      if (!isMatch) return;
      const qty = Math.max(1, Number(li?.qty) || 1);
      const rate = Number(li?.rate) || Number(tx.totalAmount) || 0;
      entries.push({
        id: `${tx.id || tx.billNumber}_${nm}`,
        itemName: nm,
        qty,
        rate,
        total: qty * rate,
        partyName: String(tx.partyName || "Customer").trim(),
        partyPhone: String(tx.partyPhone || "").trim(),
        txDate: String(tx.txDate || "").trim(),
        billNumber: String(tx.billNumber || "").trim(),
        paymentMethod: String(tx.paymentMethod || "").trim()
      });
    });
  });

  // Sort newest date first (supports dd/mm/yyyy)
  const toIso = (d) => {
    const m = String(d || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : String(d || "");
  };
  entries.sort((a, b) => toIso(b.txDate).localeCompare(toIso(a.txDate)));
  const totalSoldQty = entries.reduce((sum, e) => sum + e.qty, 0);
  return { entries, totalSoldQty };
}

function mcOpenSoldMobilesModal() {
  document.getElementById("mc-mob-sold-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const borderCol = dark ? "#1f2937" : "#e2e8f0";
  const subBg = dark ? "#0f172a" : "#f8fafc";
  const mutedCol = dark ? "#94a3b8" : "#64748b";
  const mobItems = inventory.filter((p) => mcGetItemSectionBucket(p) === "mobile");
  const { entries, totalSoldQty } = mcGetSoldNewMobileEntries(mobItems);
  const totalRev = entries.reduce((s, e) => s + Number(e.total || 0), 0);

  const modal = document.createElement("div");
  modal.id = "mc-mob-sold-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10110; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:12px;";
  modal.innerHTML = `
    <div style="max-width:520px; width:100%; max-height:86vh; display:flex; flex-direction:column; background:${dark ? "#111827" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border:1px solid ${borderCol}; border-radius:20px; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.38);">
      <div style="padding:15px 16px 12px; border-bottom:1px solid ${borderCol}; display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div>
          <h3 style="margin:0; font-size:17px; font-weight:800;">Sold Mobile Phones</h3>
          <div style="font-size:12px; color:${mutedCol}; margin-top:2px; font-variant-numeric:tabular-nums;">${totalSoldQty} sold · Total: <strong>${formatINR(totalRev)}</strong></div>
        </div>
        <button type="button" id="mc-mob-sold-close" style="border:1px solid ${borderCol}; width:34px; height:34px; border-radius:10px; background:${subBg}; color:inherit; font-weight:800; cursor:pointer;">✕</button>
      </div>
      <div style="padding:12px 16px 18px; overflow-y:auto; flex:1; display:flex; flex-direction:column; gap:8px;">
        ${
          entries.length
            ? entries.map((e) => `
              <div style="padding:10px 12px; border-radius:12px; border:1px solid ${borderCol}; background:${subBg}; display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                <div style="min-width:0;">
                  <div style="font-size:13.5px; font-weight:800; word-break:break-word;">${mcEscInv(e.itemName)}${e.qty > 1 ? ` × ${e.qty}` : ""}</div>
                  <div style="font-size:11.5px; color:${mutedCol}; margin-top:2px;">${mcEscInv(e.partyName)}${e.partyPhone ? ` · ${mcEscInv(e.partyPhone)}` : ""}</div>
                  <div style="font-size:10.5px; color:${mutedCol}; margin-top:2px;">${mcEscInv(e.txDate || "—")}${e.billNumber ? ` · ${mcEscInv(e.billNumber)}` : ""}${e.paymentMethod ? ` · ${mcEscInv(e.paymentMethod)}` : ""}</div>
                </div>
                <div style="font-size:13.5px; font-weight:800; color:#059669; flex-shrink:0; font-variant-numeric:tabular-nums;">${formatINR(e.total)}</div>
              </div>`).join("")
            : `<div style="text-align:center; padding:28px 12px; color:${mutedCol}; font-size:13px; font-weight:700;">No mobile phone sales recorded in Bills yet.</div>`
        }
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.remove(); });
  document.getElementById("mc-mob-sold-close")?.addEventListener("click", () => modal.remove());
}
window.mcOpenSoldMobilesModal = mcOpenSoldMobilesModal;

function mcRenderMobileSummaryBar(mobileScopedInventory, sectionScope, isDelhiMode) {
  let strip = document.getElementById("mc-mobile-stock-summary");
  const shouldShow = sectionScope === "mobile" && !isDelhiMode;
  if (!shouldShow) {
    if (strip) strip.classList.add("hidden");
    return;
  }
  const invCard = document.querySelector("#view-inventory .mc-inventory-card");
  if (!invCard) return;
  if (!strip) {
    strip = document.createElement("div");
    strip.id = "mc-mobile-stock-summary";
    const controls = invCard.querySelector(".table-controls");
    if (controls && controls.parentNode) controls.parentNode.insertBefore(strip, controls);
    else invCard.prepend(strip);
  }
  strip.classList.remove("hidden");
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const borderCol = dark ? "#1f2937" : "#e2e8f0";
  const subBg = dark ? "#0f172a" : "#f8fafc";
  const totalQty = (Array.isArray(mobileScopedInventory) ? mobileScopedInventory : [])
    .reduce((acc, it) => acc + Math.max(0, Number(it.stock) || 0), 0);
  const totalVal = (Array.isArray(mobileScopedInventory) ? mobileScopedInventory : [])
    .reduce((acc, it) => acc + Math.max(0, Number(it.stock) || 0) * Math.max(0, Number(it.buy_price) || 0), 0);
  const { totalSoldQty } = mcGetSoldNewMobileEntries(mobileScopedInventory);

  const daySummary = typeof window.mcGetDailyEarningsSummary === "function"
    ? window.mcGetDailyEarningsSummary()?.mobile
    : null;
  const todaySale = daySummary ? Number(daySummary.total) || 0 : 0;
  const todayCount = daySummary ? Number(daySummary.count) || 0 : 0;
  const todayProfit = daySummary ? Number(daySummary.profit) || 0 : 0;
  const canSeeCost = typeof window.mcGetEffectivePermissions === "function"
    ? window.mcGetEffectivePermissions().viewCostPrice !== false
    : true;

  strip.style.cssText = "display:flex; flex-direction:column; gap:7px; margin:8px 0 10px; font-variant-numeric:tabular-nums;";
  strip.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:7px;">
      <div style="padding:8px 9px; border-radius:11px; background:${subBg}; border:1px solid ${borderCol}; text-align:center;">
        <div style="font-size:10px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"}; text-transform:uppercase;">In Stock</div>
        <div style="font-size:14.5px; font-weight:800; color:#059669; margin-top:1px;">${totalQty} pcs</div>
      </div>
      <div class="mc-cost-sensitive" style="padding:8px 9px; border-radius:11px; background:${subBg}; border:1px solid ${borderCol}; text-align:center;">
        <div style="font-size:10px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"}; text-transform:uppercase;">Stock Value</div>
        <div style="font-size:14.5px; font-weight:800; color:${dark ? "#f8fafc" : "#0f172a"}; margin-top:1px;">${formatINR(totalVal)}</div>
      </div>
      <button type="button" id="mc-mob-open-sold-btn" title="View sold mobile phones"
        style="padding:8px 9px; border-radius:11px; background:${dark ? "rgba(217,119,6,0.16)" : "#fffbeb"}; border:1.5px solid ${dark ? "rgba(245,158,11,0.5)" : "#fcd34d"}; text-align:center; cursor:pointer; color:inherit;">
        <div style="font-size:10px; font-weight:800; color:${dark ? "#fcd34d" : "#92400e"}; text-transform:uppercase;">Sold ↗</div>
        <div style="font-size:14.5px; font-weight:800; color:#d97706; margin-top:1px;">${totalSoldQty} pcs</div>
      </button>
    </div>
    <button type="button" id="mc-mob-open-earnings-btn" title="Open Daily & Past-Day Earnings"
      style="display:grid; grid-template-columns:${canSeeCost ? "1fr 1fr" : "1fr"}; gap:7px; padding:0; background:transparent; border:none; width:100%; cursor:pointer; color:inherit; text-align:center;">
      <div style="padding:9px 10px; border-radius:12px; background:${dark ? "rgba(5,150,105,0.16)" : "#f0fdf4"}; border:1px solid ${dark ? "rgba(16,185,129,0.35)" : "#bbf7d0"};">
        <div style="font-size:10px; font-weight:800; color:${dark ? "#6ee7b7" : "#065f46"};">TODAY'S SALE (${todayCount}) ↗</div>
        <div style="font-size:17px; font-weight:800; color:#059669; margin-top:1px;">${formatINR(todaySale)}</div>
      </div>
      ${
        canSeeCost
          ? `<div style="padding:9px 10px; border-radius:12px; background:${dark ? "rgba(217,119,6,0.16)" : "#fffbeb"}; border:1px solid ${dark ? "rgba(245,158,11,0.35)" : "#fde68a"};">
              <div style="font-size:10px; font-weight:800; color:${dark ? "#fcd34d" : "#92400e"};">EST. PROFIT ↗</div>
              <div style="font-size:17px; font-weight:800; color:${todayProfit >= 0 ? "#d97706" : "#dc2626"}; margin-top:1px;">${todayProfit >= 0 ? "+" : ""}${formatINR(todayProfit)}</div>
            </div>`
          : ""
      }
    </button>
  `;
  strip.querySelector("#mc-mob-open-sold-btn")?.addEventListener("click", mcOpenSoldMobilesModal);
  strip.querySelector("#mc-mob-open-earnings-btn")?.addEventListener("click", () => {
    window.mcOpenDailyEarningsModal?.("mobile");
  });
}

function mcOpenMobileDetailsModal(item) {
  if (!item) return;
  document.getElementById("mc-mobile-details-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const borderCol = dark ? "#1f2937" : "#e2e8f0";
  const subBg = dark ? "#0f172a" : "#f8fafc";
  const mutedCol = dark ? "#94a3b8" : "#64748b";
  const stockNum = Number(item.stock || 0);
  const isLow = stockNum <= Number(item.min_limit);
  const salerInfo = typeof window.getItemSalerInfo === "function" ? window.getItemSalerInfo(item.name) : null;
  const salerName = salerInfo && salerInfo.saler ? String(salerInfo.saler).trim() : "";
  const salerPhone = salerInfo && salerInfo.phone ? String(salerInfo.phone).trim() : "";
  const isAdminUser = typeof window.mcIsShopAdmin === "function" && window.mcIsShopAdmin();

  const modal = document.createElement("div");
  modal.id = "mc-mobile-details-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10120; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px;";
  modal.innerHTML = `
    <div style="max-width:420px; width:100%; background:${dark ? "#111827" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border:1px solid ${borderCol}; border-radius:20px; padding:18px; box-shadow:0 24px 60px rgba(0,0,0,0.38);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:14px;">
        <div style="min-width:0;">
          <h3 style="margin:0; font-size:18px; font-weight:800; word-break:break-word;">${mcEscInv(item.name)}</h3>
          <div style="font-size:12px; color:${mutedCol}; margin-top:2px;">${mcEscInv(item.category || "Mobile Phones")}${stockNum === 0 ? " · Empty" : isLow ? " · Low Stock" : " · In Stock"}</div>
        </div>
        <button type="button" id="mc-md-close" style="border:1px solid ${borderCol}; width:32px; height:32px; border-radius:10px; background:${subBg}; color:inherit; font-weight:800; cursor:pointer; flex-shrink:0;">✕</button>
      </div>

      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:12px; font-variant-numeric:tabular-nums;">
        <div style="padding:10px 8px; border-radius:12px; background:${subBg}; text-align:center;">
          <div style="font-size:10px; font-weight:700; color:${mutedCol}; text-transform:uppercase;">Stock</div>
          <div style="font-size:16px; font-weight:800; color:${stockNum === 0 ? "#dc2626" : isLow ? "#dc2626" : "#059669"}; margin-top:2px;">${stockNum} pcs</div>
        </div>
        <div class="mc-cost-sensitive" style="padding:10px 8px; border-radius:12px; background:${subBg}; text-align:center;">
          <div style="font-size:10px; font-weight:700; color:${mutedCol}; text-transform:uppercase;">Buy</div>
          <div style="font-size:15px; font-weight:800; margin-top:2px;">${item.buy_price > 0 ? formatINR(item.buy_price) : "—"}</div>
        </div>
        <div style="padding:10px 8px; border-radius:12px; background:${subBg}; text-align:center;">
          <div style="font-size:10px; font-weight:700; color:${mutedCol}; text-transform:uppercase;">Sell</div>
          <div style="font-size:15px; font-weight:800; color:#0f766e; margin-top:2px;">${item.sell_price > 0 ? formatINR(item.sell_price) : "—"}</div>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:8px; font-size:13px; padding:12px 0; border-top:1px solid ${borderCol}; border-bottom:1px solid ${borderCol}; margin-bottom:14px;">
        <div style="display:flex; justify-content:space-between; gap:8px; align-items:center;">
          <span style="color:${mutedCol}; font-weight:600;">Saler</span>
          <span style="font-weight:800; color:${salerName ? "#0f766e" : mutedCol}; text-align:right;">
            ${salerName ? mcEscInv(salerName) : "Not added"}
            ${salerPhone ? ` · <a href="tel:${mcEscInv(salerPhone)}" style="color:#0284c7; text-decoration:none;">${mcEscInv(salerPhone)}</a>` : ""}
          </span>
        </div>
        ${item.barcode ? `<div style="display:flex; justify-content:space-between; gap:8px;"><span style="color:${mutedCol}; font-weight:600;">IMEI / Barcode</span><span style="font-weight:700; font-variant-numeric:tabular-nums;">${mcEscInv(item.barcode)}</span></div>` : ""}
        <div style="display:flex; justify-content:space-between; gap:8px;">
          <span style="color:${mutedCol}; font-weight:600;">Min Alert Limit</span>
          <span style="font-weight:700;">${Number(item.min_limit || 0)} pcs</span>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:8px;">
        ${isAdminUser ? `<button type="button" id="mc-md-sell-btn" style="width:100%; min-height:46px; border:none; border-radius:12px; background:linear-gradient(135deg,#0f766e,#0d9488); color:#fff; font-size:14.5px; font-weight:800; cursor:pointer; box-shadow:0 6px 16px rgba(15,118,110,0.28);">Sell (Go to Khata / Kist)</button>` : ""}
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <button type="button" id="mc-md-edit-btn" style="min-height:40px; border:1px solid ${borderCol}; border-radius:11px; background:${subBg}; color:inherit; font-size:13px; font-weight:700; cursor:pointer;">Edit Details</button>
          <button type="button" id="mc-md-replace-btn" style="min-height:40px; border:1px solid ${borderCol}; border-radius:11px; background:${subBg}; color:inherit; font-size:13px; font-weight:700; cursor:pointer;">Mark Replace</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.remove(); });
  document.getElementById("mc-md-close")?.addEventListener("click", () => modal.remove());
  document.getElementById("mc-md-sell-btn")?.addEventListener("click", () => {
    modal.remove();
    if (typeof window.mcOpenMobileKhataSaleForItem === "function") {
      window.mcOpenMobileKhataSaleForItem(item);
    }
  });
  document.getElementById("mc-md-edit-btn")?.addEventListener("click", () => {
    modal.remove();
    editItem(item.id);
  });
  document.getElementById("mc-md-replace-btn")?.addEventListener("click", () => {
    modal.remove();
    if (typeof window.mcOpenMarkReplacementModal === "function") {
      window.mcOpenMarkReplacementModal(item.id);
    }
  });
}
window.mcOpenMobileDetailsModal = mcOpenMobileDetailsModal;

mcBindFolderCompatAutofill();
toggleCategoryFields();

// Start by loading live stock from Supabase & subscribing for instant cross-phone sync!
loadInventory();
mcStartInventoryRealtimeSync();