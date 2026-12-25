// Dedicated Customer Khata, Interest EMI Schedule, Month/Year Filter & IMEI Module
const MC_CUST_SECTION_MAP_KEY = "mc_customer_section_map_v1";
let customerRecords = [];
window.customerRecords = customerRecords;
let customerFilter = "all"; // 'all', 'pending', or 'monthly'
window.mcActiveKhataSection = window.mcActiveKhataSection || "all"; // 'all' | 'mobile' | 'parts' | 'folders' | 'general'

function getCustomerSectionMap() {
  try { return JSON.parse(localStorage.getItem(MC_CUST_SECTION_MAP_KEY) || "{}"); } catch { return {}; }
}

function saveCustomerSectionTag(recId, customerName, itemName, section) {
  const sec = ["mobile", "parts", "folders", "general"].includes(section) ? section : "general";
  const map = getCustomerSectionMap();
  if (recId !== null && recId !== undefined && recId !== "") map[`id:${recId}`] = sec;
  const nk = `${String(customerName || "").trim().toLowerCase()}|${String(itemName || "").trim().toLowerCase()}`;
  if (nk !== "|") map[`nk:${nk}`] = sec;
  try { localStorage.setItem(MC_CUST_SECTION_MAP_KEY, JSON.stringify(map)); } catch {}
}
window.mcSaveCustomerSectionTag = saveCustomerSectionTag;

function inferCustomerSection(rec) {
  if (rec && ["mobile", "parts", "folders", "general"].includes(rec.section)) return rec.section;
  const itemLow = String(rec?.item_name || "").toLowerCase();
  // Always classify folders/displays/TFT before phone brands or stored maps so folder udhar never leaks into Mobile (Kist)
  if (/\b(folder|display|lcd|incell|oled|amoled|super\s*amoled|tft|combo|screen|gx|dd|diamond|crown|touch)\b/.test(itemLow)) return "folders";
  if (/\b(battery|charger|cable|headphone|neckband|airpod|panel|back panel|chrome|flex|jack|mic|speaker|ringer|camera|glass|cover|watch|earphone|power bank)\b/.test(itemLow)) return "parts";
  const map = getCustomerSectionMap();
  if (rec && rec.id !== undefined && map[`id:${rec.id}`]) return map[`id:${rec.id}`];
  const nk = `${String(rec?.customer_name || "").trim().toLowerCase()}|${String(rec?.item_name || "").trim().toLowerCase()}`;
  if (nk !== "|" && map[`nk:${nk}`]) return map[`nk:${nk}`];
  if (Number(rec?.total_kists) > 1 || Number(rec?.interest_rate) > 0 || (rec?.imei && String(rec.imei).trim().length >= 8)) return "mobile";
  if (/\b(samsung|vivo|oppo|redmi|mi|poco|oneplus|iphone|realme|moto|motorola|nokia|infinix|tecno|nothing|iqoo|galaxy|note \d)\b/.test(itemLow)) return "mobile";
  return "general";
}
window.mcInferCustomerSection = inferCustomerSection;

function syncCustomerRecordsGlobal() {
  window.customerRecords = customerRecords;
}

function escapeCustAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function mcFindCustomerRecord(recId = null, customerName = "") {
  if (recId !== null && recId !== undefined && recId !== "") {
    const byId = customerRecords.find((r) => String(r.id) === String(recId));
    if (byId) return byId;
  }
  const cleanName = String(customerName || "").trim().toLowerCase();
  if (cleanName) {
    return (
      customerRecords.find(
        (r) => String(r.customer_name || "").trim().toLowerCase() === cleanName
      ) || null
    );
  }
  return null;
}
window.mcFindCustomerRecord = mcFindCustomerRecord;

const customerForm = document.getElementById("customer-form");
const customerList = document.getElementById("customer-list");

function toggleCustomerForm(forceOpen) {
  if (!customerForm) return;
  const openNow = typeof forceOpen === "boolean" ? forceOpen : customerForm.classList.contains("hidden");
  customerForm.classList.toggle("hidden", !openNow);
  const btn = document.getElementById("mc-toggle-cust-form-btn");
  if (btn) btn.textContent = openNow ? "✕ Hide Form" : "+ New Sale";
}

function buildSampleKhataRecords() {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const isoToday = now.toISOString();
  return [
    {
      id: -101,
      _isSample: true,
      sale_date: isoToday,
      customer_name: "Ramesh Yadav",
      customer_phone: "9812033445",
      item_name: "Samsung Galaxy A35 5G",
      imei: "358112098765432",
      sold_price: 24000,
      kist_remaining: 12000,
      interest_rate: 10,
      total_kists: 6,
      kists_paid: 3,
      monthly_kist_amount: 4000,
      start_month: ym,
      last_kist_paid_date: null
    },
    {
      id: -102,
      _isSample: true,
      sale_date: isoToday,
      customer_name: "Deepak Soni",
      customer_phone: "9828099112",
      item_name: "OnePlus Nord CE 4",
      imei: "359445012349876",
      sold_price: 25200,
      kist_remaining: 8400,
      interest_rate: 8,
      total_kists: 6,
      kists_paid: 4,
      monthly_kist_amount: 4200,
      start_month: ym,
      last_kist_paid_date: null
    },
    {
      id: -103,
      _isSample: true,
      sale_date: isoToday,
      customer_name: "Monika Sharma",
      customer_phone: "9785011224",
      item_name: "Redmi Note 13 Pro",
      imei: "352988076543210",
      sold_price: 19500,
      kist_remaining: 6500,
      interest_rate: 0,
      total_kists: 3,
      kists_paid: 2,
      monthly_kist_amount: 3250,
      start_month: ym,
      last_kist_paid_date: null
    },
    {
      id: -104,
      _isSample: true,
      sale_date: isoToday,
      customer_name: "Suresh Kumar",
      customer_phone: "9414055667",
      item_name: "Vivo V30 Pro 5G",
      imei: "354612099887766",
      sold_price: 28500,
      kist_remaining: 0,
      interest_rate: 0,
      total_kists: 1,
      kists_paid: 1,
      monthly_kist_amount: 0,
      start_month: ym,
      last_kist_paid_date: isoToday.split("T")[0]
    }
  ];
}

