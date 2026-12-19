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
      category: "Other",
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

// 1. FETCH ALL ITEMS FROM SUPABASE CLOUD DATABASE (OR SAMPLE ITEMS WHEN EMPTY)
async function loadInventory() {
  inventoryList.innerHTML = `<tr><td colspan="7" style="text-align:center;">⏳ Loading live shop stock...</td></tr>`;

  const { data, error } = await db
    .from("products")
    .select("*")
    .order("id", { ascending: true });

  if (error || !Array.isArray(data) || data.length === 0) {
    if (error) console.warn("Using sample inventory items:", error.message || error);
    inventory = buildSampleInventoryItems();
    renderTable();
    return;
  }

  inventory = data;
  renderTable();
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

// Auto-show "Fits Models" and "Box #" only when relevant in New Item form
function toggleCategoryFields() {
  const selectedCat = document.getElementById("item-category").value;
  const compatInput = document.getElementById("compatible-models");
  const boxInput = document.getElementById("box-serial");

  if (selectedCat === "Folder") {
    compatInput.classList.remove("hidden");
  } else {
    compatInput.classList.add("hidden");
    compatInput.value = "";
  }

  if (selectedCat === "Folder" || selectedCat === "Battery") {
    boxInput.classList.remove("hidden");
  } else {
    boxInput.classList.add("hidden");
    boxInput.value = "";
  }
}

// 5. UPDATE ITEM-NAME SEARCH SUGGESTIONS FOR RESTOCKING
function updateSearchSuggestions() {
  existingItemsDatalist.innerHTML = "";

  inventory.forEach((item) => {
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

function renderTable() {
  window.inventory = inventory;
  inventoryList.innerHTML = "";
  const searchQuery = document.getElementById("table-search").value.toLowerCase().trim();

  const lowStockItems = inventory.filter((item) => item.stock <= item.min_limit);
  let itemsToDisplay = currentFilter === "delhi" ? lowStockItems : inventory;

  if (currentCategory !== "all") {
    itemsToDisplay = itemsToDisplay.filter(
      (item) => (item.category || "Other") === currentCategory
    );
  }

  if (searchQuery) {
    itemsToDisplay = itemsToDisplay.filter((item) => {
      const matchName = item.name.toLowerCase().includes(searchQuery);
      const matchModels =
        item.compatible_models &&
        item.compatible_models.toLowerCase().includes(searchQuery);
      const matchBox =
        item.box_serial &&
        (`box #${item.box_serial}`.includes(searchQuery) ||
          item.box_serial.toLowerCase().includes(searchQuery));

      return matchName || matchModels || matchBox;
    });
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

  if (itemsToDisplay.length === 0) {
    inventoryList.innerHTML = `<tr class="mc-inv-empty"><td colspan="7" style="text-align:center; padding:24px 12px; color:var(--muted); font-size:13.5px;">No matching items found.</td></tr>`;
    updateSearchSuggestions();
    return;
  }

  itemsToDisplay.forEach((item) => {
    const isLow = Number(item.stock) <= Number(item.min_limit);
    const row = document.createElement("tr");
    row.className = isLow ? "mc-inv-row low-stock" : "mc-inv-row";

    const boxText = item.box_serial ? `Box #${mcEscInv(item.box_serial)}` : "";
    const boxDisplay = boxText
      ? `<span class="box-meta">${boxText}</span>`
      : `<span class="box-empty">—</span>`;

    const metaParts = [];
    if (boxText) metaParts.push(boxText);
    if (item.category) metaParts.push(mcEscInv(item.category));
    if (isLow) metaParts.push(`<span class="mc-meta-low">Low stock</span>`);
    const mobileMetaLine = metaParts.length
      ? `<div class="mc-mobile-meta">${metaParts.join(`<span class="mc-meta-sep"> · </span>`)}</div>`
      : "";

    const categoryDesktop = item.category
      ? `<span class="cat-meta">${mcEscInv(item.category)}</span>`
      : "";

    const compatDisplay =
      item.category === "Folder" && item.compatible_models
        ? `<div class="compat-list">Fits: ${mcEscInv(item.compatible_models)}</div>`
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
          <strong class="mc-item-name">${mcEscInv(item.name)}</strong>${categoryDesktop}
        </div>
        ${mobileMetaLine}
        ${compatDisplay}
      </td>
      <td class="mc-col-stock">
        <span class="mc-stock-num ${isLow ? "is-low" : ""}">${Number(item.stock)}</span>
        <span class="mc-stock-unit">pcs</span>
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
        <span class="mc-status-text ${isLow ? "is-low" : "is-ok"}">
          ${isLow ? "Buy in Delhi" : "In stock"}
        </span>
      </td>
      <td class="mc-col-actions">
        <div class="action-group">
          <button type="button" class="edit-btn" onclick="editItem(${item.id})" title="Edit item" aria-label="Edit ${mcEscInv(item.name)}">${MC_ICON_EDIT}</button>
          <button type="button" class="delete-btn" onclick="deleteItem(${item.id})" title="Remove item" aria-label="Remove ${mcEscInv(item.name)}">${MC_ICON_TRASH}</button>
        </div>
      </td>
    `;

    inventoryList.appendChild(row);
  });

  if (typeof window.decorateInventoryRowsWithSaler === "function") {
    try {
      window.decorateInventoryRowsWithSaler();
    } catch {}
  }

  updateSearchSuggestions();
}

// 7. SAVE A BRAND NEW ITEM / FOLDER TO SUPABASE (Default limit 5, Optional prices)
itemForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const selectedCategory = document.getElementById("item-category").value;
  const minLimitInput = document.getElementById("min-limit").value;
  const buyPriceInput = document.getElementById("buy-price").value;
  const sellPriceInput = document.getElementById("sell-price").value;

  const newItem = {
    name: document.getElementById("item-name").value.trim(),
    category: selectedCategory,
    box_serial: document.getElementById("box-serial").value.trim() || null,
    compatible_models:
      selectedCategory === "Folder"
        ? document.getElementById("compatible-models").value.trim() || null
        : null,
    barcode: document.getElementById("barcode").value.trim() || null,
    stock: Number(document.getElementById("stock-qty").value),
    min_limit: minLimitInput !== "" ? Number(minLimitInput) : 5,
    buy_price: buyPriceInput !== "" ? Number(buyPriceInput) : 0,
    sell_price: sellPriceInput !== "" ? Number(sellPriceInput) : 0
  };

  const { error } = await db.from("products").insert([newItem]);

  if (error) {
    alert("Error saving item: " + error.message);
    return;
  }

  let autoBillNo = "";
  if (newItem.stock > 0 && typeof window.mcAutoCreateBillFromExternal === "function") {
    try {
      const savedTx = await window.mcAutoCreateBillFromExternal({
        type: "purchase",
        partyName: "Shop Stock Entry",
        items: [{ name: newItem.name, qty: newItem.stock, rate: newItem.buy_price }],
        totalAmount: newItem.stock * newItem.buy_price,
        paymentMethod: "Cash",
        notes: "Auto-created from Add New Item"
      });
      autoBillNo = savedTx?.billNumber || "";
    } catch {}
  }

  itemForm.reset();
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
      const savedTx = await window.mcAutoCreateBillFromExternal({
        type: "purchase",
        partyName: "Shop Stock Restock",
        items: [{ name: matchedItem.name, qty: qtyToAdd, rate: unitRate }],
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
    const cat = String(line.category || "Other").trim() || "Other";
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
  const item = inventory.find((product) => product.id === id);
  if (!item) return;

  if (item.stock + amount < 0) {
    alert("Out of stock! Add this to your Delhi list.");
    return;
  }

  const newStock = item.stock + amount;
  if (item._isSample || Number(id) < 0) {
    item.stock = newStock;
    renderTable();
    return;
  }

  const { error } = await db
    .from("products")
    .update({ stock: newStock })
    .eq("id", id);

  if (error) {
    alert("Error updating stock: " + error.message);
    return;
  }

  loadInventory();
}

// 10. ADJUST MINIMUM ALERT LIMIT IN SUPABASE
async function changeLimit(id, amount) {
  const item = inventory.find((product) => product.id === id);
  if (!item || item.min_limit + amount < 0) return;

  const newLimit = item.min_limit + amount;
  if (item._isSample || Number(id) < 0) {
    item.min_limit = newLimit;
    renderTable();
    return;
  }

  const { error } = await db
    .from("products")
    .update({ min_limit: newLimit })
    .eq("id", id);

  if (error) {
    alert("Error updating alert limit: " + error.message);
    return;
  }

  loadInventory();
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

  const defaultCats = ["Mobile Phones", "Folder", "Battery", "Cables", "Headphones", "Other"];
  const catOptions = Array.from(new Set([item.category || "Other", ...defaultCats]));

  const overlay = document.createElement("div");
  overlay.id = "mc-edit-item-overlay";
  overlay.className = "mc-sheet-overlay";
  overlay.innerHTML = `
    <div class="mc-sheet-card" role="dialog" aria-modal="true" aria-labelledby="mc-edit-item-title">
      <div class="mc-sheet-head">
        <div>
          <h3 id="mc-edit-item-title" class="mc-sheet-title">Edit item</h3>
          <p class="mc-sheet-sub">Update stock count, prices, or box number.</p>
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
              ${catOptions.map((c) => `<option value="${mcEscInv(c)}" ${c === (item.category || "Other") ? "selected" : ""}>${mcEscInv(c)}</option>`).join("")}
            </select>
          </div>
          <div class="mc-field">
            <label for="mc-ei-box">Box #</label>
            <input id="mc-ei-box" type="text" placeholder="Optional" value="${mcEscInv(item.box_serial || "")}" />
          </div>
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
          <label for="mc-ei-barcode">Barcode / IMEI (optional)</label>
          <input id="mc-ei-barcode" type="text" placeholder="Optional" value="${mcEscInv(item.barcode || "")}" />
        </div>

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

  document.getElementById("mc-edit-item-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    errBox.style.display = "none";

    const nextName = nameInput.value.trim();
    if (!nextName) {
      errBox.textContent = "Please enter an item name.";
      errBox.style.display = "block";
      return;
    }

    const updated = {
      name: nextName,
      category: document.getElementById("mc-ei-cat").value || "Other",
      box_serial: document.getElementById("mc-ei-box").value.trim() || null,
      stock: Math.max(0, Number(document.getElementById("mc-ei-stock").value || 0)),
      min_limit: Math.max(0, Number(document.getElementById("mc-ei-limit").value || 0)),
      buy_price: Math.max(0, Number(document.getElementById("mc-ei-buy").value || 0)),
      sell_price: Math.max(0, Number(document.getElementById("mc-ei-sell").value || 0)),
      compatible_models: document.getElementById("mc-ei-compat").value.trim() || null,
      barcode: document.getElementById("mc-ei-barcode").value.trim() || null
    };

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

// Start by loading live stock from Supabase!
loadInventory();