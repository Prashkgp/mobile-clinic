// =========================================================
// MOBILE CLINIC — SERVER-SIDE PAGINATION & DIRECT SEARCH
// (Handles 50,000+ Inventory & Customer Khata Rows Smoothly)
// =========================================================
const MC_PAGE_SIZE = 100;

const mcPaginationState = {
  inventory: {
    page: 1,
    totalCount: 0,
    searchQuery: "",
    active: false
  },
  customers: {
    page: 1,
    totalCount: 0,
    searchQuery: "",
    active: false
  }
};

function getSupabaseClient() {
  return window.supabaseClient || window._supabase || window.sb || null;
}

function initServerPagination() {
  const client = getSupabaseClient();
  if (!client || typeof client.from !== "function") return;

  setupInventoryPagination(client);
  setupCustomerPagination(client);
}

// =========================================================
// 1. INVENTORY TABLE SERVER-SIDE PAGINATION + SEARCH
// =========================================================
function setupInventoryPagination(client) {
  const invTable =
    document.getElementById("inventory-table") ||
    document.querySelector("#inventory-section table") ||
    document.querySelector("table");

  if (!invTable) return;

  // Inject Pagination Bar below Inventory Table
  if (!document.getElementById("inv-pagination-bar")) {
    const bar = document.createElement("div");
    bar.id = "inv-pagination-bar";
    bar.className = "mc-pagination-bar";
    bar.innerHTML = `
      <button type="button" class="mc-page-btn" id="inv-prev-btn" onclick="changeInventoryPage(-1)">← Prev</button>
      <span class="mc-page-info" id="inv-page-info">Page 1 • Loading...</span>
      <button type="button" class="mc-page-btn" id="inv-next-btn" onclick="changeInventoryPage(1)">Next →</button>
    `;
    invTable.insertAdjacentElement("afterend", bar);
  }

  // Hook Inventory Search Input for Direct Supabase Querying
  const searchInput =
    document.getElementById("table-search") ||
    document.getElementById("inventory-search");

  if (searchInput && !searchInput.dataset.paginatedBound) {
    searchInput.dataset.paginatedBound = "true";
    let searchTimer = null;

    searchInput.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        mcPaginationState.inventory.searchQuery = searchInput.value.trim();
        mcPaginationState.inventory.page = 1;
        fetchInventoryPage();
      }, 280);
    });
  }

  // Expose global refresh hook so add/edit/delete actions reload current page cleanly
  window.refreshCurrentInventoryPage = fetchInventoryPage;
  fetchInventoryPage();
}