// Helper: Convert "YYYY-MM" string to total month index (year * 12 + monthIndex)
function monthToIndex(ymStr) {
  if (!ymStr || !ymStr.includes("-")) return null;
  const [y, m] = ymStr.split("-").map(Number);
  return y * 12 + (m - 1);
}

// Helper: Format "2027-05" into "May 2027"
function formatMonthYear(ymStr) {
  if (!ymStr || !ymStr.includes("-")) return "—";
  const [y, m] = ymStr.split("-").map(Number);
  const dateObj = new Date(y, m - 1, 1);
  return dateObj.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

// Helper: Compute end month string "YYYY-MM" given start_month and total_kists
function getEndMonthStr(startMonth, totalKists) {
  const startIdx = monthToIndex(startMonth);
  if (startIdx === null) return "—";
  const endIdx = startIdx + Math.max(1, Number(totalKists)) - 1;
  const endYear = Math.floor(endIdx / 12);
  const endMonth = String((endIdx % 12) + 1).padStart(2, "0");
  return `${endYear}-${endMonth}`;
}

// Helper: Check if a customer has an active Kist in a specific "YYYY-MM" (e.g. "2027-05")
function hasKistInSelectedMonth(rec, targetYM) {
  if (Number(rec.kist_remaining) <= 0) return false;
  if (!targetYM) return true;

  const targetIdx = monthToIndex(targetYM);
  const startIdx = monthToIndex(rec.start_month);

  // If record has a Kist schedule, check if targetYM falls within [start_month .. end_month]
  if (startIdx !== null) {
    const totalK = Math.max(1, Number(rec.total_kists || 1));
    const endIdx = startIdx + totalK - 1;
    if (targetIdx < startIdx || targetIdx > endIdx) return false;
  }

  // Also hide if they already paid their Kist during that exact selected month
  if (rec.last_kist_paid_date && rec.last_kist_paid_date.startsWith(targetYM)) {
    return false;
  }

  return true;
}

// Live EMI / Interest Calculator in New Customer Form
function updateKistPreview() {
  const previewBox = document.getElementById("kist-live-preview");
  if (!previewBox) return;

  const cashPrice = Number(document.getElementById("cust-sold-price").value) || 0;
  const downPayment = Number(document.getElementById("cust-paid-now").value) || 0;
  const interestRate = Number(document.getElementById("cust-interest").value) || 0;
  const rawKists = document.getElementById("cust-total-kists").value;
  const totalKists = rawKists === "" ? 0 : Math.max(0, Math.round(Number(rawKists) || 0));
  const startMonth = document.getElementById("cust-start-month").value;

  const principal = Math.max(0, cashPrice - downPayment);
  const interestAmount = totalKists > 0 ? Math.round((principal * interestRate) / 100) : 0;
  const totalKistBalance = principal + interestAmount;

  if (principal === 0) {
    previewBox.innerHTML = `✅ <strong>Full Cash Sale:</strong> No Kist remaining (₹0 due).`;
    return;
  }

  if (totalKists === 0) {
    previewBox.innerHTML = `
      💵 <strong>No Kist (0 Installments):</strong> One-time balance due <strong>${formatINR(totalKistBalance)}</strong><br>
      <span style="font-size:11.5px; opacity:0.85;">Enter 1 or more Kists to split into monthly installments.</span>
    `;
    return;
  }

  const perMonthKist = totalKistBalance > 0 ? Math.ceil(totalKistBalance / totalKists) : 0;
  const scheduleText = startMonth
    ? ` | Schedule: <strong>${formatMonthYear(startMonth)} → ${formatMonthYear(getEndMonthStr(startMonth, totalKists))}</strong>`
    : "";

  previewBox.innerHTML = `
    📊 <strong>Loan Principal:</strong> ${formatINR(principal)} + 
    <strong>Interest (${interestRate}%):</strong> ${formatINR(interestAmount)} = 
    <strong>Total Kist Balance:</strong> ${formatINR(totalKistBalance)}<br>
    🗓️ <strong>${totalKists} Kist${totalKists === 1 ? "" : "s"}</strong> of <strong>${formatINR(perMonthKist)} / month</strong>${scheduleText}
  `;
}

// Set default month buttons & hidden inputs to current YYYY-MM on page load
function initDefaultMonths() {
  const now = new Date();
  const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const startInput = document.getElementById("cust-start-month");
  const filterInput = document.getElementById("filter-month-input");

  if (startInput && !startInput.value) {
    setMonthFieldValue("cust-start-month", "cust-start-month-btn", currentYM);
  }
  if (filterInput && !filterInput.value) {
    setMonthFieldValue("filter-month-input", "filter-month-btn", currentYM);
  }
}

// 1. SWITCH BETWEEN MAIN TABS (INVENTORY vs CUSTOMER REGISTER)
function switchMainView(view) {
  const invView = document.getElementById("view-inventory");
  const custView = document.getElementById("view-customers");
  const navInv = document.getElementById("nav-inventory");
  const navCust = document.getElementById("nav-customers");

  if (view === "inventory") {
    invView.classList.remove("hidden");
    custView.classList.add("hidden");
    navInv.classList.add("active");
    navCust.classList.remove("active");
  } else {
    invView.classList.add("hidden");
    custView.classList.remove("hidden");
    navInv.classList.remove("active");
    navCust.classList.add("active");
    initDefaultMonths();
    populateCustomerItemSuggestions();
    loadCustomerRecords();
  }
}

function populateCustomerItemSuggestions() {
  const datalist = document.getElementById("customer-item-datalist");
  if (!datalist || typeof inventory === "undefined") return;

  datalist.innerHTML = "";
  inventory.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.name;
    datalist.appendChild(option);
  });
}

