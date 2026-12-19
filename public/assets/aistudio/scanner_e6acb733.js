// =========================================================
// MOBILE CLINIC — RUSH-HOUR INSTANT AUTO-SCANNER
// (Zero-Zoom Multi-Slice Auto-Detection + Backup Cropper)
// =========================================================
let html5QrScanner = null;
let currentScanTarget = "barcode";
let lastUploadedFile = null;

let cropOffsetX = 0;
let cropOffsetY = 0;
let cropRotation = 0;
let isDraggingCrop = false;
let dragStartX = 0;
let dragStartY = 0;

function updateScannerModeLabels(isPhotoLoaded = false) {
  const isImeiMode = currentScanTarget === "imei" || currentScanTarget === "cust-imei";

  const titleEl = document.getElementById("scanner-title");
  const guideLabelEl = document.getElementById("crop-guide-label");
  const scanBtnEl = document.getElementById("scan-crop-btn");
  const hintEl = document.getElementById("scanner-hint");

  if (titleEl) {
    titleEl.textContent = isImeiMode
      ? "📷 Scan or Upload Phone IMEI"
      : currentScanTarget === "counter"
      ? "🔍 Scan Barcode to Lookup Item"
      : "📷 Scan or Upload Product Barcode";
  }

  if (guideLabelEl) {
    guideLabelEl.textContent = isImeiMode
      ? "Center ONE IMEI barcode/number inside this box"
      : "Center product barcode inside this box";
  }

  if (scanBtnEl) {
    scanBtnEl.textContent = isImeiMode
      ? "✨ Scan Highlighted IMEI"
      : "✨ Scan Highlighted Barcode";
  }

  if (hintEl) {
    if (isPhotoLoaded) {
      hintEl.textContent = isImeiMode
        ? "Auto-scan needed a closer look — align ONE IMEI inside the box"
        : "Auto-scan needed a closer look — align barcode inside the box";
    } else {
      hintEl.textContent = isImeiMode
        ? "Point camera at IMEI sticker OR upload photo (auto-scans instantly)"
        : "Point camera at barcode OR upload photo (auto-scans instantly)";
    }
  }
}

async function stopActiveCamera() {
  if (html5QrScanner) {
    try {
      if (html5QrScanner.isScanning) {
        await html5QrScanner.stop();
      }
      html5QrScanner.clear();
    } catch (e) {}
    html5QrScanner = null;
  }
}

async function openScanner(targetMode = "barcode") {
  currentScanTarget = targetMode;
  await stopActiveCamera();
  resetCropperUI();
  updateScannerModeLabels(false);

  const modal = document.getElementById("scanner-modal");
  if (modal) modal.classList.remove("hidden");

  const readerEl = document.getElementById("reader");
  if (!readerEl) return;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    readerEl.innerHTML = `
      <div style="padding:18px; text-align:center; font-size:13px; color:var(--muted);">
        📷 Live camera requires HTTPS (Netlify) or localhost.<br/>
        <strong>Tap "Upload Photo from Gallery" for instant auto-scan!</strong>
      </div>`;
    return;
  }

  readerEl.innerHTML = `<div style="padding:24px; text-align:center; font-size:13px; color:var(--muted);">⏳ Starting camera...</div>`;

  const config = { fps: 15, qrbox: { width: 260, height: 130 } };

  const onScan = (decodedText) => {
    const clean = String(decodedText || "").trim();
    const isImeiMode = currentScanTarget === "imei" || currentScanTarget === "cust-imei";
    if (isImeiMode && !isValidImeiLuhn(clean)) return;
    handleScanSuccess(clean);
  };

  try {
    html5QrScanner = new Html5Qrcode("reader");
    await html5QrScanner.start({ facingMode: "environment" }, config, onScan, () => {});
  } catch (err1) {
    try {
      const cameras = await Html5Qrcode.getCameras();
      if (cameras && cameras.length > 0) {
        await html5QrScanner.start(cameras[cameras.length - 1].id, config, onScan, () => {});
      } else {
        throw new Error("No camera");
      }
    } catch (err2) {
      readerEl.innerHTML = `
        <div style="padding:18px; text-align:center; font-size:13px; color:var(--muted);">
          ⚠️ Camera unavailable.<br/>
          Tap <strong>Upload Photo from Gallery</strong> below for instant auto-scan.
        </div>`;
    }
  }
}

