// Dedicated Delhi Order Review & PhonePe-Style Branded PDF Statement Generator
let pendingDelhiOrderItems = [];

function formatPdfCurrency(amount) {
  const num = Number(amount || 0);
  return num > 0 ? "Rs. " + num.toLocaleString("en-IN") : "—";
}

function getLogoBase64() {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.onload = function () {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL("image/png"));
      } catch (e) {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = "logo.png";
  });
}

// Step 1: Open the Interactive Order Quantity Review Modal
function exportDelhiPurchasePDF() {
  const searchQuery = document.getElementById("table-search").value.toLowerCase().trim();
  let itemsToOrder = inventory.filter((item) => item.stock <= item.min_limit);

  if (currentCategory !== "all") {
    itemsToOrder = itemsToOrder.filter(
      (item) => (item.category || "Other") === currentCategory
    );
  }

  if (searchQuery) {
    itemsToOrder = itemsToOrder.filter((item) => {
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

  if (itemsToOrder.length === 0) {
    alert("No low-stock items in the Delhi Purchase List to export!");
    return;
  }

  // Prepare editable draft list with suggested default quantities
  pendingDelhiOrderItems = itemsToOrder.map((item) => ({
    ...item,
    orderQty: Math.max(1, item.min_limit * 2 - item.stock)
  }));

  renderDelhiOrderModalList();
  document.getElementById("delhi-order-modal").classList.remove("hidden");
}

function closeDelhiOrderModal() {
  document.getElementById("delhi-order-modal").classList.add("hidden");
}

function renderDelhiOrderModalList() {
  const container = document.getElementById("delhi-order-list");
  container.innerHTML = "";

  pendingDelhiOrderItems.forEach((item, index) => {
    const boxTag = item.box_serial ? `<span class="box-badge" style="margin-right:6px;">Box #${item.box_serial}</span>` : "";
    const rateText = Number(item.buy_price) > 0 ? ` • Rate: ₹${Number(item.buy_price).toLocaleString("en-IN")}` : "";

    const row = document.createElement("div");
    row.className = "delhi-order-row" + (item.orderQty === 0 ? " skipped-row" : "");
    row.innerHTML = `
      <div class="delhi-order-info">
        <div class="delhi-order-title">${boxTag}<strong>${item.name}</strong></div>
        <div class="delhi-order-meta">In Stock: ${item.stock} pcs${rateText}</div>
      </div>
      <div class="delhi-qty-stepper">
        <button type="button" class="limit-btn" onclick="stepOrderQty(${index}, -1)">-</button>
        <input 
          type="number" 
          min="0" 
          value="${item.orderQty}" 
          onchange="setOrderQty(${index}, this.value)"
          class="order-qty-input"
        />
        <button type="button" class="limit-btn" onclick="stepOrderQty(${index}, 1)">+</button>
      </div>
    `;
    container.appendChild(row);
  });

  updateDelhiOrderModalTotals();
}

function stepOrderQty(index, delta) {
  const current = pendingDelhiOrderItems[index].orderQty;
  pendingDelhiOrderItems[index].orderQty = Math.max(0, current + delta);
  renderDelhiOrderModalList();
}

function setOrderQty(index, rawValue) {
  const parsed = parseInt(rawValue, 10);
  pendingDelhiOrderItems[index].orderQty = isNaN(parsed) || parsed < 0 ? 0 : parsed;
  renderDelhiOrderModalList();
}

function updateDelhiOrderModalTotals() {
  const activeItems = pendingDelhiOrderItems.filter((i) => i.orderQty > 0);
  const totalUnits = activeItems.reduce((sum, i) => sum + i.orderQty, 0);
  const totalBudget = activeItems.reduce(
    (sum, i) => sum + i.orderQty * Number(i.buy_price || 0),
    0
  );

  document.getElementById("modal-order-items").textContent = activeItems.length;
  document.getElementById("modal-order-units").textContent = totalUnits;
  document.getElementById("modal-order-budget").textContent =
    "₹" + totalBudget.toLocaleString("en-IN");
}

// Step 2: Generate & Share the Branded PDF with the Edited Quantities
async function confirmAndGenerateDelhiPDF() {
  const finalItems = pendingDelhiOrderItems.filter((item) => item.orderQty > 0);

  if (finalItems.length === 0) {
    alert("Please keep at least 1 item with quantity greater than 0 to generate a PDF.");
    return;
  }

  closeDelhiOrderModal();

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // 1. Top PhonePe-Style Royal Indigo Branded Header Banner
  doc.setFillColor(49, 46, 129);
  doc.rect(0, 0, pageWidth, 38, "F");

  // Gold Accent Bar
  doc.setFillColor(234, 179, 8);
  doc.rect(0, 38, pageWidth, 1.5, "F");

  const logoData = await getLogoBase64();
  let textStartX = 14;
  if (logoData) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(14, 7, 24, 24, 4, 4, "F");
    doc.addImage(logoData, "PNG", 15.5, 8.5, 21, 21);
    textStartX = 43;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("MOBILE CLINIC", textStartX, 17);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(224, 231, 255);
  doc.text("Delhi Wholesale Purchase & Restock Statement", textStartX, 24);

  const now = new Date();
  const dateStr = now.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
  const timeStr = now.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit"
  });

  doc.setFontSize(9);
  doc.text(`Generated: ${dateStr} at ${timeStr}`, textStartX, 30.5);

  // 2. Summary Stat Strip using Edited Quantities
  let totalOrderUnits = 0;
  let totalEstCost = 0;

  const tableRows = finalItems.map((item, idx) => {
    const orderQty = item.orderQty;
    const lineCost = orderQty * Number(item.buy_price || 0);
    totalOrderUnits += orderQty;
    totalEstCost += lineCost;

    const itemTitle =
      item.category === "Folder" && item.compatible_models
        ? `${item.name}\n(Fits: ${item.compatible_models})`
        : item.name;

    return [
      idx + 1,
      item.box_serial ? `Box #${item.box_serial}` : "—",
      itemTitle,
      item.category || "Other",
      `${item.stock} pcs`,
      `${orderQty} pcs`,
      formatPdfCurrency(item.buy_price),
      formatPdfCurrency(lineCost)
    ];
  });

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 45, pageWidth - 28, 18, 3, 3, "FD");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(`Total Items: ${finalItems.length}`, 20, 55.5);
  doc.text(`Total Units to Buy: ${totalOrderUnits} pcs`, 76, 55.5);
  doc.setTextColor(79, 70, 229);
  doc.text(`Est. Budget: ${formatPdfCurrency(totalEstCost)}`, 142, 55.5);

  // 3. Clean AutoTable Grid
  doc.autoTable({
    startY: 68,
    head: [["#", "Box", "Item / Compatible Models", "Category", "In Stock", "Order Qty", "Buy Rate", "Est. Total"]],
    body: tableRows,
    theme: "grid",
    headStyles: {
      fillColor: [79, 70, 229],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
      halign: "left"
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59],
      cellPadding: 3
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { cellWidth: 9, halign: "center" },
      1: { cellWidth: 18, fontStyle: "bold" },
      2: { cellWidth: 56 },
      3: { cellWidth: 23 },
      4: { cellWidth: 16, halign: "center" },
      5: { cellWidth: 18, halign: "center", fontStyle: "bold", textColor: [220, 38, 38] },
      6: { cellWidth: 20, halign: "right" },
      7: { cellWidth: 22, halign: "right", fontStyle: "bold" }
    },
    didDrawPage: function (data) {
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Mobile Clinic Inventory System • Page ${data.pageNumber}`,
        14,
        pageHeight - 8
      );
    }
  });

  const fileName = `Mobile_Clinic_Delhi_List_${now.toISOString().slice(0, 10)}.pdf`;
  const pdfBlob = doc.output("blob");
  const pdfFile = new File([pdfBlob], fileName, { type: "application/pdf" });

  // 4. Direct Mobile Share Sheet OR Desktop Download
  if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
    try {
      await navigator.share({
        title: "Mobile Clinic - Delhi Purchase List",
        text: `Mobile Clinic Delhi Purchase List (${finalItems.length} items, ${totalOrderUnits} pcs)`,
        files: [pdfFile]
      });
      return;
    } catch (err) {
      // Fallback to download if share sheet is dismissed
    }
  }

  doc.save(fileName);
}