// 2. LOAD ALL CUSTOMER RECORDS FROM SUPABASE (OR SAMPLE TEST DATA WHEN EMPTY)
async function loadCustomerRecords() {
  customerList.innerHTML = `<tr><td colspan="6" style="text-align:center;">⏳ Loading customer register...</td></tr>`;

  const { data, error } = await db
    .from("customer_sales")
    .select("*")
    .order("sale_date", { ascending: false });

  if (error || !Array.isArray(data) || data.length === 0) {
    if (error) console.warn("Using sample Khata records:", error.message || error);
    customerRecords = buildSampleKhataRecords();
    syncCustomerRecordsGlobal();
    renderCustomerTable();
    return;
  }

  customerRecords = data;
  syncCustomerRecordsGlobal();
  renderCustomerTable();
}

// 3. TOGGLE FILTER ("ALL RECORDS", "KIST PENDING", OR "FILTER BY MONTH")
function setCustomerFilter(filterType) {
  customerFilter = filterType;

  document.getElementById("cust-filter-all")?.classList.toggle("active", filterType === "all");
  document.getElementById("cust-filter-pending")?.classList.toggle("active", filterType === "pending");
  document.getElementById("cust-filter-monthly")?.classList.toggle("active", filterType === "monthly");

  const monthPickerBar = document.getElementById("month-picker-bar");
  if (monthPickerBar) {
    monthPickerBar.classList.toggle("hidden", filterType !== "monthly");
  }

  renderCustomerTable();
}

let mcCustBuyerMode = "regular"; // "regular" | "purchaser"
let mcCustBuyerBound = false;

function mcGetMobilePurchasersList() {
  return typeof window.mcGetSectionSalers === "function"
    ? (window.mcGetSectionSalers("mobile", "purchaser") || [])
    : [];
}

function mcPopulateCustPurchasers(preselectName = "") {
  const sel = document.getElementById("cust-purchaser-select");
  const chips = document.getElementById("cust-purchaser-chips");
  if (!sel || !chips) return;
  const list = mcGetMobilePurchasersList();
  sel.innerHTML = [
    `<option value="">${list.length ? "-- Choose Mobile Purchaser --" : "-- No Mobile Purchasers added yet --"}</option>`,
    ...list.map((p) => {
      const active = preselectName && String(p.name || "").trim().toLowerCase() === preselectName.trim().toLowerCase();
      return `<option value="${escapeCustAttr(p.name || "")}" ${active ? "selected" : ""}>${escapeCustAttr(p.name || "")}${p.phone ? ` (${escapeCustAttr(p.phone)})` : ""}</option>`;
    }),
    `<option value="__new__">+ Add New Mobile Purchaser...</option>`
  ].join("");

  if (list.length === 0) {
    sel.value = "__new__";
    chips.innerHTML = `<div style="font-size:11.5px; color:var(--muted);">No fixed mobile purchasers yet — type below or tap <strong>Edit / Add Purchasers</strong>.</div>`;
    return;
  }

  chips.innerHTML = list.slice(0, 6).map((p) => {
    const active = preselectName && String(p.name || "").trim().toLowerCase() === preselectName.trim().toLowerCase();
    return `<button type="button" class="mc-khata-purchaser-chip" data-name="${escapeCustAttr(p.name || "")}" style="border:1px solid ${active ? "#1d4ed8" : "var(--border-subtle)"}; background:${active ? "#1d4ed8" : "var(--input-bg)"}; color:${active ? "#fff" : "var(--text)"}; padding:4px 9px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer;">${escapeCustAttr(p.name || "")}</button>`;
  }).join("");

  chips.querySelectorAll(".mc-khata-purchaser-chip").forEach((chip) => {
    chip.onclick = () => {
      const name = chip.dataset.name || "";
      sel.value = name;
      mcApplySelectedCustPurchaser(name);
      chips.querySelectorAll(".mc-khata-purchaser-chip").forEach((c) => {
        const on = c === chip;
        c.style.background = on ? "#1d4ed8" : "var(--input-bg)";
        c.style.color = on ? "#fff" : "var(--text)";
        c.style.borderColor = on ? "#1d4ed8" : "var(--border-subtle)";
      });
    };
  });
}

function mcApplySelectedCustPurchaser(name) {
  const nameInp = document.getElementById("cust-name");
  const phoneInp = document.getElementById("cust-phone");
  if (!name || name === "__new__") {
    if (nameInp) { nameInp.value = ""; nameInp.placeholder = "New Purchaser / Shop Name *"; if (name === "__new__") nameInp.focus(); }
    if (phoneInp) { phoneInp.value = ""; phoneInp.placeholder = "Purchaser Mobile # (Optional)"; }
    return;
  }
  const found = mcGetMobilePurchasersList().find(
    (p) => String(p.name || "").trim().toLowerCase() === name.trim().toLowerCase()
  );
  if (nameInp) nameInp.value = found?.name || name;
  if (phoneInp) phoneInp.value = found?.phone || "";
}