async function closeScanner() {
  const modal = document.getElementById("scanner-modal");
  if (modal) modal.classList.add("hidden");
  resetCropperUI();
  await stopActiveCamera();
}

function resetCropperUI() {
  const cropArea = document.getElementById("photo-crop-area");
  const readerEl = document.getElementById("reader");
  const pickerEl = document.getElementById("imei-candidate-picker");
  if (cropArea) cropArea.classList.add("hidden");
  if (readerEl) readerEl.classList.remove("hidden");
  if (pickerEl) pickerEl.remove();
  cropOffsetX = 0;
  cropOffsetY = 0;
  cropRotation = 0;
  lastUploadedFile = null;
}

function handleScanSuccess(rawCode) {
  const cleanCode = String(rawCode || "").trim();
  if (!cleanCode) return;

  closeScanner();

  if (currentScanTarget === "imei" || currentScanTarget === "cust-imei") {
    const imeiInput =
      document.getElementById("cust-imei") || document.getElementById("customer-imei");
    if (imeiInput) {
      imeiInput.value = cleanCode;
      imeiInput.focus();
    }
    alert(`✅ IMEI Detected:\n${cleanCode}`);
  } else if (currentScanTarget === "counter") {
    const searchInput = document.getElementById("table-search");
    if (searchInput) {
      searchInput.value = cleanCode;
      searchInput.dispatchEvent(new Event("input"));
    }
    alert(`✅ Scanned Barcode: ${cleanCode}`);
  } else {
    const barcodeInput = document.getElementById("item-barcode");
    if (barcodeInput) {
      barcodeInput.value = cleanCode;
      barcodeInput.focus();
    }
    alert(`✅ Product Barcode Detected: ${cleanCode}`);
  }
}