async function fetchInventoryPage() {
  const client = getSupabaseClient();
  if (!client) return;

  const state = mcPaginationState.inventory;
  const from = (state.page - 1) * MC_PAGE_SIZE;
  const to = from + MC_PAGE_SIZE - 1;

  const infoEl = document.getElementById("inv-page-info");
  const prevBtn = document.getElementById("inv-prev-btn");
  const nextBtn = document.getElementById("inv-next-btn");

  if (infoEl) infoEl.textContent = `Loading Page ${state.page}...`;

  try {
    let query = client
      .from("products")
      .select("*", { count: "exact" })
      .order("id", { ascending: false })
      .range(from, to);

    if (state.searchQuery) {
      const q = state.searchQuery.replace(/[,%()]/g, " ").trim();
      query = query.or(
        `name.ilike.%${q}%,barcode.ilike.%${q}%,box_no.ilike.%${q}%,category.ilike.%${q}%`
      );
    }

    const { data, count, error } = await query;
    if (error) throw error;

    state.totalCount = count || 0;
    const totalPages = Math.max(1, Math.ceil(state.totalCount / MC_PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;

    // Render into your existing table renderer if available, otherwise standard row renderer
    if (typeof window.renderInventoryRows === "function") {
      window.renderInventoryRows(data || []);
    } else if (typeof window.displayProducts === "function") {
      window.displayProducts(data || []);
    } else {
      renderFallbackInventoryRows(data || []);
    }

    if (infoEl) {
      infoEl.textContent = `Page ${state.page} of ${totalPages} (${state.totalCount.toLocaleString("en-IN")} items)`;
    }
    if (prevBtn) prevBtn.disabled = state.page <= 1;
    if (nextBtn) nextBtn.disabled = state.page >= totalPages;
  } catch (err) {
    console.warn("Inventory pagination fallback:", err);
  }
}

function changeInventoryPage(delta) {
  const state = mcPaginationState.inventory;
  const totalPages = Math.max(1, Math.ceil(state.totalCount / MC_PAGE_SIZE));
  const nextPage = state.page + delta;
  if (nextPage < 1 || nextPage > totalPages) return;

  state.page = nextPage;
  fetchInventoryPage();

  const invTable = document.getElementById("inventory-table") || document.querySelector("table");
  if (invTable) invTable.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderFallbackInventoryRows(items) {
  const tbody = document.getElementById("inventory-body") || document.querySelector("tbody");
  if (!tbody) return;

  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:18px; color:var(--muted);">No matching items found.</td></tr>`;
    return;
  }

  tbody.innerHTML = items
    .map((item) => {
      const isLow = Number(item.stock) <= Number(item.alert_limit || 2);
      return `
        <tr class="${isLow ? "low-stock-row" : ""}">
          <td><strong>${escapeHtml(item.name || "")}</strong><br/><small style="color:var(--muted);">${escapeHtml(item.barcode || "")}</small></td>
          <td>${escapeHtml(item.box_no || "-")}</td>
          <td><span class="stock-pill ${isLow ? "low" : ""}">${item.stock ?? 0}</span></td>
          <td>₹${Number(item.delhi_price || 0).toLocaleString("en-IN")}</td>
          <td>₹${Number(item.price || 0).toLocaleString("en-IN")}</td>
          <td>${item.alert_limit ?? 2}</td>
          <td>
            <button type="button" class="edit-btn" onclick="editProduct && editProduct(${item.id})" aria-label="Edit">Edit</button>
            <button type="button" class="delete-btn" onclick="deleteProduct && deleteProduct(${item.id})" aria-label="Delete">Delete</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

// =========================================================
// 2. CUSTOMER KHATA / KIST TABLE SERVER-SIDE PAGINATION
// =========================================================
function setupCustomerPagination(client) {
  const custTable =
    document.getElementById("customer-table") ||
    document.querySelector("#customer-section table") ||
    document.querySelector("#khata-section table");

  if (!custTable) return;

  if (!document.getElementById("cust-pagination-bar")) {
    const bar = document.createElement("div");
    bar.id = "cust-pagination-bar";
    bar.className = "mc-pagination-bar";
    bar.innerHTML = `
      <button type="button" class="mc-page-btn" id="cust-prev-btn" onclick="changeCustomerPage(-1)">← Prev</button>
      <span class="mc-page-info" id="cust-page-info">Page 1 • Loading...</span>
      <button type="button" class="mc-page-btn" id="cust-next-btn" onclick="changeCustomerPage(1)">Next →</button>
    `;
    custTable.insertAdjacentElement("afterend", bar);
  }

  const custSearchInput =
    document.getElementById("customer-search") ||
    document.getElementById("khata-search");

  if (custSearchInput && !custSearchInput.dataset.paginatedBound) {
    custSearchInput.dataset.paginatedBound = "true";
    let custTimer = null;

    custSearchInput.addEventListener("input", () => {
      clearTimeout(custTimer);
      custTimer = setTimeout(() => {
        mcPaginationState.customers.searchQuery = custSearchInput.value.trim();
        mcPaginationState.customers.page = 1;
        fetchCustomerPage();
      }, 280);
    });
  }

  window.refreshCurrentCustomerPage = fetchCustomerPage;
  fetchCustomerPage();
}

async function fetchCustomerPage() {
  const client = getSupabaseClient();
  if (!client) return;

  const state = mcPaginationState.customers;
  const from = (state.page - 1) * MC_PAGE_SIZE;
  const to = from + MC_PAGE_SIZE - 1;

  const infoEl = document.getElementById("cust-page-info");
  const prevBtn = document.getElementById("cust-prev-btn");
  const nextBtn = document.getElementById("cust-next-btn");

  if (infoEl) infoEl.textContent = `Loading Page ${state.page}...`;

  try {
    let query = client
      .from("customer_sales")
      .select("*", { count: "exact" })
      .order("id", { ascending: false })
      .range(from, to);

    if (state.searchQuery) {
      const q = state.searchQuery.replace(/[,%()]/g, " ").trim();
      query = query.or(
        `customer_name.ilike.%${q}%,phone.ilike.%${q}%,imei.ilike.%${q}%,item_name.ilike.%${q}%`
      );
    }

    const { data, count, error } = await query;
    if (error) throw error;

    state.totalCount = count || 0;
    const totalPages = Math.max(1, Math.ceil(state.totalCount / MC_PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;

    if (typeof window.renderCustomerRows === "function") {
      window.renderCustomerRows(data || []);
    } else if (typeof window.displayCustomers === "function") {
      window.displayCustomers(data || []);
    }

    if (infoEl) {
      infoEl.textContent = `Page ${state.page} of ${totalPages} (${state.totalCount.toLocaleString("en-IN")} records)`;
    }
    if (prevBtn) prevBtn.disabled = state.page <= 1;
    if (nextBtn) nextBtn.disabled = state.page >= totalPages;
  } catch (err) {
    console.warn("Customer pagination fallback:", err);
  }
}

function changeCustomerPage(delta) {
  const state = mcPaginationState.customers;
  const totalPages = Math.max(1, Math.ceil(state.totalCount / MC_PAGE_SIZE));
  const nextPage = state.page + delta;
  if (nextPage < 1 || nextPage > totalPages) return;

  state.page = nextPage;
  fetchCustomerPage();

  const custTable = document.getElementById("customer-table") || document.querySelector("#customer-section table");
  if (custTable) custTable.scrollIntoView({ behavior: "smooth", block: "start" });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(initServerPagination, 250);
});