function mcSetCustBuyerMode(nextMode, resetInputs = false) {
  mcCustBuyerMode = nextMode === "purchaser" ? "purchaser" : "regular";
  const isPurchaser = mcCustBuyerMode === "purchaser";
  const regBtn = document.getElementById("cust-mode-regular");
  const purBtn = document.getElementById("cust-mode-purchaser");
  const purWrap = document.getElementById("cust-fixed-purchaser-wrap");
  const nameInp = document.getElementById("cust-name");
  const phoneInp = document.getElementById("cust-phone");

  if (regBtn) {
    regBtn.style.background = !isPurchaser ? "#0f766e" : "transparent";
    regBtn.style.color = !isPurchaser ? "#fff" : "var(--muted)";
  }
  if (purBtn) {
    purBtn.style.background = isPurchaser ? "#1d4ed8" : "transparent";
    purBtn.style.color = isPurchaser ? "#fff" : "var(--muted)";
  }
  if (purWrap) purWrap.style.display = isPurchaser ? "flex" : "none";

  if (resetInputs) {
    if (nameInp) nameInp.value = "";
    if (phoneInp) phoneInp.value = "";
  }
  if (nameInp) nameInp.placeholder = isPurchaser ? "Purchaser / Shop Name *" : "Customer Name (e.g., Rahul Sharma)";
  if (phoneInp) phoneInp.placeholder = isPurchaser ? "Purchaser Mobile # (auto-fills)" : "Customer Mobile # (Optional)";

  const sec = window.mcActiveKhataSection || "mobile";
  const showKistFields = sec === "mobile" && !isPurchaser;
  ["cust-interest", "cust-total-kists", "kist-live-preview"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = showKistFields ? "" : "none";
  });
  const startMonthWrap = document.getElementById("cust-start-month")?.closest(".month-input-wrap");
  if (startMonthWrap) startMonthWrap.style.display = showKistFields ? "" : "none";
  const paidInput = document.getElementById("cust-paid-now");
  if (paidInput) paidInput.placeholder = showKistFields ? "Down Payment Today (₹)" : "Amount Paid Today (₹)";

  if (isPurchaser) {
    const intInp = document.getElementById("cust-interest");
    const tkInp = document.getElementById("cust-total-kists");
    if (intInp) intInp.value = "0";
    if (tkInp) tkInp.value = "1";
    mcPopulateCustPurchasers(nameInp?.value || "");
  }
  updateKistPreview();
}

function mcBindCustBuyerControls() {
  if (mcCustBuyerBound) return;
  const regBtn = document.getElementById("cust-mode-regular");
  const purBtn = document.getElementById("cust-mode-purchaser");
  const purSel = document.getElementById("cust-purchaser-select");
  const manageBtn = document.getElementById("cust-manage-purchasers-btn");
  if (!regBtn || !purBtn) return;
  mcCustBuyerBound = true;

  regBtn.addEventListener("click", () => mcSetCustBuyerMode("regular", true));
  purBtn.addEventListener("click", () => mcSetCustBuyerMode("purchaser", true));
  purSel?.addEventListener("change", () => mcApplySelectedCustPurchaser(purSel.value));
  manageBtn?.addEventListener("click", () => {
    if (typeof window.mcOpenSalersManager === "function") {
      window.mcOpenSalersManager("mobile", () => {
        const curName = document.getElementById("cust-name")?.value || "";
        mcPopulateCustPurchasers(curName);
      }, "purchaser");
    }
  });
}

function mcApplyKhataSectionMode() {
  mcBindCustBuyerControls();
  const sec = window.mcActiveKhataSection || "mobile";
  const isMobileSec = sec === "mobile";
  const form = document.getElementById("customer-form");

  const buyerModeWrap = document.getElementById("cust-buyer-mode-wrap");
  if (buyerModeWrap) buyerModeWrap.style.display = isMobileSec ? "flex" : "none";
  if (!isMobileSec) {
    mcCustBuyerMode = "regular";
    const purWrap = document.getElementById("cust-fixed-purchaser-wrap");
    if (purWrap) purWrap.style.display = "none";
  }

  const showKistFields = isMobileSec && mcCustBuyerMode !== "purchaser";
  const kistWrapIds = ["cust-interest", "cust-total-kists", "kist-live-preview"];
  kistWrapIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = showKistFields ? "" : "none";
  });
  const startMonthWrap = document.getElementById("cust-start-month")?.closest(".month-input-wrap");
  if (startMonthWrap) startMonthWrap.style.display = showKistFields ? "" : "none";

  const imeiInput = document.getElementById("cust-imei");
  const imeiWrap = imeiInput?.closest(".barcode-input-group");
  if (imeiWrap) imeiWrap.style.display = isMobileSec ? "" : "none";

  const paidInput = document.getElementById("cust-paid-now");
  if (paidInput) paidInput.placeholder = showKistFields ? "Down Payment Today (₹)" : "Amount Paid Today (₹)";

  const heading = document.querySelector("#view-customers section.card h2");
  if (heading) {
    const labelMap = {
      mobile: "Mobile Sale / Kist Plan",
      parts: "Parts & Accessories Sale (No Kist)",
      folders: "Folder / Display Sale (No Kist)",
      general: "Direct Customer Sale (No Kist)",
      all: "Record Customer Sale"
    };
    heading.textContent = labelMap[sec] || "Record Customer Sale";
  }

  const listHeading = document.querySelector("#view-customers section.card:nth-of-type(2) h2");
  if (listHeading) {
    const listMap = {
      mobile: "Mobile Khata & Kist Schedule",
      parts: "Parts & Accessories Khata",
      folders: "Folders & Displays Khata",
      general: "General Khata Ledger",
      all: "Customer Khata"
    };
    listHeading.textContent = listMap[sec] || "Customer Khata";
  }

  const monthlyBtn = document.getElementById("cust-filter-monthly");
  if (monthlyBtn) monthlyBtn.style.display = isMobileSec ? "" : "none";
  if (!isMobileSec && customerFilter === "monthly") customerFilter = "all";

  if ((!isMobileSec || mcCustBuyerMode === "purchaser") && form) {
    const intInp = document.getElementById("cust-interest");
    const tkInp = document.getElementById("cust-total-kists");
    if (intInp) intInp.value = "0";
    if (tkInp) tkInp.value = "1";
  }
  if (isMobileSec && mcCustBuyerMode === "purchaser") {
    mcPopulateCustPurchasers(document.getElementById("cust-name")?.value || "");
  }

  const dueTh = document.querySelector("#view-customers thead th:nth-child(5)");
  if (dueTh) dueTh.textContent = isMobileSec ? "Kist Remaining" : "Balance Due";
  const planTh = document.querySelector("#view-customers thead th:nth-child(4)");
  if (planTh) planTh.textContent = isMobileSec ? "Plan & Interest" : "Sale Amount";

  document.body.classList.toggle("mc-non-mobile-khata", !isMobileSec);
}
window.mcApplyKhataSectionMode = mcApplyKhataSectionMode;

