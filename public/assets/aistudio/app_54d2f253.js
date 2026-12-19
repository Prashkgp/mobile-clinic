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
    inventoryList.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#64748b;">No items found in this category.</td></tr>`;
    updateSearchSuggestions();
    return;
  }

  itemsToDisplay.forEach((item) => {
    const isLow = item.stock <= item.min_limit;
    const row = document.createElement("tr");
    if (isLow) row.classList.add("low-stock");

    const boxDisplay = item.box_serial
      ? `<span class="box-badge">Box #${item.box_serial}</span>`
      : `<span class="box-empty">—</span>`;

    const categoryBadge = item.category
      ? `<span class="cat-tag">${item.category}</span>`
      : "";

    const compatDisplay =
      item.category === "Folder" && item.compatible_models
        ? `<span class="compat-list"><strong>Fits:</strong> ${item.compatible_models}</span>`
        : "";

    // Show "—" cleanly when optional Buy/Sell prices were left blank
    const hasPrices = Number(item.buy_price) > 0 || Number(item.sell_price) > 0;
    const buySpan = item.buy_price > 0
      ? `<span class="mc-cost-sensitive">${formatINR(item.buy_price)}</span>`
      : "—";
    const sellSpan = item.sell_price > 0 ? formatINR(item.sell_price) : "—";
    const priceDisplay = hasPrices
      ? `${buySpan} / ${sellSpan}`
      : `<span style="color:var(--muted);">—</span>`;

    row.innerHTML = `
      <td>${boxDisplay}</td>
      <td>
        <strong>${item.name}</strong>${categoryBadge}
        ${compatDisplay}
      </td>
      <td><strong>${item.stock}</strong></td>
      <td>
        <div class="limit-control">
          <button type="button" class="limit-btn" onclick="changeLimit(${item.id}, -1)">-</button>
          <span>${item.min_limit}</span>
          <button type="button" class="limit-btn" onclick="changeLimit(${item.id}, 1)">+</button>
        </div>
      </td>
      <td style="white-space: nowrap;">${priceDisplay}</td>
      <td>
        <span class="badge ${isLow ? "badge-low" : "badge-ok"}">
          ${isLow ? "⚠️ Buy in Delhi" : "In Stock"}
        </span>
      </td>
      <td>
        <div class="action-group">
          <button type="button" class="delete-btn" onclick="deleteItem(${item.id})" title="Remove Item">🗑️</button>
        </div>
      </td>
    `;

    inventoryList.appendChild(row);
  });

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

// Start by loading live stock from Supabase!
loadInventory();