// =========================================================
// INSTANT ZERO-ZOOM AUTO-SCAN ON GALLERY UPLOAD
// =========================================================
async function instantAutoScanPhoto(inputEl) {
  const file = inputEl && inputEl.files ? inputEl.files[0] : null;
  if (!file) return;

  lastUploadedFile = file;
  await stopActiveCamera();

  const isImeiMode = currentScanTarget === "imei" || currentScanTarget === "cust-imei";
  const hintEl = document.getElementById("scanner-hint");
  if (hintEl) hintEl.textContent = "⚡ Instant auto-scanning photo...";

  const url = URL.createObjectURL(file);
  const img = await new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.src = url;
  });

  // Build smart auto-slices (Full image + 3 overlapping horizontal bands + 90° rotated)
  // This isolates individual barcodes on busy box stickers automatically without manual zooming!
  const slices = [
    createImageSliceCanvas(img, 0, 1, 0),       // Full image 0°
    createImageSliceCanvas(img, 0.15, 0.55, 0), // Upper-middle strip 0°
    createImageSliceCanvas(img, 0.35, 0.75, 0), // Center-lower strip 0°
    createImageSliceCanvas(img, 0.55, 0.95, 0), // Bottom strip 0°
    createImageSliceCanvas(img, 0, 1, 90),      // Full image 90° (vertical box photos)
    createImageSliceCanvas(img, 0.2, 0.8, 90)   // Center strip 90°
  ];

  // PASS 1: Native BarcodeDetector (Ultra-fast hardware-accelerated multi-barcode reader)
  if ("BarcodeDetector" in window) {
    try {
      const detector = new BarcodeDetector({
        formats: ["code_128", "ean_13", "ean_8", "code_39", "qr_code", "itf", "upc_a", "upc_e"]
      });

      const foundImeis = [];
      for (const canvas of slices) {
        const hits = await detector.detect(canvas);
        if (hits && hits.length > 0) {
          const vals = [...new Set(hits.map((h) => h.rawValue.trim()))];
          if (isImeiMode) {
            for (const v of vals) {
              if (isValidImeiLuhn(v) && !foundImeis.includes(v)) {
                foundImeis.push(v);
              }
            }
            if (foundImeis.length >= 2) break;
          } else {
            inputEl.value = "";
            handleScanSuccess(vals[0]);
            return;
          }
        }
      }

      if (isImeiMode && foundImeis.length > 0) {
        inputEl.value = "";
        handleScanSuccess(pairDualImeis(foundImeis).join(" / "));
        return;
      }
    } catch (e) {}
  }

  // PASS 2: Html5Qrcode across the auto-sliced horizontal strips
  try {
    const fileScanner = new Html5Qrcode("reader-hidden-temp", false);
    for (let i = 0; i < slices.length; i++) {
      try {
        const f = await canvasToFile(slices[i], `slice_${i}.png`);
        const code = await fileScanner.scanFile(f, false);
        if (code) {
          const clean = code.trim();
          if (!isImeiMode || isValidImeiLuhn(clean)) {
            inputEl.value = "";
            handleScanSuccess(clean);
            return;
          }
        }
      } catch (e) {}
    }
  } catch (e) {}

  // PASS 3: Fast OCR on Full Image (0° and 90°) for printed IMEI lines
  if (isImeiMode && window.Tesseract) {
    for (const rotCanvas of [slices[0], slices[4]]) {
      try {
        if (hintEl) hintEl.textContent = "🔍 Reading printed IMEI numbers...";
        const { data } = await Tesseract.recognize(rotCanvas, "eng");
        const exactImeis = extractExactImeisFromOcr(data.text || "");
        if (exactImeis.length > 0) {
          inputEl.value = "";
          handleScanSuccess(exactImeis.join(" / "));
          return;
        }
      } catch (e) {}
    }
  }

  // FALLBACK ONLY IF AUTO-SCAN DIDN'T FIND IT: Open manual cropper
  const readerEl = document.getElementById("reader");
  const cropArea = document.getElementById("photo-crop-area");
  const previewImg = document.getElementById("crop-preview-img");
  const zoomSlider = document.getElementById("crop-zoom-slider");

  cropOffsetX = 0;
  cropOffsetY = 0;
  cropRotation = 0;
  if (zoomSlider) zoomSlider.value = "1.4";
  previewImg.src = url;
  updateCropTransform();

  if (readerEl) readerEl.classList.add("hidden");
  if (cropArea) cropArea.classList.remove("hidden");
  updateScannerModeLabels(true);
  inputEl.value = "";
}