window.mcPrefillKhataNewSale = function (item) {
  if (!item) return;
  window.mcActiveKhataSection = "mobile";
  mcBindCustBuyerControls();
  toggleCustomerForm(true);
  mcSetCustBuyerMode("regular", false);

  const nameEl = document.getElementById("cust-name");
  const phoneEl = document.getElementById("cust-phone");
  const itemEl = document.getElementById("cust-item");
  const imeiEl = document.getElementById("cust-imei");
  const priceEl = document.getElementById("cust-sold-price");
  const paidEl = document.getElementById("cust-paid-now");
  const intEl = document.getElementById("cust-interest");
  const tkEl = document.getElementById("cust-total-kists");
  const deductEl = document.getElementById("deduct-stock-check");

  if (nameEl) nameEl.value = "";
  if (phoneEl) phoneEl.value = "";
  if (itemEl) itemEl.value = item.name || "";
  if (imeiEl) imeiEl.value = item.barcode || "";
  if (priceEl) priceEl.value = Number(item.sell_price) > 0 ? String(item.sell_price) : "";
  if (paidEl) paidEl.value = "";
  if (intEl) intEl.value = "0";
  if (tkEl) tkEl.value = "1";
  if (deductEl) deductEl.checked = true;

  mcApplyKhataSectionMode();
  updateKistPreview();
  window.scrollTo({ top: 0, behavior: "smooth" });
  setTimeout(() => nameEl?.focus(), 120);
};

// 4. RENDER CUSTOMER & IMEI TABLE
function renderCustomerTable() {
  mcApplyKhataSectionMode();
  customerList.innerHTML = "";
  const query = (document.getElementById("customer-search")?.value || "").toLowerCase().trim();
  const selectedMonthYM = document.getElementById("filter-month-input")?.value || "";
  const activeSec = window.mcActiveKhataSection || "all";
  const isMobileSec = activeSec === "mobile";

  const sectionedRecords =
    activeSec === "all"
      ? customerRecords
      : customerRecords.filter((rec) => inferCustomerSection(rec) === activeSec);

  const pendingRecords = sectionedRecords.filter((rec) => Number(rec.kist_remaining) > 0);
  const monthlyRecords = sectionedRecords.filter((rec) =>
    hasKistInSelectedMonth(rec, selectedMonthYM)
  );

  // Show summary banner ONLY on "Kist Pending" or "Filter by Month"
  const kistBanner = document.getElementById("kist-summary-banner");
  if (kistBanner) {
    if (customerFilter === "all") {
      kistBanner.classList.add("hidden");
    } else {
      kistBanner.classList.remove("hidden");
      const activeList = customerFilter === "monthly" ? monthlyRecords : pendingRecords;
      const totalDue = activeList.reduce((sum, rec) => sum + Number(rec.kist_remaining), 0);

      document.getElementById("kist-banner-label").innerHTML =
        customerFilter === "monthly"
          ? `Customers with Kist in <strong>${formatMonthYear(selectedMonthYM)}</strong>: <strong>${activeList.length}</strong>`
          : isMobileSec
          ? `Customers with Pending Kist: <strong>${activeList.length}</strong>`
          : `Customers with Pending Balance: <strong>${activeList.length}</strong>`;

      document.getElementById("total-kist-due").textContent = formatINR(totalDue);
    }
  }

  let recordsToShow = sectionedRecords;
  if (customerFilter === "pending") {
    recordsToShow = pendingRecords;
  } else if (customerFilter === "monthly") {
    recordsToShow = monthlyRecords;
  }

  if (query) {
    recordsToShow = recordsToShow.filter((rec) => {
      const matchName = rec.customer_name.toLowerCase().includes(query);
      const matchPhone = rec.customer_phone && rec.customer_phone.toLowerCase().includes(query);
      const matchItem = rec.item_name.toLowerCase().includes(query);
      const matchImei = rec.imei && rec.imei.toLowerCase().includes(query);
      return matchName || matchPhone || matchItem || matchImei;
    });
  }

  if (recordsToShow.length === 0) {
    customerList.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#64748b;">No matching customer records for this filter.</td></tr>`;
    return;
  }

  recordsToShow.forEach((rec) => {
    const due = Number(rec.kist_remaining);
    const hasDue = due > 0;
    const totalK = Number(rec.total_kists ?? 0);
    const paidK = Number(rec.kists_paid || 0);
    const kistsLeft = Math.max(0, totalK - paidK);
    const rate = Number(rec.interest_rate || 0);
    const perMonth = Number(rec.monthly_kist_amount || 0);

    const formattedDate = new Date(rec.sale_date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });

    const row = document.createElement("tr");
    if (hasDue) row.classList.add("low-stock");
    row.dataset.customerId = String(rec.id);
    row.dataset.customerName = String(rec.customer_name || "");

    const safePhoneHref = String(rec.customer_phone || "").replace(/[^0-9+]/g, "");
    const callButton = safePhoneHref
      ? `<a href="tel:${escapeCustAttr(safePhoneHref)}" class="call-btn" title="Call ${escapeCustAttr(rec.customer_name || "")}">📞 Call</a>`
      : "";

    const scheduleRange = rec.start_month && totalK > 0
      ? `${formatMonthYear(rec.start_month)} → ${formatMonthYear(getEndMonthStr(rec.start_month, totalK))}`
      : "";

    const recSec = inferCustomerSection(rec);
    const showKistForRow = recSec === "mobile";

    const planDetails = showKistForRow
      ? hasDue
        ? totalK === 0
          ? `<span class="plan-subtext">No Kist (0 installments) · Balance Due</span>`
          : `<span class="plan-subtext">
               ${kistsLeft} of ${totalK} Kists left (${formatINR(perMonth)}/mo) • ${rate}% Interest
               ${scheduleRange ? `<br>🗓️ ${escapeCustAttr(scheduleRange)}` : ""}
             </span>`
        : `<span class="plan-subtext">${rate > 0 ? `${rate}% Interest • ` : ""}Completed</span>`
      : hasDue
      ? `<span class="plan-subtext">Balance Due (No Kist)</span>`
      : `<span class="plan-subtext">Paid Full</span>`;

    row.dataset.section = recSec;
    const safeRecId = Number.isFinite(Number(rec.id)) ? Number(rec.id) : 0;

    row.innerHTML = `
      <td style="white-space: nowrap;">${escapeCustAttr(formattedDate)}</td>
      <td>
        <strong>${escapeCustAttr(rec.customer_name || "")}</strong>
        ${rec.customer_phone ? `<br><small style="color:var(--muted);">📞 ${escapeCustAttr(rec.customer_phone)}</small>` : ""}
      </td>
      <td>
        <strong>${escapeCustAttr(rec.item_name || "")}</strong>
        ${showKistForRow && rec.imei ? `<br><span class="imei-pill">IMEI: ${escapeCustAttr(rec.imei)}</span>` : ""}
      </td>
      <td>
        <strong>${formatINR(rec.sold_price)}</strong>
        ${planDetails}
      </td>
      <td>
        <span class="badge ${hasDue ? "badge-low" : "badge-ok"}">
          ${hasDue ? `⏳ Due: ${formatINR(due)}` : "✅ Paid Full"}
        </span>
      </td>
      <td>
        <div class="action-group">
          ${callButton}
          ${
            hasDue
              ? `<button type="button" class="kist-btn" onclick="receiveKistPayment(${safeRecId})">${showKistForRow && totalK > 0 ? "+ Receive Kist" : "+ Collect Due"}</button>`
              : ""
          }
          <button type="button" class="delete-btn" onclick="deleteCustomerRecord(${safeRecId})" title="Delete Record">🗑️</button>
        </div>
      </td>
    `;

    customerList.appendChild(row);
  });
}

