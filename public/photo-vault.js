// =========================================================
// MOBILE CLINIC — BILLS & CHEQUES PHOTO VAULT
// + SHARE FROM GALLERY / ALBUMS DESTINATION PICKER
// Uses IndexedDB so edited photos never hit localStorage limits
// =========================================================
(function () {
  const DB_NAME = "mc_photo_vault_db_v1";
  const STORE_NAME = "entries";
  const DB_VERSION = 1;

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
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast(msg, isError);
    }
  }

  function localTodayIso() {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  }

  function isoToDmy(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${String(m[3]).padStart(2, "0")}/${String(m[2]).padStart(2, "0")}/${m[1]}`;
    const n = new Date();
    return `${String(n.getDate()).padStart(2, "0")}/${String(n.getMonth() + 1).padStart(2, "0")}/${n.getFullYear()}`;
  }

  function fmtInr(num) {
    const n = Number(num) || 0;
    return n > 0 ? "₹" + Math.round(n).toLocaleString("en-IN") : "";
  }

  function openVaultDb() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("Photo storage not supported in this browser."));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("createdAt", "createdAt", { unique: false });
          store.createIndex("category", "category", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Could not open photo vault."));
    });
  }

  async function vaultGetAll() {
    const db = await openVaultDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function vaultPut(entry) {
    const db = await openVaultDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).put(entry);
      req.onsuccess = () => resolve(entry);
      req.onerror = () => reject(req.error);
    });
  }

  async function vaultDelete(id) {
    const db = await openVaultDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  function fileToCompressedDataUrl(file, maxDim = 1400, quality = 0.84) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          try {
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (w > maxDim || h > maxDim) {
              const scale = maxDim / Math.max(w, h);
              w = Math.round(w * scale);
              h = Math.round(h * scale);
            }
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(c.toDataURL("image/jpeg", quality));
          } catch (err) {
            resolve(String(reader.result || ""));
          }
        };
        img.onerror = () => resolve(String(reader.result || ""));
        img.src = String(reader.result || "");
      };
      reader.onerror = () => reject(new Error("Could not read image."));
      reader.readAsDataURL(file);
    });
  }

  function dataUrlToFile(dataUrl, filename) {
    const parts = String(dataUrl || "").split(",");
    const mimeMatch = (parts[0] || "").match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
    const bin = atob(parts[1] || "");
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new File([arr], filename, { type: mime });
  }

  async function shareEntryOnWhatsApp(entry) {
    const captionLines = [
      `*Mobile Clinic — ${entry.category === "cheque" ? "Cheque" : "Bill / Receipt"}*`,
      entry.partyName ? `Party: ${entry.partyName}` : "",
      entry.amount ? `Amount: ₹${Math.round(Number(entry.amount)).toLocaleString("en-IN")}` : "",
      entry.date ? `Date: ${entry.date}` : "",
      entry.chequeNo ? `Cheque #: ${entry.chequeNo}` : "",
      entry.bankName ? `Bank: ${entry.bankName}` : "",
      entry.category === "cheque" && entry.status ? `Status: ${entry.status}` : "",
      entry.note ? `Note: ${entry.note}` : ""
    ].filter(Boolean);
    const text = captionLines.join("\n");
    try {
      const file = dataUrlToFile(entry.dataUrl, `${entry.category}_${entry.id}.jpg`);
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: entry.partyName || "Mobile Clinic", text });
        return;
      }
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  function openFullscreenPreview(entry) {
    document.getElementById("mc-pv-zoom-modal")?.remove();
    const wrap = document.createElement("div");
    wrap.id = "mc-pv-zoom-modal";
    wrap.style.cssText = "position:fixed; inset:0; z-index:10320; background:rgba(0,0,0,0.92); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:14px;";
    wrap.innerHTML = `
      <div style="width:100%; max-width:560px; display:flex; justify-content:space-between; align-items:center; color:#fff; margin-bottom:10px; gap:8px;">
        <div style="min-width:0;">
          <div style="font-size:14px; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(entry.partyName || (entry.category === "cheque" ? "Cheque" : "Bill Photo"))}</div>
          <div style="font-size:11.5px; color:#cbd5e1;">${esc(entry.date || "")}${entry.amount ? ` · ${fmtInr(entry.amount)}` : ""}</div>
        </div>
        <button type="button" id="mc-pv-zoom-close" style="border:none; width:36px; height:36px; border-radius:10px; background:rgba(255,255,255,0.16); color:#fff; font-weight:800; font-size:16px; cursor:pointer; flex-shrink:0;">✕</button>
      </div>
      <img src="${esc(entry.dataUrl)}" alt="Preview" style="max-width:100%; max-height:78vh; border-radius:12px; object-fit:contain; background:#111;" />
    `;
    document.body.appendChild(wrap);
    wrap.onclick = (e) => { if (e.target === wrap) wrap.remove(); };
    document.getElementById("mc-pv-zoom-close").onclick = () => wrap.remove();
  }

  // =========================================================
  // 1. SHARE DESTINATION MODAL (from Phone Gallery / Albums)
  // =========================================================
  window.mcOpenShareDestinationModal = async function (file, presetCategory = "") {
    if (!file) return;
    document.getElementById("mc-share-dest-modal")?.remove();
    let dataUrl = "";
    try {
      dataUrl = await fileToCompressedDataUrl(file);
    } catch (err) {
      toast(err?.message || "Could not load shared image.", true);
      return;
    }

    const dark = isDark();
    const cardBg = dark ? "#111827" : "#ffffff";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const borderCol = dark ? "#1f2937" : "#e2e8f0";
    const mutedCol = dark ? "#94a3b8" : "#64748b";
    const todayIso = localTodayIso();

    let step = presetCategory || "choose"; // "choose" | "bill" | "cheque" | "secondhand"
    const phones = typeof window.mcGetSecondHandPhonesForShare === "function"
      ? window.mcGetSecondHandPhonesForShare()
      : [];

    const modal = document.createElement("div");
    modal.id = "mc-share-dest-modal";
    modal.style.cssText =
      "position:fixed; inset:0; z-index:10190; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.78); backdrop-filter:blur(6px); padding:14px; overflow-y:auto;";
    document.body.appendChild(modal);

    const close = () => modal.remove();

    const renderStep = () => {
      let bodyHtml = "";
      if (step === "choose") {
        bodyHtml = `
          <div style="font-size:12.5px; font-weight:700; color:${mutedCol}; margin-bottom:10px;">Where would you like to save this photo?</div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:9px;">
            <button type="button" data-dest="bill" style="padding:13px 10px; border-radius:13px; border:1.5px solid #0f766e; background:${dark ? "rgba(15,118,110,0.16)" : "#f0fdfa"}; color:${dark ? "#5eead4" : "#0f766e"}; font-weight:800; font-size:13px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:5px;">
              <span style="font-size:22px;">🧾</span>
              <span>Bills &amp; Receipts</span>
            </button>
            <button type="button" data-dest="cheque" style="padding:13px 10px; border-radius:13px; border:1.5px solid #b45309; background:${dark ? "rgba(180,83,9,0.16)" : "#fffbeb"}; color:${dark ? "#fcd34d" : "#b45309"}; font-weight:800; font-size:13px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:5px;">
              <span style="font-size:22px;">🏦</span>
              <span>Cheques</span>
            </button>
            <button type="button" data-dest="secondhand" style="padding:13px 10px; border-radius:13px; border:1.5px solid #1d4ed8; background:${dark ? "rgba(29,78,216,0.16)" : "#eff6ff"}; color:${dark ? "#93c5fd" : "#1d4ed8"}; font-weight:800; font-size:13px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:5px;">
              <span style="font-size:22px;">📱</span>
              <span>2nd Hand Docs</span>
            </button>
            <button type="button" data-dest="upi_scan" style="padding:13px 10px; border-radius:13px; border:1.5px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:800; font-size:13px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:5px;">
              <span style="font-size:22px;">📲</span>
              <span>Scan UPI Slip</span>
            </button>
          </div>`;
      } else if (step === "bill" || step === "cheque") {
        const isChq = step === "cheque";
        bodyHtml = `
          <form id="mc-sd-save-form" style="display:flex; flex-direction:column; gap:9px;">
            <div style="font-size:13px; font-weight:800; color:${isChq ? "#b45309" : "#0f766e"};">
              ${isChq ? "🏦 Save Cheque Photo" : "🧾 Save Bill / Receipt Photo"}
            </div>
            <input type="text" id="mc-sd-party" required placeholder="${isChq ? "Party / Sender Name *" : "Party / Shop Name *"}"
              style="padding:10px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600; font-size:13.5px;" />
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <input type="number" id="mc-sd-amount" min="0" step="any" inputmode="decimal" placeholder="Amount ₹ (optional)"
                style="padding:10px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600; font-size:13px;" />
              <label style="display:flex; flex-direction:column; font-size:10px; font-weight:700; color:${mutedCol};">
                Date (dd/mm/yyyy)
                <input type="date" id="mc-sd-date" value="${todayIso}" required
                  style="padding:6px 8px; border-radius:9px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; font-size:12.5px;" />
              </label>
            </div>
            ${isChq ? `
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                <input type="text" id="mc-sd-chq-no" placeholder="Cheque # (optional)"
                  style="padding:9px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600; font-size:12.5px;" />
                <input type="text" id="mc-sd-bank" placeholder="Bank name (optional)"
                  style="padding:9px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600; font-size:12.5px;" />
              </div>
              <select id="mc-sd-chq-status" style="padding:9px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; font-size:12.5px;">
                <option value="Pending">Status: Pending</option>
                <option value="Cleared">Status: Cleared</option>
                <option value="Bounced">Status: Bounced</option>
              </select>` : ""}
            <input type="text" id="mc-sd-note" placeholder="Note / Remark (optional)"
              style="padding:9px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-size:12.5px;" />
            <div style="display:flex; gap:8px; margin-top:2px;">
              ${presetCategory ? "" : `<button type="button" id="mc-sd-back-btn" style="padding:10px 14px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; cursor:pointer;">Back</button>`}
              <button type="submit" style="flex:1; min-height:44px; border-radius:10px; border:none; background:${isChq ? "#b45309" : "#0f766e"}; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">
                Save ${isChq ? "Cheque" : "Bill"} Photo
              </button>
            </div>
          </form>`;
      } else if (step === "secondhand") {
        bodyHtml = phones.length
          ? `
            <form id="mc-sd-sh-form" style="display:flex; flex-direction:column; gap:9px;">
              <div style="font-size:13px; font-weight:800; color:#1d4ed8;">📱 Attach to 2nd Hand Phone</div>
              <select id="mc-sd-sh-id" required style="padding:10px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; font-size:13px;">
                ${phones.map((p) => `<option value="${esc(p.id)}">${esc(p.mobileName)} — ${esc(p.sellerName || "Walk-in")}${p.date ? ` (${esc(p.date)})` : ""}</option>`).join("")}
              </select>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                <select id="mc-sd-sh-party" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; font-size:12.5px;">
                  <option value="seller">Seller Docs</option>
                  <option value="buyer">Buyer Docs</option>
                </select>
                <select id="mc-sd-sh-bucket" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; font-size:12.5px;">
                  <option value="bill">Bill Photo</option>
                  <option value="govtId">Govt ID</option>
                  <option value="form">Hardbook Form</option>
                  <option value="face">Face Photo</option>
                  <option value="sign">Signature</option>
                </select>
              </div>
              <div style="display:flex; gap:8px; margin-top:2px;">
                <button type="button" id="mc-sd-back-btn" style="padding:10px 14px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; cursor:pointer;">Back</button>
                <button type="submit" style="flex:1; min-height:44px; border-radius:10px; border:none; background:#1d4ed8; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">Attach Photo</button>
              </div>
            </form>`
          : `
            <div style="text-align:center; padding:14px 6px;">
              <div style="font-size:13px; color:${mutedCol}; margin-bottom:12px;">No 2nd hand phones found yet. Save this photo in Bills or add a phone first.</div>
              <button type="button" id="mc-sd-back-btn" style="padding:9px 18px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700; cursor:pointer;">Back</button>
            </div>`;
      }

      modal.innerHTML = `
        <div style="max-width:430px; width:100%; max-height:92vh; overflow-y:auto; background:${cardBg}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:18px; padding:18px; border:1px solid ${borderCol}; box-shadow:0 22px 54px rgba(0,0,0,0.4);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <h3 style="margin:0; font-size:17px; font-weight:800;">Save Photo</h3>
            <button type="button" id="mc-sd-close" style="border:none; width:32px; height:32px; border-radius:9px; background:${subBg}; color:inherit; font-weight:800; cursor:pointer;">✕</button>
          </div>
          <div style="background:${subBg}; border:1px solid ${borderCol}; border-radius:12px; padding:8px; margin-bottom:13px; display:flex; align-items:center; justify-content:center;">
            <img src="${esc(dataUrl)}" alt="Shared photo" style="max-height:170px; max-width:100%; border-radius:8px; object-fit:contain;" />
          </div>
          ${bodyHtml}
        </div>`;

      document.getElementById("mc-sd-close").onclick = close;
      document.getElementById("mc-sd-back-btn")?.addEventListener("click", () => {
        step = "choose";
        renderStep();
      });

      modal.querySelectorAll("[data-dest]").forEach((btn) => {
        btn.onclick = () => {
          const dest = btn.dataset.dest;
          if (dest === "upi_scan") {
            close();
            if (typeof window.switchIsolatedWorkspace === "function") {
              window.switchIsolatedWorkspace("bills");
            }
            if (typeof window.mcOpenPaymentAppImportModal === "function") {
              setTimeout(() => window.mcOpenPaymentAppImportModal(file), 160);
            }
            return;
          }
          step = dest;
          renderStep();
        };
      });

      document.getElementById("mc-sd-save-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const isChq = step === "cheque";
        const entry = {
          id: `pv_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          category: isChq ? "cheque" : "bill",
          partyName: document.getElementById("mc-sd-party").value.trim(),
          amount: Math.max(0, Number(document.getElementById("mc-sd-amount").value) || 0),
          date: isoToDmy(document.getElementById("mc-sd-date").value),
          chequeNo: isChq ? (document.getElementById("mc-sd-chq-no")?.value || "").trim() : "",
          bankName: isChq ? (document.getElementById("mc-sd-bank")?.value || "").trim() : "",
          status: isChq ? (document.getElementById("mc-sd-chq-status")?.value || "Pending") : "Saved",
          note: (document.getElementById("mc-sd-note")?.value || "").trim(),
          dataUrl,
          createdAt: Date.now()
        };
        try {
          await vaultPut(entry);
          close();
          toast(`Saved to ${isChq ? "Cheques" : "Bills & Receipts"}`);
          window.mcOpenPhotoVaultModal(isChq ? "cheque" : "bill");
        } catch (err) {
          toast(err?.message || "Could not save photo.", true);
        }
      });

      document.getElementById("mc-sd-sh-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const pid = document.getElementById("mc-sd-sh-id").value;
        const party = document.getElementById("mc-sd-sh-party").value;
        const bucket = document.getElementById("mc-sd-sh-bucket").value;
        if (typeof window.mcAttachExternalPhotoToSecondHand === "function" && window.mcAttachExternalPhotoToSecondHand(pid, party, bucket, dataUrl)) {
          close();
          toast("Photo attached to 2nd Hand phone docs!");
          if (typeof window.switchIsolatedWorkspace === "function") {
            window.switchIsolatedWorkspace("secondhand");
          }
        } else {
          toast("Could not attach photo.", true);
        }
      });
    };

    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    renderStep();
  };

  // =========================================================
  // 2. BILLS & CHEQUES PHOTO VAULT MODAL
  // =========================================================
  window.mcOpenPhotoVaultModal = async function (initialTab = "all") {
    document.getElementById("mc-photo-vault-modal")?.remove();
    const dark = isDark();
    const cardBg = dark ? "#111827" : "#ffffff";
    const subBg = dark ? "#0f172a" : "#f8fafc";
    const borderCol = dark ? "#1f2937" : "#e2e8f0";
    const mutedCol = dark ? "#94a3b8" : "#64748b";
    let activeTab = initialTab; // "all" | "bill" | "cheque"
    let searchQ = "";
    let entries = [];

    const modal = document.createElement("div");
    modal.id = "mc-photo-vault-modal";
    modal.style.cssText =
      "position:fixed; inset:0; z-index:10155; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.74); backdrop-filter:blur(6px); padding:12px; overflow-y:auto;";
    document.body.appendChild(modal);

    const close = () => modal.remove();
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });

    const loadAndPaint = async () => {
      try {
        entries = await vaultGetAll();
      } catch {
        entries = [];
      }
      const billCnt = entries.filter((x) => x.category === "bill").length;
      const chqCnt = entries.filter((x) => x.category === "cheque").length;
      const filtered = entries.filter((x) => {
        if (activeTab !== "all" && x.category !== activeTab) return false;
        const q = searchQ.trim().toLowerCase();
        if (!q) return true;
        return (
          String(x.partyName || "").toLowerCase().includes(q) ||
          String(x.date || "").toLowerCase().includes(q) ||
          String(x.chequeNo || "").toLowerCase().includes(q) ||
          String(x.bankName || "").toLowerCase().includes(q) ||
          String(x.note || "").toLowerCase().includes(q)
        );
      });
      const canDel = typeof window.mcGetEffectivePermissions === "function"
        ? window.mcGetEffectivePermissions().canDelete !== false
        : true;

      modal.innerHTML = `
        <div style="max-width:640px; width:100%; max-height:92vh; display:flex; flex-direction:column; background:${cardBg}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:18px; border:1px solid ${borderCol}; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.4);">
          <div style="padding:15px 16px; border-bottom:1px solid ${borderCol}; display:flex; justify-content:space-between; align-items:center; gap:10px;">
            <div>
              <h3 style="margin:0; font-size:17px; font-weight:800;">Bills &amp; Cheques Photos</h3>
              <div style="font-size:11.5px; color:${mutedCol}; margin-top:2px;">Share edited photos from Gallery directly here (Android) or tap Add</div>
            </div>
            <button type="button" id="mc-pv-close" style="border:1px solid ${borderCol}; width:34px; height:34px; border-radius:9px; background:${subBg}; color:inherit; font-weight:800; cursor:pointer; flex-shrink:0;">✕</button>
          </div>

          <div style="padding:12px 16px; display:flex; flex-direction:column; gap:9px; border-bottom:1px solid ${borderCol}; background:${subBg};">
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              ${[
                { id: "all", label: `All (${entries.length})` },
                { id: "bill", label: `Bills (${billCnt})` },
                { id: "cheque", label: `Cheques (${chqCnt})` }
              ].map((t) => `<button type="button" class="mc-pv-tab" data-tab="${t.id}" style="padding:6px 12px; border-radius:999px; border:1px solid ${activeTab === t.id ? "#0f766e" : borderCol}; background:${activeTab === t.id ? "#0f766e" : cardBg}; color:${activeTab === t.id ? "#fff" : "inherit"}; font-size:12px; font-weight:700; cursor:pointer;">${t.label}</button>`).join("")}
              <div style="flex:1;"></div>
              <label style="padding:7px 12px; border-radius:10px; background:#0f766e; color:#fff; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap;">
                + Add Photo
                <input type="file" id="mc-pv-upload" accept="image/*" style="display:none;" />
              </label>
            </div>
            <input type="search" id="mc-pv-search" value="${esc(searchQ)}" placeholder="Search party, date (dd/mm/yyyy), cheque #, or bank..."
              style="width:100%; box-sizing:border-box; padding:8px 12px; border-radius:10px; border:1px solid ${borderCol}; background:${cardBg}; color:inherit; font-size:12.5px;" />
          </div>

          <div style="padding:14px 16px; overflow-y:auto; flex:1;">
            ${filtered.length
              ? `<div style="display:grid; grid-template-columns:repeat(auto-fill,minmax(170px,1fr)); gap:11px;">
                  ${filtered.map((item) => {
                    const isChq = item.category === "cheque";
                    const statusColor = item.status === "Cleared" ? "#059669" : item.status === "Bounced" ? "#dc2626" : "#b45309";
                    return `
                      <div style="border:1px solid ${borderCol}; border-radius:12px; overflow:hidden; background:${subBg}; display:flex; flex-direction:column;">
                        <button type="button" class="mc-pv-thumb" data-id="${esc(item.id)}" style="border:none; padding:0; background:#0f172a; cursor:pointer; height:124px; overflow:hidden; display:block; width:100%;">
                          <img src="${esc(item.dataUrl)}" alt="${esc(item.partyName || "Photo")}" style="width:100%; height:100%; object-fit:cover; display:block;" />
                        </button>
                        <div style="padding:9px; display:flex; flex-direction:column; gap:4px; flex:1;">
                          <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
                            <span style="font-size:9.5px; font-weight:800; color:${isChq ? "#b45309" : "#0f766e"}; text-transform:uppercase;">${isChq ? "CHEQUE" : "BILL"}</span>
                            <span style="font-size:10px; font-weight:700; color:${mutedCol};">${esc(item.date || "")}</span>
                          </div>
                          <div style="font-size:13px; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(item.partyName || "Untitled")}</div>
                          ${item.amount ? `<div style="font-size:12.5px; font-weight:800; color:#059669;">${fmtInr(item.amount)}</div>` : ""}
                          ${isChq && (item.chequeNo || item.bankName) ? `<div style="font-size:10.5px; color:${mutedCol};">${esc([item.bankName, item.chequeNo ? `#${item.chequeNo}` : ""].filter(Boolean).join(" "))}</div>` : ""}
                          ${item.note ? `<div style="font-size:10.5px; color:${mutedCol}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(item.note)}</div>` : ""}
                          ${isChq ? `
                            <select class="mc-pv-status" data-id="${esc(item.id)}" style="margin-top:2px; padding:4px 6px; border-radius:7px; border:1px solid ${borderCol}; background:${cardBg}; color:${statusColor}; font-size:11px; font-weight:800;">
                              ${["Pending", "Cleared", "Bounced"].map((st) => `<option value="${st}" ${item.status === st ? "selected" : ""}>${st}</option>`).join("")}
                            </select>` : ""}
                          <div style="display:flex; gap:5px; margin-top:auto; padding-top:6px;">
                            <button type="button" class="mc-pv-wa" data-id="${esc(item.id)}" style="flex:1; border:none; border-radius:7px; padding:6px 4px; background:#15803d; color:#fff; font-size:10.5px; font-weight:700; cursor:pointer;">WhatsApp</button>
                            <a href="${esc(item.dataUrl)}" download="${esc((item.partyName || item.category).replace(/[^a-z0-9]/gi, "_"))}_${esc(String(item.date || "").replace(/\//g, "-"))}.jpg"
                              style="border:1px solid ${borderCol}; border-radius:7px; padding:6px 7px; background:${cardBg}; color:inherit; font-size:10.5px; font-weight:700; text-decoration:none; text-align:center;">Save</a>
                            ${canDel ? `<button type="button" class="mc-pv-del" data-id="${esc(item.id)}" style="border:1px solid #fecaca; border-radius:7px; padding:6px 7px; background:#fef2f2; color:#dc2626; font-size:10.5px; font-weight:800; cursor:pointer;">✕</button>` : ""}
                          </div>
                        </div>
                      </div>`;
                  }).join("")}
                </div>`
              : `<div style="text-align:center; padding:34px 16px; color:${mutedCol}; font-size:13px; line-height:1.5;">
                  No saved photos here yet.<br/>Tap <strong>+ Add Photo</strong> above or share any edited image from your phone's Gallery straight to <strong>Mobile Clinic</strong>.
                </div>`}
          </div>
        </div>`;

      document.getElementById("mc-pv-close").onclick = close;
      modal.querySelectorAll(".mc-pv-tab").forEach((btn) => {
        btn.onclick = () => {
          activeTab = btn.dataset.tab || "all";
          loadAndPaint();
        };
      });
      document.getElementById("mc-pv-search")?.addEventListener("input", (e) => {
        searchQ = e.target.value || "";
        loadAndPaint();
      });
      document.getElementById("mc-pv-upload")?.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const preset = activeTab === "cheque" ? "cheque" : activeTab === "bill" ? "bill" : "";
        window.mcOpenShareDestinationModal(file, preset);
      });
      modal.querySelectorAll(".mc-pv-thumb").forEach((btn) => {
        btn.onclick = () => {
          const item = entries.find((x) => x.id === btn.dataset.id);
          if (item) openFullscreenPreview(item);
        };
      });
      modal.querySelectorAll(".mc-pv-status").forEach((sel) => {
        sel.onchange = async () => {
          const item = entries.find((x) => x.id === sel.dataset.id);
          if (!item) return;
          item.status = sel.value;
          await vaultPut(item);
          toast(`Cheque marked ${sel.value}`);
          loadAndPaint();
        };
      });
      modal.querySelectorAll(".mc-pv-wa").forEach((btn) => {
        btn.onclick = () => {
          const item = entries.find((x) => x.id === btn.dataset.id);
          if (item) shareEntryOnWhatsApp(item);
        };
      });
      modal.querySelectorAll(".mc-pv-del").forEach((btn) => {
        btn.onclick = async () => {
          const ok = typeof window.mcConfirmAction === "function"
            ? await window.mcConfirmAction("Delete this saved photo?")
            : confirm("Delete this saved photo?");
          if (!ok) return;
          await vaultDelete(btn.dataset.id);
          toast("Photo deleted");
          loadAndPaint();
        };
      });
    };

    loadAndPaint();
  };
})();