// Helper to slice a horizontal band of the image & upscale for crisp barcode reading
function createImageSliceCanvas(img, startYRatio, endYRatio, rotateDeg = 0) {
  const srcX = 0;
  const srcY = Math.round(img.naturalHeight * startYRatio);
  const srcW = img.naturalWidth;
  const srcH = Math.max(20, Math.round(img.naturalHeight * (endYRatio - startYRatio)));

  const scale = Math.min(1800 / Math.max(srcW, srcH), 2.5);
  const w = Math.round(srcW * scale);
  const h = Math.round(srcH * scale);

  const canvas = document.createElement("canvas");
  if (rotateDeg === 90 || rotateDeg === 270) {
    canvas.width = h;
    canvas.height = w;
  } else {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.drawImage(img, srcX, srcY, srcW, srcH, -w / 2, -h / 2, w, h);
  return canvas;
}

function pairDualImeis(validList) {
  if (validList.length >= 2) {
    const primary = validList[0];
    const tac = primary.slice(0, 8);
    const second = validList.slice(1).find((n) => n.startsWith(tac));
    return second ? [primary, second] : [primary];
  }
  return validList.slice(0, 1);
}

// =========================================================
// MANUAL CROPPER CONTROLS (BACKUP ONLY)
// =========================================================
function updateCropTransform() {
  const previewImg = document.getElementById("crop-preview-img");
  const zoom = document.getElementById("crop-zoom-slider")?.value || 1.4;
  if (previewImg) {
    previewImg.style.transform = `translate(${cropOffsetX}px, ${cropOffsetY}px) rotate(${cropRotation}deg) scale(${zoom})`;
  }
}

function rotateCropImage() {
  cropRotation = (cropRotation + 90) % 360;
  updateCropTransform();
}

document.addEventListener("DOMContentLoaded", () => {
  const viewport = document.getElementById("crop-viewport");
  if (!viewport) return;

  const startDrag = (x, y) => {
    isDraggingCrop = true;
    dragStartX = x - cropOffsetX;
    dragStartY = y - cropOffsetY;
  };
  const moveDrag = (x, y) => {
    if (!isDraggingCrop) return;
    cropOffsetX = x - dragStartX;
    cropOffsetY = y - dragStartY;
    updateCropTransform();
  };
  const endDrag = () => {
    isDraggingCrop = false;
  };

  viewport.addEventListener("mousedown", (e) => startDrag(e.clientX, e.clientY));
  window.addEventListener("mousemove", (e) => moveDrag(e.clientX, e.clientY));
  window.addEventListener("mouseup", endDrag);

  viewport.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true }
  );
  viewport.addEventListener(
    "touchmove",
    (e) => {
      if (isDraggingCrop && e.touches[0]) {
        moveDrag(e.touches[0].clientX, e.touches[0].clientY);
      }
    },
    { passive: true }
  );
  viewport.addEventListener("touchend", endDrag);
});

function captureGuideBoxCanvas(verticalSlice = "full") {
  const viewport = document.getElementById("crop-viewport");
  const previewImg = document.getElementById("crop-preview-img");
  const zoom = parseFloat(document.getElementById("crop-zoom-slider")?.value || "1.4");

  const vw = viewport.clientWidth || 340;
  const vh = viewport.clientHeight || 210;

  const padX = 16;
  const padY = 24;
  const boxW = vw - padX * 2;
  const boxH = vh - padY * 2;

  const outScale = 3;
  const fullCanvas = document.createElement("canvas");
  fullCanvas.width = vw * outScale;
  fullCanvas.height = vh * outScale;

  const fCtx = fullCanvas.getContext("2d");
  fCtx.fillStyle = "#ffffff";
  fCtx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);

  const natW = previewImg.naturalWidth;
  const natH = previewImg.naturalHeight;
  const baseScale = Math.min(vw / natW, vh / natH);
  const drawW = natW * baseScale;
  const drawH = natH * baseScale;

  fCtx.save();
  fCtx.scale(outScale, outScale);
  fCtx.translate(vw / 2 + cropOffsetX, vh / 2 + cropOffsetY);
  fCtx.rotate((cropRotation * Math.PI) / 180);
  fCtx.scale(zoom, zoom);
  fCtx.drawImage(previewImg, -drawW / 2, -drawH / 2, drawW, drawH);
  fCtx.restore();

  const cropCanvas = document.createElement("canvas");
  const sx = padX * outScale;
  const sw = boxW * outScale;
  let sy = padY * outScale;
  let sh = boxH * outScale;

  if (verticalSlice === "bottom-text") {
    sy = (padY + boxH * 0.45) * outScale;
    sh = boxH * 0.55 * outScale;
  }

  cropCanvas.width = sw;
  cropCanvas.height = sh;
  const cCtx = cropCanvas.getContext("2d");
  cCtx.drawImage(fullCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

  return cropCanvas;
}

function canvasToFile(canvas, name = "cropped.png") {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(new File([blob], name, { type: "image/png" })), "image/png");
  });
}