// 5. SAVE NEW CUSTOMER SALE + INTEREST + KIST SCHEDULE
customerForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const custName = document.getElementById("cust-name").value.trim();
  const custPhone = document.getElementById("cust-phone").value.trim() || null;
  const itemName = document.getElementById("cust-item").value.trim();
  const imei = document.getElementById("cust-imei").value.trim() || null;
  const cashPrice = Number(document.getElementById("cust-sold-price").value);
  const downPayment = Number(document.getElementById("cust-paid-now").value);
  const interestRate = Number(document.getElementById("cust-interest").value) || 0;
  const rawKistVal = document.getElementById("cust-total-kists").value;
  const totalKists = rawKistVal === "" ? 0 : Math.max(0, Math.round(Number(rawKistVal) || 0));
  const startMonth = document.getElementById("cust-start-month").value || null;
  const shouldDeductStock = document.getElementById("deduct-stock-check").checked;

  const activeSec = window.mcActiveKhataSection === "all" ? "mobile" : (window.mcActiveKhataSection || "mobile");
  const isMobileSec = activeSec === "mobile";
  const isFixedPurchaser = isMobileSec && mcCustBuyerMode === "purchaser";
  const effectiveInterest = isMobileSec && !isFixedPurchaser && totalKists > 0 ? interestRate : 0;
  const effectiveKists = isMobileSec && !isFixedPurchaser ? totalKists : 0;
  const effectiveStartMonth = isMobileSec && !isFixedPurchaser && totalKists > 0 ? startMonth : null;

  if (isFixedPurchaser && custName && typeof window.mcAddSectionSaler === "function") {
    const existingList = mcGetMobilePurchasersList();
    const matched = existingList.find(
      (p) => String(p.name || "").trim().toLowerCase() === custName.toLowerCase()
    );
    if (!matched) {
      window.mcAddSectionSaler("mobile", { name: custName, phone: custPhone || "", role: "purchaser" });
    } else if (custPhone && !matched.phone) {
      window.mcAddSectionSaler("mobile", { name: matched.name, phone: custPhone, role: matched.role || "purchaser" });
    }
  }

  const principal = Math.max(0, cashPrice - downPayment);
  const interestAmount = Math.round((principal * effectiveInterest) / 100);
  const totalPayableWithInterest = cashPrice + interestAmount;
  const remainingKist = principal + interestAmount;
  const monthlyKistAmount = remainingKist > 0 && effectiveKists > 0 ? Math.ceil(remainingKist / effectiveKists) : 0;

  const newRecordPayload = {
    customer_name: custName,
    customer_phone: custPhone,
    item_name: itemName,
    imei: isMobileSec ? imei : null,
    sold_price: totalPayableWithInterest,
    kist_remaining: remainingKist,
    interest_rate: effectiveInterest,
    total_kists: effectiveKists,
    kists_paid: 0,
    monthly_kist_amount: monthlyKistAmount,
    start_month: effectiveStartMonth
  };

  let insertedId = null;
  // Fixed Mobile Purchaser sales are Udhar/Account — keep ONLY in Bills (do NOT create a Khata/Kist entry)
  if (!isFixedPurchaser) {
    const { data: insData, error } = await db.from("customer_sales").insert([newRecordPayload]).select();

    if (error) {
      // Graceful local fallback if Supabase isn't configured or offline
      insertedId = -Date.now();
      customerRecords.unshift({
        id: insertedId,
        _isSample: true,
        sale_date: new Date().toISOString(),
        section: activeSec,
        ...newRecordPayload
      });
      syncCustomerRecordsGlobal();
      saveCustomerSectionTag(insertedId, custName, itemName, activeSec);
    } else {
      insertedId = Array.isArray(insData) && insData[0] ? insData[0].id : null;
      saveCustomerSectionTag(insertedId, custName, itemName, activeSec);
    }
  }

  if (shouldDeductStock && typeof inventory !== "undefined") {
    const matchedStock = inventory.find(
      (item) => item.name.toLowerCase() === itemName.toLowerCase()
    );
    if (matchedStock && matchedStock.stock > 0) {
      await changeStock(matchedStock.id, -1);
    }
  }

  let autoBillNo = "";
  if (typeof window.mcAutoCreateBillFromExternal === "function") {
    try {
      const noteParts = [
        isFixedPurchaser ? "Fixed Mobile Purchaser" : "",
        imei ? `IMEI: ${imei}` : "",
        remainingKist > 0
          ? isFixedPurchaser
            ? `Paid: ₹${downPayment} · Udhar Due: ₹${remainingKist}`
            : `Down: ₹${downPayment} · Kist Due: ₹${remainingKist}`
          : "Paid Full"
      ].filter(Boolean);
      const savedTx = await window.mcAutoCreateBillFromExternal({
        type: "sale",
        partyName: custName,
        partyPhone: custPhone || "",
        items: [{ name: itemName, qty: 1, rate: totalPayableWithInterest }],
        totalAmount: totalPayableWithInterest,
        paymentMethod: remainingKist > 0 ? (isFixedPurchaser ? "Udhar / Account" : "Kist / Khata") : "Cash",
        notes: noteParts.join(" · ")
      });
      autoBillNo = savedTx?.billNumber || "";
    } catch {}
  }

  customerForm.reset();
  mcSetCustBuyerMode("regular", false);
  document.getElementById("cust-interest").value = "0";
  document.getElementById("cust-total-kists").value = "0";
  document.getElementById("deduct-stock-check").checked = true;
  document.getElementById("cust-start-month").value = "";
  initDefaultMonths();
  updateKistPreview();
  toggleCustomerForm(false);
  loadCustomerRecords();
  if (typeof window.mcShowToast === "function") {
    if (isFixedPurchaser) {
      window.mcShowToast(
        autoBillNo
          ? `✅ Saved to Bills (${autoBillNo}) — settle Udhar in Bills`
          : `✅ Saved sale for ${custName} in Bills`
      );
    } else {
      window.mcShowToast(
        autoBillNo
          ? `✅ Khata saved & Sale Bill ${autoBillNo} created`
          : `✅ Khata record saved for ${custName}`
      );
    }
  }
});

// Helper used by 2nd-Hand Phone Sell Modal when selling on Kist (same logic as new phones)
window.mcCreateMobileKhataFrom2ndHand = async function (opts = {}) {
  const custName = String(opts.customerName || "").trim();
  if (!custName) return { ok: false, error: "Missing buyer name" };
  const custPhone = String(opts.customerPhone || "").trim() || null;
  const itemName = String(opts.itemName || "").trim();
  const imei = String(opts.imei || "").trim() || null;
  const cashPrice = Math.max(0, Number(opts.cashPrice) || 0);
  const downPayment = Math.max(0, Number(opts.downPayment) || 0);
  const interestRate = Math.max(0, Number(opts.interestRate) || 0);
  const totalKists = Math.max(1, Math.round(Number(opts.totalKists) || 1));
  const startMonth = opts.startMonth ? String(opts.startMonth).trim() : null;

  const principal = Math.max(0, cashPrice - downPayment);
  const interestAmount = Math.round((principal * interestRate) / 100);
  const totalPayableWithInterest = cashPrice + interestAmount;
  const remainingKist = principal + interestAmount;
  const monthlyKistAmount = remainingKist > 0 ? Math.ceil(remainingKist / totalKists) : 0;

  const newRecordPayload = {
    customer_name: custName,
    customer_phone: custPhone,
    item_name: itemName,
    imei: imei,
    sold_price: totalPayableWithInterest,
    kist_remaining: remainingKist,
    interest_rate: interestRate,
    total_kists: totalKists,
    kists_paid: 0,
    monthly_kist_amount: monthlyKistAmount,
    start_month: startMonth
  };

  let insertedId = null;
  const { data: insData, error } = await db.from("customer_sales").insert([newRecordPayload]).select();
  if (error) {
    insertedId = -Date.now();
    customerRecords.unshift({
      id: insertedId,
      _isSample: true,
      sale_date: new Date().toISOString(),
      section: "mobile",
      ...newRecordPayload
    });
    syncCustomerRecordsGlobal();
    saveCustomerSectionTag(insertedId, custName, itemName, "mobile");
  } else {
    insertedId = Array.isArray(insData) && insData[0] ? insData[0].id : null;
    saveCustomerSectionTag(insertedId, custName, itemName, "mobile");
  }
  try {
    loadCustomerRecords();
  } catch {}
  return {
    ok: true,
    id: insertedId,
    principal,
    interestAmount,
    totalPayableWithInterest,
    remainingKist,
    monthlyKistAmount
  };
};

// Shared persistence helper used by both Smart Receive Kist modal and fallback prompt
async function mcPersistKistPayment({
  recId = null,
  customerName = "",
  amount = 0,
  isoDate = "",
  appliedPenalty = 0,
  fallbackDue = 0
} = {}) {
  const paidAmount = Number(amount);
  if (isNaN(paidAmount) || paidAmount <= 0) {
    return { ok: false, error: "Please enter a valid positive rupee amount." };
  }

  const penaltyAmt = Math.max(0, Number(appliedPenalty) || 0);
  const paymentIso =
    isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
      ? isoDate
      : new Date().toISOString().split("T")[0];

  const rec = mcFindCustomerRecord(recId, customerName);
  const currentDue = rec ? Number(rec.kist_remaining || 0) : Math.max(0, Number(fallbackDue) || 0);
  const newRemaining = Math.max(0, currentDue + penaltyAmt - paidAmount);
  const totalK = rec ? Math.max(1, Number(rec.total_kists || 1)) : 1;
  const newKistsPaid = rec
    ? newRemaining === 0
      ? totalK
      : Math.min(totalK, Number(rec.kists_paid || 0) + 1)
    : 1;

  if (!rec) {
    return {
      ok: true,
      rec: null,
      newRemaining,
      newKistsPaid,
      paymentIso,
      isLocalOnly: true
    };
  }

  if (rec._isSample || Number(rec.id) < 0) {
    rec.kist_remaining = newRemaining;
    rec.kists_paid = newKistsPaid;
    rec.last_kist_paid_date = paymentIso;
    syncCustomerRecordsGlobal();
    renderCustomerTable();
    return { ok: true, rec, newRemaining, newKistsPaid, paymentIso, isSample: true };
  }

  const { error } = await db
    .from("customer_sales")
    .update({
      kist_remaining: newRemaining,
      kists_paid: newKistsPaid,
      last_kist_paid_date: paymentIso
    })
    .eq("id", rec.id);

  if (error) {
    return { ok: false, error: error.message || "Error updating Kist." };
  }

  rec.kist_remaining = newRemaining;
  rec.kists_paid = newKistsPaid;
  rec.last_kist_paid_date = paymentIso;
  syncCustomerRecordsGlobal();
  await loadCustomerRecords();
  return { ok: true, rec, newRemaining, newKistsPaid, paymentIso };
}
window.mcPersistKistPayment = mcPersistKistPayment;