function isValidImeiLuhn(imei15) {
  if (!/^\d{15}$/.test(imei15)) return false;
  if (/^(\d)\1{14}$/.test(imei15)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let digit = parseInt(imei15[i], 10);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

function extractExactImeisFromOcr(rawText) {
  if (!rawText) return [];
  const lines = rawText.split(/\r?\n/);
  const exactHits = [];

  for (const line of lines) {
    const upper = line.toUpperCase();
    if (upper.includes("EPR") || upper.includes("CPCB") || upper.includes("BATTERY")) continue;

    const matches = line.match(/\b(?:35|86|01)\d{13}\b/g);
    if (!matches) continue;

    for (const num of matches) {
      if (isValidImeiLuhn(num) && !exactHits.includes(num)) {
        exactHits.push(num);
      }
    }
  }

  return pairDualImeis(exactHits);
}

function showInlineMessage(msg) {
  const cropArea = document.getElementById("photo-crop-area");
  if (!cropArea) return;

  const old = document.getElementById("imei-candidate-picker");
  if (old) old.remove();

  const box = document.createElement("div");
  box.id = "imei-candidate-picker";
  box.style.cssText =
    "margin-top:10px; padding:10px 12px; border-radius:12px; background:rgba(244,63,94,0.12); border:1px solid rgba(244,63,94,0.35); font-size:12px; font-weight:600; color:var(--text); text-align:center;";
  box.textContent = msg;
  cropArea.appendChild(box);
}

async function scanCroppedRegion() {
  const isImeiMode = currentScanTarget === "imei" || currentScanTarget === "cust-imei";
  const hintEl = document.getElementById("scanner-hint");

  const oldPicker = document.getElementById("imei-candidate-picker");
  if (oldPicker) oldPicker.remove();

  if (hintEl) {
    hintEl.textContent = isImeiMode
      ? "⏳ Decoding IMEI barcode..."
      : "⏳ Reading product barcode...";
  }

  const guideBoxCanvas = captureGuideBoxCanvas("full");
  const textStripCanvas = captureGuideBoxCanvas("bottom-text");

  if ("BarcodeDetector" in window) {
    try {
      const detector = new BarcodeDetector({
        formats: ["code_128", "ean_13", "ean_8", "code_39", "qr_code", "itf", "upc_a", "upc_e"]
      });
      const hits = await detector.detect(guideBoxCanvas);
      if (hits && hits.length > 0) {
        const vals = [...new Set(hits.map((h) => h.rawValue.trim()))];
        if (isImeiMode) {
          const validImeis = vals.filter((v) => isValidImeiLuhn(v));
          if (validImeis.length > 0) {
            handleScanSuccess(pairDualImeis(validImeis).join(" / "));
            return;
          }
        } else {
          handleScanSuccess(vals[0]);
          return;
        }
      }
    } catch (e) {}
  }

  try {
    const fileScanner = new Html5Qrcode("reader-hidden-temp", false);
    const cropFile = await canvasToFile(guideBoxCanvas, "guide-box.png");
    const code = await fileScanner.scanFile(cropFile, false);
    if (code) {
      const clean = code.trim();
      if (!isImeiMode || isValidImeiLuhn(clean)) {
        handleScanSuccess(clean);
        return;
      }
    }
  } catch (e) {}

  if (isImeiMode && window.Tesseract) {
    try {
      if (hintEl) hintEl.textContent = "🔍 Reading printed digits below barcode...";
      const { data } = await Tesseract.recognize(textStripCanvas, "eng");
      const exactImeis = extractExactImeisFromOcr(data.text || "");
      if (exactImeis.length > 0) {
        handleScanSuccess(exactImeis.join(" / "));
        return;
      }
    } catch (e) {}
  }

  updateScannerModeLabels(true);
  showInlineMessage(
    isImeiMode
      ? "Could not read that IMEI clearly. Center ONE IMEI barcode + digits inside the red box and tap Scan."
      : "Could not read the barcode. Keep white space visible on both left & right edges of the black bars."
  );
}