// 6. RECEIVE A KIST (INSTALLMENT) PAYMENT & INCREMENT KISTS PAID
async function receiveKistPayment(id) {
  const rec = mcFindCustomerRecord(id);
  if (!rec) return;

  const currentDue = Number(rec.kist_remaining);
  const suggestedMonthly = Number(rec.monthly_kist_amount) || currentDue;

  if (typeof window.openSmartReceiveKistModal === "function") {
    window.openSmartReceiveKistModal(rec.customer_name, currentDue, suggestedMonthly, rec.id);
    return;
  }

  const defaultAmount = Math.min(currentDue, suggestedMonthly);
  const input = prompt(
    `Customer: ${rec.customer_name}\nRemaining Balance: ₹${currentDue} (Monthly Kist: ₹${suggestedMonthly})\n\nEnter Kist amount received today (₹):`,
    defaultAmount
  );

  if (input === null) return;
  const paidAmount = Number(input);

  if (isNaN(paidAmount) || paidAmount <= 0) {
    alert("Please enter a valid positive rupee amount.");
    return;
  }

  const res = await mcPersistKistPayment({
    recId: rec.id,
    customerName: rec.customer_name,
    amount: paidAmount,
    isoDate: new Date().toISOString().split("T")[0],
    appliedPenalty: 0,
    fallbackDue: currentDue
  });

  if (!res.ok) {
    alert("Error updating Kist: " + res.error);
  }
}

// 7. DELETE CUSTOMER RECORD
async function deleteCustomerRecord(id) {
  if (typeof window.mcGetEffectivePermissions === "function" && window.mcGetEffectivePermissions().canDelete === false) {
    if (typeof window.mcShowToast === "function") window.mcShowToast("Only Shop Admin can delete customer records.", true);
    return;
  }
  const rec = customerRecords.find((r) => String(r.id) === String(id));
  const label = rec ? `"${rec.customer_name}" (${rec.item_name})` : `record #${id}`;

  const confirmed =
    typeof window.mcConfirmAction === "function"
      ? await window.mcConfirmAction(`Delete customer record for ${label}?`)
      : true;
  if (!confirmed) return;

  if (rec?._isSample || Number(id) < 0) {
    customerRecords = customerRecords.filter((r) => String(r.id) !== String(id));
    syncCustomerRecordsGlobal();
    renderCustomerTable();
    if (typeof window.mcShowToast === "function") window.mcShowToast(`Removed ${label}`);
    return;
  }

  const { error } = await db.from("customer_sales").delete().eq("id", id);
  if (error) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Error deleting record: " + error.message, true);
    }
    return;
  }

  loadCustomerRecords();
}

window.renderCustomerTable = renderCustomerTable;
window.loadCustomerRecords = loadCustomerRecords;
window.receiveKistPayment = receiveKistPayment;
window.escapeCustAttr = escapeCustAttr;
window.mcPersistNewDirectSaleRecord = async function (payload, section) {
  const sec = ["mobile", "parts", "folders", "general"].includes(section) ? section : "general";
  const isMobileSec = sec === "mobile";
  const cleanPayload = {
    customer_name: String(payload.customer_name || "").trim(),
    customer_phone: payload.customer_phone ? String(payload.customer_phone).trim() : null,
    item_name: String(payload.item_name || "").trim(),
    imei: isMobileSec && payload.imei ? String(payload.imei).trim() : null,
    sold_price: Math.max(0, Number(payload.sold_price) || 0),
    kist_remaining: Math.max(0, Number(payload.kist_remaining) || 0),
    interest_rate: isMobileSec && Number(payload.total_kists) > 0 ? Math.max(0, Number(payload.interest_rate) || 0) : 0,
    total_kists: isMobileSec ? Math.max(0, Math.round(Number(payload.total_kists) || 0)) : 0,
    kists_paid: 0,
    monthly_kist_amount: Number(payload.total_kists) > 0 ? Math.max(0, Number(payload.monthly_kist_amount) || 0) : 0,
    start_month: isMobileSec && Number(payload.total_kists) > 0 ? (payload.start_month || null) : null
  };

  let savedRec = null;
  try {
    const { data, error } = await db.from("customer_sales").insert([cleanPayload]).select();
    if (!error && Array.isArray(data) && data[0]) {
      savedRec = { ...data[0], section: sec };
      saveCustomerSectionTag(savedRec.id, cleanPayload.customer_name, cleanPayload.item_name, sec);
    }
  } catch {}

  if (!savedRec) {
    const localId = -Date.now();
    savedRec = {
      id: localId,
      _isSample: true,
      sale_date: new Date().toISOString(),
      section: sec,
      ...cleanPayload
    };
    customerRecords.unshift(savedRec);
    syncCustomerRecordsGlobal();
    saveCustomerSectionTag(localId, cleanPayload.customer_name, cleanPayload.item_name, sec);
  } else {
    customerRecords.unshift(savedRec);
    syncCustomerRecordsGlobal();
  }

  return savedRec;
};

// Initialize default month fields on startup
initDefaultMonths();