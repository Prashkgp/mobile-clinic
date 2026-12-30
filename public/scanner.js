// =========================================================
// MOBILE CLINIC — RUSH-HOUR INSTANT AUTO-SCANNER
// (Safe BarcodeDetector + Html5Qrcode + Tesseract OCR + Backup Cropper)
// =========================================================
let html5QrScanner = null;
let liveVideoStream = null;
let liveDetectTimer = null;
let liveScanActive = false;
let currentScanTarget = "barcode";
let currentScanOptions = null;
let lastUploadedFile = null;
let lastUploadedUrl = "";

let cropOffsetX = 0;
let cropOffsetY = 0;
let cropRotation = 0;
let isDraggingCrop = false;
let dragStartX = 0;
let dragStartY = 0;

const DESIRED_BARCODE_FORMATS = [
  "code_128",
  "ean_13",
  "ean_8",
  "code_39",
  "qr_code",
  "itf",
  "upc_a",
  "upc_e"
];

let cachedDetectorPromise = null;
async function getSafeBarcodeDetector() {
  if (!("BarcodeDetector" in window)) return null;
  if (cachedDetectorPromise) return cachedDetectorPromise;
  cachedDetectorPromise = (async () => {
    try {
      let formats = DESIRED_BARCODE_FORMATS;
      if (typeof window.BarcodeDetector.getSupportedFormats === "function") {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        if (Array.isArray(supported) && supported.length > 0) {
          formats = DESIRED_BARCODE_FORMATS.filter((f) => supported.includes(f));
          if (!formats.length) formats = supported;
        } else {
          return null;
        }
      }
      return new window.BarcodeDetector({ formats });
    } catch {
      return null;
    }
  })();
  return cachedDetectorPromise;
}

function isImeiTarget(mode = currentScanTarget) {
  if (currentScanOptions && typeof currentScanOptions.isImei === "boolean") {
    return currentScanOptions.isImei;
  }
  return mode === "imei" || mode === "cust-imei";
}

function updateScannerModeLabels(isPhotoLoaded = false) {
  const isImeiMode = isImeiTarget();

  const titleEl = document.getElementById("scanner-title");
  const guideLabelEl = document.getElementById("crop-guide-label");
  const scanBtnEl = document.getElementById("scan-crop-btn");
  const hintEl = document.getElementById("scanner-hint");

  if (titleEl) {
    titleEl.textContent = isImeiMode
      ? "Scan or Upload Phone IMEI"
      : currentScanTarget === "counter" || currentScanTarget === "sell"
      ? "Scan Barcode to Lookup Item"
      : "Scan or Upload Product Barcode";
  }

  if (guideLabelEl) {
    guideLabelEl.textContent = isImeiMode
      ? "Center ONE IMEI barcode or number inside box"
      : "Center product barcode inside box";
  }

  if (scanBtnEl) {
    scanBtnEl.textContent = isImeiMode
      ? "Scan Highlighted IMEI"
      : "Scan Highlighted Barcode";
  }

  if (hintEl) {
    if (isPhotoLoaded) {
      hintEl.textContent = isImeiMode
        ? "Auto-scan needed a closer look — align ONE IMEI inside the box"
        : "Auto-scan needed a closer look — align barcode inside the box";
    } else {
      hintEl.textContent = isImeiMode
        ? "Point camera at IMEI sticker or upload a photo"
        : "Point camera at barcode or upload a photo";
    }
  }
}

async function stopActiveCamera() {
  liveScanActive = false;
  if (liveDetectTimer) {
    clearTimeout(liveDetectTimer);
    liveDetectTimer = null;
  }
  if (liveVideoStream) {
    try {
      liveVideoStream.getTracks().forEach((t) => t.stop());
    } catch {}
    liveVideoStream = null;
  }
  const existingVideo = document.getElementById("mc-native-scan-video");
  if (existingVideo) {
    try { existingVideo.pause(); existingVideo.srcObject = null; } catch {}
    existingVideo.remove();
  }
  if (html5QrScanner) {
    try {
      if (html5QrScanner.isScanning) {
        await html5QrScanner.stop();
      }
    } catch {}
    try {
      html5QrScanner.clear();
    } catch {}
    html5QrScanner = null;
  }
}

function showScannerFeedback(el, msg) {
  if (!el) return;
  el.innerHTML = `<div style="padding:20px 14px; text-align:center; font-size:13px; line-height:1.45; color:var(--muted, #64748b);">${msg}</div>`;
}

function ensureHiddenScannerDiv() {
  let el = document.getElementById("reader-hidden-temp");
  if (!el) {
    el = document.createElement("div");
    el.id = "reader-hidden-temp";
    el.style.cssText = "position:fixed; left:-9999px; width:300px; height:300px;";
    document.body.appendChild(el);
  }
  return el;
}

async function decodeFileWithHtml5Qrcode(file) {
  if (typeof window.Html5Qrcode !== "function") return "";
  ensureHiddenScannerDiv();
  let fileScanner = null;
  try {
    fileScanner = new window.Html5Qrcode("reader-hidden-temp", false);
    const decoded = await fileScanner.scanFile(file, false);
    return String(decoded || "").trim();
  } catch {
    return "";
  } finally {
    if (fileScanner) {
      try { fileScanner.clear(); } catch {}
    }
  }
}

function notifyScanSuccess(msg) {
  if (typeof window.mcShowToast === "function") {
    window.mcShowToast(msg);
  } else if (typeof window.showMcAlert === "function") {
    window.showMcAlert(msg, "Scanned", "✅");
  }
}

function dispatchInputUpdate(el) {
  if (!el) return;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function extractCleanImeiFromRaw(rawText) {
  const clean = String(rawText || "").trim();
  if (!clean) return "";
  const exact15 = clean.match(/\b\d{15}\b/g) || [];
  const luhnHit = exact15.find(isValidImeiLuhn);
  if (luhnHit) return luhnHit;
  if (exact15.length > 0) return exact15[0];
  const digits = clean.replace(/\D/g, "");
  if (digits.length === 15) return digits;
  if (digits.length > 15) {
    for (let i = 0; i <= digits.length - 15; i++) {
      const sub = digits.slice(i, i + 15);
      if (isValidImeiLuhn(sub)) return sub;
    }
  }
  return "";
}

async function openScanner(targetMode = "barcode", options = null) {
  currentScanTarget = targetMode || "barcode";
  currentScanOptions = options && typeof options === "object" ? options : null;
  await stopActiveCamera();
  resetCropperUI();
  updateScannerModeLabels(false);

  const modal = document.getElementById("scanner-modal");
  if (modal) modal.classList.remove("hidden");

  const readerEl = document.getElementById("reader");
  if (!readerEl) return;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showScannerFeedback(
      readerEl,
      `Live camera requires HTTPS or localhost.<br/><strong>Tap Upload Photo from Gallery below</strong> to auto-scan.`
    );
    return;
  }

  showScannerFeedback(readerEl, "Starting camera...");
  liveScanActive = true;
  const isImeiMode = isImeiTarget();

  // Pass A: Try native BarcodeDetector + getUserMedia (fastest & best for 1D Code 128 IMEI stickers)
  const detector = await getSafeBarcodeDetector();
  if (!liveScanActive) return;

  if (detector) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });
      if (!liveScanActive) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      liveVideoStream = stream;
      readerEl.innerHTML = "";
      const video = document.createElement("video");
      video.id = "mc-native-scan-video";
      video.autoplay = true;
      video.playsInline = true;
      video.muted = true;
      video.style.cssText = "width:100%; height:240px; object-fit:cover; display:block; background:#000;";
      video.srcObject = stream;
      readerEl.appendChild(video);
      await video.play();

      const scanLoop = async () => {
        if (!liveScanActive || !liveVideoStream) return;
        try {
          if (video.readyState >= 2) {
            const hits = await detector.detect(video);
            if (hits && hits.length > 0) {
              const sortedHits = Array.from(hits).sort((a, b) => ((a?.boundingBox?.y || 0) - (b?.boundingBox?.y || 0)));
              const vals = [...new Set(sortedHits.map((h) => String(h.rawValue || "").trim()).filter(Boolean))];
              if (isImeiMode) {
                const luhnImeis = vals.map(extractCleanImeiFromRaw).filter((v) => v && isValidImeiLuhn(v));
                const anyImeis = luhnImeis.length ? luhnImeis : vals.map(extractCleanImeiFromRaw).filter(Boolean);
                if (anyImeis.length > 0) {
                  handleScanSuccess(pairDualImeis([...new Set(anyImeis)]).join(" / "));
                  return;
                }
              } else if (vals[0]) {
                handleScanSuccess(vals[0]);
                return;
              }
            }
          }
        } catch {
          // Ignore single-frame detection errors
        }
        if (liveScanActive) {
          liveDetectTimer = setTimeout(scanLoop, 140);
        }
      };
      liveDetectTimer = setTimeout(scanLoop, 180);
      return;
    } catch {
      await stopActiveCamera();
      liveScanActive = true;
    }
  }

  // Pass B: Html5Qrcode fallback (Firefox, Safari, desktop Chrome without BarcodeDetector)
  if (typeof window.Html5Qrcode !== "function") {
    showScannerFeedback(
      readerEl,
      `Live camera scanner unavailable.<br/>Tap <strong>Upload Photo from Gallery</strong> below to scan.`
    );
    return;
  }

  const qrConfig = {
    fps: 12,
    qrbox: (viewfinderWidth, viewfinderHeight) => ({
      width: Math.max(160, Math.min(280, Math.floor(viewfinderWidth * 0.85))),
      height: Math.max(90, Math.min(150, Math.floor(viewfinderHeight * 0.55)))
    })
  };

  const onScan = (decodedText) => {
    const clean = String(decodedText || "").trim();
    if (!clean) return;
    if (isImeiMode) {
      const imei = extractCleanImeiFromRaw(clean);
      if (!imei) return;
      handleScanSuccess(imei);
      return;
    }
    handleScanSuccess(clean);
  };

  const tryStartWith = async (cameraSpec) => {
    readerEl.innerHTML = "";
    html5QrScanner = new window.Html5Qrcode("reader", false);
    await html5QrScanner.start(cameraSpec, qrConfig, onScan, () => {});
  };

  try {
    await tryStartWith({ facingMode: "environment" });
  } catch {
    await stopActiveCamera();
    liveScanActive = true;
    try {
      const cameras = await window.Html5Qrcode.getCameras();
      if (cameras && cameras.length > 0) {
        await tryStartWith(cameras[cameras.length - 1].id);
      } else {
        throw new Error("No camera");
      }
    } catch {
      showScannerFeedback(
        readerEl,
        `Camera access blocked or unavailable.<br/>Tap <strong>Upload Photo from Gallery</strong> below to auto-scan.`
      );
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
  if (lastUploadedUrl) {
    try { URL.revokeObjectURL(lastUploadedUrl); } catch {}
    lastUploadedUrl = "";
  }
  cropOffsetX = 0;
  cropOffsetY = 0;
  cropRotation = 0;
  lastUploadedFile = null;
}

function getVisibleSectionSearchInput() {
  const candidates = [
    "mc-sh-search",
    "mc-ff-search",
    "mc-tx-search-input",
    "customer-search",
    "table-search",
    "restock-search-input"
  ];
  for (const id of candidates) {
    const el = document.getElementById(id);
    if (!el) continue;
    const style = window.getComputedStyle(el);
    if (style.display !== "none" && style.visibility !== "hidden" && el.offsetParent !== null) {
      return el;
    }
  }
  return document.getElementById("table-search");
}

function handleScanSuccess(rawCode) {
  const cleanCode = String(rawCode || "").trim();
  if (!cleanCode) return;

  const mode = currentScanTarget;
  const opts = currentScanOptions;
  currentScanOptions = null;
  closeScanner();

  if (opts && typeof opts.onResult === "function") {
    opts.onResult(cleanCode);
    notifyScanSuccess(`Scanned: ${cleanCode}`);
    return;
  }

  if (opts && opts.targetInput) {
    const el = typeof opts.targetInput === "string" ? document.getElementById(opts.targetInput) : opts.targetInput;
    if (el) {
      el.value = cleanCode;
      dispatchInputUpdate(el);
      el.focus();
      notifyScanSuccess(`Scanned: ${cleanCode}`);
      return;
    }
  }

  if (isImeiTarget(mode)) {
    const imeiInput =
      document.getElementById("mc-qs-imei") ||
      document.getElementById("cust-imei") ||
      document.getElementById("customer-imei") ||
      getVisibleSectionSearchInput();
    if (imeiInput) {
      imeiInput.value = cleanCode;
      dispatchInputUpdate(imeiInput);
      imeiInput.focus();
    }
    notifyScanSuccess(`IMEI detected: ${cleanCode}`);
  } else if (mode === "counter" || mode === "sell" || mode === "search") {
    const visibleSearch = getVisibleSectionSearchInput();
    if (visibleSearch) {
      visibleSearch.value = cleanCode;
      dispatchInputUpdate(visibleSearch);
      visibleSearch.focus();
      notifyScanSuccess(`Scanned: ${cleanCode}`);
      return;
    }
    if (typeof window.switchIsolatedWorkspace === "function") {
      window.switchIsolatedWorkspace("stock");
    }
    setTimeout(() => {
      const searchInput = document.getElementById("table-search");
      if (searchInput) {
        searchInput.value = cleanCode;
        dispatchInputUpdate(searchInput);
        searchInput.focus();
      }
    }, 60);
    notifyScanSuccess(`Barcode scanned: ${cleanCode}`);
  } else {
    const barcodeInput =
      document.getElementById("barcode") || document.getElementById("item-barcode");
    if (barcodeInput) {
      barcodeInput.value = cleanCode;
      dispatchInputUpdate(barcodeInput);
      barcodeInput.focus();
    }
    notifyScanSuccess(`Barcode detected: ${cleanCode}`);
  }
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ img: image, url });
    image.onerror = () => {
      try { URL.revokeObjectURL(url); } catch {}
      reject(new Error("Could not load image"));
    };
    image.src = url;
  });
}

// =========================================================
// INSTANT ZERO-ZOOM AUTO-SCAN ON GALLERY UPLOAD
// =========================================================
async function instantAutoScanPhoto(inputEl) {
  const file = inputEl && inputEl.files ? inputEl.files[0] : null;
  if (!file) return;

  lastUploadedFile = file;
  await stopActiveCamera();

  const isImeiMode = isImeiTarget();
  const hintEl = document.getElementById("scanner-hint");
  if (hintEl) hintEl.textContent = "Scanning photo...";

  let img;
  let url;
  try {
    const loaded = await loadImageFromFile(file);
    img = loaded.img;
    url = loaded.url;
    if (lastUploadedUrl) {
      try { URL.revokeObjectURL(lastUploadedUrl); } catch {}
    }
    lastUploadedUrl = url;
  } catch {
    if (inputEl) inputEl.value = "";
    if (hintEl) hintEl.textContent = "Could not open that image format. Try a JPG/PNG screenshot.";
    return;
  }

  const slices = [
    createImageSliceCanvas(img, 0, 1, 0),
    createImageSliceCanvas(img, 0.15, 0.55, 0),
    createImageSliceCanvas(img, 0.35, 0.75, 0),
    createImageSliceCanvas(img, 0.55, 0.95, 0),
    createImageSliceCanvas(img, 0, 1, 90),
    createImageSliceCanvas(img, 0.2, 0.8, 90)
  ];

  // PASS 1: Safe Native BarcodeDetector across smart slices
  const detector = await getSafeBarcodeDetector();
  if (detector) {
    try {
      const foundImeis = [];
      for (const canvas of slices) {
        const hits = await detector.detect(canvas);
        if (hits && hits.length > 0) {
          const vals = [...new Set(hits.map((h) => String(h.rawValue || "").trim()).filter(Boolean))];
          if (isImeiMode) {
            for (const v of vals) {
              const cleaned = extractCleanImeiFromRaw(v);
              if (cleaned && isValidImeiLuhn(cleaned) && !foundImeis.includes(cleaned)) {
                foundImeis.push(cleaned);
              }
            }
            if (foundImeis.length >= 2) break;
          } else if (vals[0]) {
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
    } catch {}
  }

  // PASS 2: Html5Qrcode across original file + sliced strips
  if (typeof window.Html5Qrcode === "function") {
    const directCode = await decodeFileWithHtml5Qrcode(file);
    if (directCode) {
      if (!isImeiMode) {
        inputEl.value = "";
        handleScanSuccess(directCode);
        return;
      }
      const imei = extractCleanImeiFromRaw(directCode);
      if (imei && isValidImeiLuhn(imei)) {
        inputEl.value = "";
        handleScanSuccess(imei);
        return;
      }
    }

    for (let i = 0; i < slices.length; i++) {
      try {
        const f = await canvasToFile(slices[i], `slice_${i}.png`);
        const code = await decodeFileWithHtml5Qrcode(f);
        if (!code) continue;
        if (!isImeiMode) {
          inputEl.value = "";
          handleScanSuccess(code);
          return;
        }
        const imei = extractCleanImeiFromRaw(code);
        if (imei && isValidImeiLuhn(imei)) {
          inputEl.value = "";
          handleScanSuccess(imei);
          return;
        }
      } catch {}
    }
  }

  // PASS 3: Tesseract OCR on full image (0° and 90°) for printed IMEI lines
  if (isImeiMode && window.Tesseract) {
    for (const rotCanvas of [slices[0], slices[4]]) {
      try {
        if (hintEl) hintEl.textContent = "Reading printed IMEI numbers...";
        const { data } = await window.Tesseract.recognize(rotCanvas, "eng");
        const exactImeis = extractExactImeisFromOcr(data?.text || "");
        if (exactImeis.length > 0) {
          inputEl.value = "";
          handleScanSuccess(exactImeis.join(" / "));
          return;
        }
      } catch {}
    }
  }

  // FALLBACK: Open manual cropper
  const readerEl = document.getElementById("reader");
  const cropArea = document.getElementById("photo-crop-area");
  const previewImg = document.getElementById("crop-preview-img");
  const zoomSlider = document.getElementById("crop-zoom-slider");

  cropOffsetX = 0;
  cropOffsetY = 0;
  cropRotation = 0;
  if (zoomSlider) zoomSlider.value = "1.4";
  if (previewImg) previewImg.src = url;
  updateCropTransform();

  if (readerEl) readerEl.classList.add("hidden");
  if (cropArea) cropArea.classList.remove("hidden");
  updateScannerModeLabels(true);
  inputEl.value = "";
}

function createImageSliceCanvas(img, startYRatio, endYRatio, rotateDeg = 0) {
  const srcX = 0;
  const srcY = Math.round(img.naturalHeight * startYRatio);
  const srcW = img.naturalWidth;
  const srcH = Math.max(20, Math.round(img.naturalHeight * (endYRatio - startYRatio)));

  const maxSide = 2200;
  const scale = Math.min(maxSide / Math.max(srcW, srcH), 2.5);
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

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

  const natW = previewImg.naturalWidth || 1;
  const natH = previewImg.naturalHeight || 1;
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
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error("Canvas export failed"));
      resolve(new File([blob], name, { type: "image/png" }));
    }, "image/png");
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
  const lines = String(rawText).split(/\r?\n/);
  const exactHits = [];

  for (const line of lines) {
    const upper = line.toUpperCase();
    if (upper.includes("EPR") || upper.includes("CPCB") || upper.includes("BATTERY")) continue;

    // 1. Check spaced/hyphenated/contiguous 15-digit groups on the line
    const directMatches = line.match(/\b\d[\d\s-]{13,22}\d\b/g) || [];
    for (const m of directMatches) {
      const digits = m.replace(/\D/g, "");
      if (digits.length === 15 && isValidImeiLuhn(digits) && !exactHits.includes(digits)) {
        exactHits.push(digits);
      } else if (digits.length > 15 && digits.length <= 20) {
        for (let i = 0; i <= digits.length - 15; i++) {
          const sub = digits.slice(i, i + 15);
          if (isValidImeiLuhn(sub) && !exactHits.includes(sub)) {
            exactHits.push(sub);
          }
        }
      }
    }

    // 2. Gentle OCR fix (O->0, I/l->1) on IMEI-labeled lines
    if (exactHits.length === 0 && /IMEI/i.test(upper)) {
      const normalized = upper.replace(/O/g, "0").replace(/[IL|]/g, "1").replace(/[^\d]/g, "");
      for (let i = 0; i <= normalized.length - 15; i++) {
        const sub = normalized.slice(i, i + 15);
        if (isValidImeiLuhn(sub) && !exactHits.includes(sub)) {
          exactHits.push(sub);
        }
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
  const isImeiMode = isImeiTarget();
  const hintEl = document.getElementById("scanner-hint");

  const oldPicker = document.getElementById("imei-candidate-picker");
  if (oldPicker) oldPicker.remove();

  if (hintEl) {
    hintEl.textContent = isImeiMode
      ? "Decoding IMEI barcode..."
      : "Reading product barcode...";
  }

  const guideBoxCanvas = captureGuideBoxCanvas("full");
  const textStripCanvas = captureGuideBoxCanvas("bottom-text");

  const detector = await getSafeBarcodeDetector();
  if (detector) {
    try {
      const hits = await detector.detect(guideBoxCanvas);
      if (hits && hits.length > 0) {
        const sortedHits = Array.from(hits).sort((a, b) => ((a?.boundingBox?.y || 0) - (b?.boundingBox?.y || 0)));
        const vals = [...new Set(sortedHits.map((h) => String(h.rawValue || "").trim()).filter(Boolean))];
        if (isImeiMode) {
          const validImeis = vals.map(extractCleanImeiFromRaw).filter((v) => v && isValidImeiLuhn(v));
          if (validImeis.length > 0) {
            handleScanSuccess(pairDualImeis([...new Set(validImeis)]).join(" / "));
            return;
          }
        } else if (vals[0]) {
          handleScanSuccess(vals[0]);
          return;
        }
      }
    } catch {}
  }

  try {
    const cropFile = await canvasToFile(guideBoxCanvas, "guide-box.png");
    const code = await decodeFileWithHtml5Qrcode(cropFile);
    if (code) {
      if (!isImeiMode) {
        handleScanSuccess(code);
        return;
      }
      const imei = extractCleanImeiFromRaw(code);
      if (imei && isValidImeiLuhn(imei)) {
        handleScanSuccess(imei);
        return;
      }
    }
  } catch {}

  if (isImeiMode && window.Tesseract) {
    for (const c of [textStripCanvas, guideBoxCanvas]) {
      try {
        if (hintEl) hintEl.textContent = "Reading printed digits...";
        const { data } = await window.Tesseract.recognize(c, "eng");
        const exactImeis = extractExactImeisFromOcr(data?.text || "");
        if (exactImeis.length > 0) {
          handleScanSuccess(exactImeis.join(" / "));
          return;
        }
      } catch {}
    }
  }

  updateScannerModeLabels(true);
  showInlineMessage(
    isImeiMode
      ? "Could not read that IMEI clearly. Center ONE IMEI barcode + digits inside the box and tap Scan."
      : "Could not read the barcode. Keep white margin visible on both left and right edges of the bars."
  );
}

window.openScanner = openScanner;
window.closeScanner = closeScanner;
window.instantAutoScanPhoto = instantAutoScanPhoto;
window.scanCroppedRegion = scanCroppedRegion;
window.updateCropTransform = updateCropTransform;
window.rotateCropImage = rotateCropImage;
window.mcGetSafeBarcodeDetector = getSafeBarcodeDetector;
window.mcDecodeFileWithHtml5Qrcode = decodeFileWithHtml5Qrcode;

// =========================================================
// UNIVERSAL VOICE SEARCH (Web Speech API) + HINDI/HINGLISH -> ENGLISH
// Understands Hindi & Hinglish everywhere (brands, models, 0-100 numbers,
// names, IMEI digits) and strips trailing "folder"/"display"/"ka"/"dikhao"
// =========================================================
let activeVoiceRec = null;
let mcVoiceLang = localStorage.getItem("mc_voice_lang_v1") || "hi-IN";

const MC_MIC_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`;
const MC_SCAN_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="8" y1="8" x2="8" y2="16"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="16" y1="8" x2="16" y2="16"/></svg>`;

const MC_DEVANAGARI_DIGITS = { "०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9" };

// Multi-word & single-word Devanagari shop dictionary (longest phrases first)
const MC_HI_PHRASE_MAP = [
  ["सुपर एमोलेड", "Super AMOLED"], ["सुपर अमोलेड", "Super AMOLED"],
  ["चार्जिंग पत्ता", "Charging Strip"], ["चार्जिंग जैक", "Charging Jack"],
  ["वन प्लस", "OnePlus"], ["आई फोन", "iPhone"], ["आइ फोन", "iPhone"],
  ["रियल मी", "Realme"], ["रीयल मी", "Realme"], ["इन सेल", "Incell"],
  ["टी एफ टी", "TFT"], ["ओ जी", "OG"], ["जी एक्स", "GX"], ["डी डी", "DD"],
  ["फाइव जी", "5G"], ["फोर जी", "4G"], ["पांच जी", "5G"], ["चार जी", "4G"],
  ["5 जी", "5G"], ["4 जी", "4G"], ["सी ई", "CE"], ["सीई", "CE"], ["एफई", "FE"], ["एसई", "SE"], ["जीटी", "GT"], ["ए एम ओ एल ई डी", "AMOLED"],
  ["डेढ़ सौ", "150"], ["डेढ सौ", "150"], ["ढाई सौ", "250"], ["सवा सौ", "125"],
  ["पौने दो सौ", "175"], ["डबल ज़ीरो", "00"], ["डबल जीरो", "00"],
  // Brands
  ["ओप्पो", "Oppo"], ["ओपो", "Oppo"], ["अपो", "Oppo"], ["औप्पो", "Oppo"],
  ["वीवो", "Vivo"], ["विवो", "Vivo"], ["बिबो", "Vivo"], ["बीवो", "Vivo"],
  ["सैमसंग", "Samsung"], ["सैमसग", "Samsung"], ["समसंग", "Samsung"], ["सैम संग", "Samsung"],
  ["रेडमी", "Redmi"], ["रेड्मी", "Redmi"], ["रेड मी", "Redmi"],
  ["रियलमी", "Realme"], ["रीयलमी", "Realme"], ["रियलमे", "Realme"],
  ["शाओमी", "Xiaomi"], ["श्याओमी", "Xiaomi"], ["शियोमी", "Xiaomi"], ["शाउमी", "Xiaomi"],
  ["पोकोफोन", "Poco"], ["पोको", "Poco"], ["पॉको", "Poco"],
  ["वनप्लस", "OnePlus"], ["वनपल्स", "OnePlus"],
  ["आईफोन", "iPhone"], ["आइफोन", "iPhone"], ["ऐप्पल", "Apple"], ["एप्पल", "Apple"],
  ["मोटोरोला", "Motorola"], ["मोटो", "Moto"],
  ["इनफिनिक्स", "Infinix"], ["इनफ़िनिक्स", "Infinix"],
  ["टेक्नो", "Tecno"], ["टेकनो", "Tecno"],
  ["आईक्यूओओ", "iQOO"], ["आईक्यूओ", "iQOO"], ["आईक्यू", "iQOO"], ["आइकू", "iQOO"], ["आइक्यू", "iQOO"],
  ["नोकिया", "Nokia"], ["नथिंग", "Nothing"], ["सीएमएफ", "CMF"],
  ["गूगल", "Google"], ["पिक्सेल", "Pixel"], ["पिक्सल", "Pixel"],
  ["लावा", "Lava"], ["माइक्रोमैक्स", "Micromax"], ["कार्बन", "Karbonn"],
  ["ऑनर", "Honor"], ["होनर", "Honor"], ["हुवावे", "Huawei"], ["हुआवेई", "Huawei"],
  ["लेनोवो", "Lenovo"], ["असूस", "Asus"], ["एसस", "Asus"], ["सोनी", "Sony"],
  ["जियोनी", "Gionee"], ["जीओनी", "Gionee"], ["जियो", "Jio"], ["आईटेल", "Itel"], ["आइटेल", "Itel"],
  ["पानासोनिक", "Panasonic"], ["पैनासोनिक", "Panasonic"], ["एयरटेल", "Airtel"],
  ["एमआई", "Mi"], ["मी", "Mi"],
  // Model qualifiers & qualities
  ["नॉर्ड", "Nord"], ["नोर्ड", "Nord"], ["नार्ड", "Nord"],
  ["नोट", "Note"], ["प्रो", "Pro"], ["मैक्स", "Max"], ["मेक्स", "Max"],
  ["प्लस", "Plus"], ["लाइट", "Lite"], ["मिनी", "Mini"], ["अल्ट्रा", "Ultra"],
  ["पावर", "Power"], ["प्राइम", "Prime"], ["प्ले", "Play"], ["कोर", "Core"],
  ["एज", "Edge"], ["फ्यूजन", "Fusion"], ["नियो", "Neo"], ["गो", "Go"],
  ["सीरीज", "Series"], ["सीरीज़", "Series"],
  ["इनसेल", "Incell"], ["इंसेल", "Incell"], ["टीएफटी", "TFT"],
  ["एमोलेड", "AMOLED"], ["अमोलेड", "AMOLED"], ["ओलेड", "OLED"],
  ["ओरिजिनल", "OG"], ["ओरिजनल", "OG"], ["ओजी", "OG"],
  ["डायमंड", "Diamond"], ["क्राउन", "Crown"], ["जीएक्स", "GX"], ["डीडी", "DD"],
  // Parts / Folder words
  ["फोल्डर्स", "folders"], ["फ़ोल्डर", "folder"], ["फोल्डर", "folder"],
  ["डिस्प्ले", "display"], ["डिस्पले", "display"], ["स्क्रीन", "screen"],
  ["कॉम्बो", "combo"], ["काम्बो", "combo"], ["एलसीडी", "LCD"],
  ["बैटरी", "battery"], ["बैट्री", "battery"], ["चार्जर", "charger"],
  ["केबल", "cable"], ["डाटा", "data"], ["पैनल", "panel"],
  ["हेडफोन", "headphone"], ["हेडफ़ोन", "headphone"], ["ईयरफोन", "earphone"], ["इयरफोन", "earphone"],
  ["नेकबैंड", "neckband"], ["टेंपर्ड", "tempered"], ["ग्लास", "glass"], ["कवर", "cover"],
  ["स्पीकर", "speaker"], ["माइक", "mic"], ["कैमरा", "camera"], ["पत्ता", "strip"],
  ["टच", "touch"], ["बैक", "back"], ["बॉक्स", "box"], ["नंबर", "number"],
  ["आईएमईआई", "IMEI"], ["कीमत", "price"], ["रेट", "rate"], ["दाम", "price"],
  ["क्वालिटी", "quality"], ["पीस", "pcs"], ["स्टॉक", "stock"],
  ["काला", "Black"], ["ब्लैक", "Black"], ["सफेद", "White"], ["व्हाइट", "White"],
  ["नीला", "Blue"], ["ब्लू", "Blue"], ["हरा", "Green"], ["ग्रीन", "Green"],
  ["लाल", "Red"], ["रेड", "Red"], ["गोल्डन", "Gold"], ["गोल्ड", "Gold"],
  ["सिल्वर", "Silver"], ["पर्पल", "Purple"], ["ग्रे", "Grey"], ["मोबाइल", "mobile"], ["फोन", "phone"],
  // Search filler words (stripped when forSearch=true)
  ["दिखाइए", "dikhao"], ["दिखाओ", "dikhao"], ["दिखाना", "dikhao"],
  ["ढूंढो", "dhundo"], ["ढूढो", "dhundo"], ["खोजो", "khojo"],
  ["निकालो", "nikalo"], ["बताओ", "batao"], ["चाहिए", "chahiye"],
  ["देखना", "dekhna"], ["सर्च", "search"], ["चेक", "check"],
  ["वाला", "wala"], ["वाली", "wali"], ["वाले", "wale"],
  ["भैया", "bhaiya"], ["भाई", "bhai"], ["प्लीज", "please"], ["सर", "sir"],
  ["का", "ka"], ["की", "ki"], ["के", "ke"], ["है", "hai"], ["क्या", "kya"], ["में", "me"]
];

// Complete Hindi numbers 0-100 in Devanagari
const MC_HI_NUM_DEV = {
  "जीरो": "0", "ज़ीरो": "0", "शून्य": "0", "सिफर": "0",
  "एक": "1", "दो": "2", "तीन": "3", "चार": "4", "पांच": "5", "पाँच": "5",
  "छह": "6", "छे": "6", "छः": "6", "सात": "7", "आठ": "8", "नौ": "9", "दस": "10",
  "ग्यारह": "11", "बारह": "12", "तेरह": "13", "चौदह": "14", "पंद्रह": "15", "पन्द्रह": "15",
  "सोलह": "16", "सत्रह": "17", "अठारह": "18", "उन्नीस": "19", "बीस": "20",
  "इक्कीस": "21", "बाईस": "22", "तेईस": "23", "तेइस": "23", "चौबीस": "24", "पच्चीस": "25",
  "छब्बीस": "26", "सत्ताईस": "27", "अट्ठाईस": "28", "अठाईस": "28", "उनतीस": "29", "उन्तीस": "29", "तीस": "30",
  "इकतीस": "31", "इकत्तीस": "31", "बत्तीस": "32", "तैंतीस": "33", "तेंतीस": "33", "चौंतीस": "34", "पैंतीस": "35",
  "छत्तीस": "36", "सैंतीस": "37", "अड़तीस": "38", "अरतीस": "38", "उनतालीस": "39", "उन्तालीस": "39", "चालीस": "40",
  "इकतालीस": "41", "बयालीस": "42", "तैंतालीस": "43", "चवालीस": "44", "चौवालीस": "44", "पैंतालीस": "45",
  "छियालीस": "46", "सैंतालीस": "47", "अड़तालीस": "48", "अरतालीस": "48", "उनचास": "49", "पचास": "50",
  "इक्यावन": "51", "इक्कावन": "51", "बावन": "52", "तिरेपन": "53", "तिरपन": "53", "चौवन": "54", "पचपन": "55",
  "छप्पन": "56", "सत्तावन": "57", "अट्ठावन": "58", "अठावन": "58", "उनसठ": "59", "साठ": "60",
  "इकसठ": "61", "बासठ": "62", "तिरसठ": "63", "तिरेसठ": "63", "चौंसठ": "64", "चोसठ": "64", "पैंसठ": "65",
  "छियासठ": "66", "सड़सठ": "67", "सरसठ": "67", "अड़सठ": "68", "अरसठ": "68", "उनहत्तर": "69", "सत्तर": "70",
  "इकहत्तर": "71", "बहत्तर": "72", "तिहत्तर": "73", "चौहत्तर": "74", "पचहत्तर": "75",
  "छिहत्तर": "76", "सतहत्तर": "77", "सत्तहत्तर": "77", "अठहत्तर": "78", "अठ्ठहत्तर": "78", "उनासी": "79", "अस्सी": "80",
  "इक्यासी": "81", "बयासी": "82", "तिरासी": "83", "तेरासी": "83", "तीरासी": "83", "चौरासी": "84", "पचासी": "85",
  "छियासी": "86", "सत्तासी": "87", "सतासी": "87", "अठासी": "88", "अट्ठासी": "88", "नवासी": "89", "नब्बे": "90",
  "इक्यानवे": "91", "बानवे": "92", "तिरानवे": "93", "चौरानवे": "94", "पचानवे": "95",
  "छियानवे": "96", "सत्तानवे": "97", "सतानवे": "97", "अट्ठानवे": "98", "अठानवे": "98", "निन्यानवे": "99", "सौ": "100",
  "हज़ार": "1000", "हजार": "1000"
};

// Complete Hindi numbers 0-100 in Hinglish / romanized spellings (unambiguous ones)
const MC_HI_NUM_ROMAN = {
  zero: "0", shunya: "0", sifar: "0",
  ek: "1", teen: "3", tin: "3", char: "4", chaar: "4", paanch: "5", panch: "5",
  chhe: "6", che: "6", chhah: "6", cheh: "6", saat: "7", sat: "7", aath: "8", ath: "8", nau: "9", das: "10",
  gyarah: "11", gyara: "11", barah: "12", baarah: "12", bara: "12", terah: "13", tera: "13",
  chaudah: "14", chauda: "14", chodah: "14", pandrah: "15", pandra: "15",
  solah: "16", sola: "16", satrah: "17", satra: "17", atharah: "18", athara: "18",
  unnis: "19", unnees: "19", bees: "20", bis: "20",
  ikkis: "21", ikkees: "21", bais: "22", baees: "22", teis: "23", teees: "23",
  chaubis: "24", chobis: "24", pachchis: "25", pachis: "25", pacchis: "25",
  chhabbis: "26", chabbis: "26", sattais: "27", sattaees: "27", atthais: "28", athais: "28",
  untis: "29", untees: "29", unnatis: "29", tees: "30", tis: "30",
  ikattis: "31", iktis: "31", battis: "32", battees: "32", taintis: "33", tentis: "33",
  chauntis: "34", chautis: "34", chontis: "34", paintis: "35", pentis: "35",
  chhattis: "36", chattis: "36", saintis: "37", sentis: "37", adtis: "38", artis: "38",
  untalis: "39", untaalis: "39", chalis: "40", chaalis: "40",
  iktalis: "41", iktaalis: "41", bayalis: "42", bayaalis: "42", taintalis: "43", tentalis: "43",
  chawalis: "44", chauwalis: "44", paintalis: "45", pentalis: "45",
  chhiyalis: "46", chiyalis: "46", saintalis: "47", sentalis: "47", adtalis: "48", artalis: "48",
  unchas: "49", unchaas: "49", pachas: "50", pachaas: "50",
  ikyawan: "51", ikkawan: "51", bawan: "52", baawan: "52", tirpan: "53", tirepan: "53",
  chauwan: "54", chowan: "54", pachpan: "55", chhappan: "56", chappan: "56",
  sattawan: "57", satawan: "57", atthawan: "58", athawan: "58", unsath: "59", sath: "60", saath: "60",
  iksath: "61", basath: "62", baasath: "62", tirsath: "63", tiresath: "63",
  chausath: "64", chonsath: "64", painsath: "65", pensath: "65",
  chhiyasath: "66", chiyasath: "66", sarsath: "67", sadsath: "67", adsath: "68", arsath: "68",
  unhattar: "69", unhatar: "69", sattar: "70", satar: "70",
  ikhattar: "71", ikhatar: "71", bahattar: "72", bahatar: "72", tihattar: "73", tihatar: "73",
  chauhattar: "74", chohattar: "74", pachhattar: "75", pachhatar: "75",
  chhihattar: "76", chihattar: "76", satthattar: "77", sathattar: "77", athhattar: "78", athattar: "78",
  unasi: "79", unaasi: "79", assi: "80", assee: "80",
  ikyasi: "81", ikyaasi: "81", bayasi: "82", bayaasi: "82",
  teerasi: "83", tirasi: "83", terasi: "83", tiraasi: "83", teeraasi: "83", tirassi: "83",
  chaurasi: "84", choraasi: "84", chorasi: "84", pachasi: "85", pachaasi: "85",
  chhiyasi: "86", chiyasi: "86", satasi: "87", sattasi: "87",
  athasi: "88", atthasi: "88", navasi: "89", nawasi: "89",
  nabbe: "90", nabve: "90", ikyanve: "91", ikyanbe: "91", banve: "92", banbe: "92",
  tiranve: "93", tiranbe: "93", chauranve: "94", choranve: "94", pachanve: "95", pachanbe: "95",
  chhiyanve: "96", chiyanve: "96", sattanve: "97", satanve: "97",
  atthanve: "98", athanve: "98", ninyanve: "99", ninyanbe: "99", sau: "100", so: "100",
  hazaar: "1000", hajar: "1000"
};

// Hinglish brand/model spelling variants -> canonical English
const MC_HINGLISH_CANON = {
  opo: "Oppo", oppo: "Oppo", appo: "Oppo",
  vibo: "Vivo", vivo: "Vivo", bivo: "Vivo",
  samsang: "Samsung", samsung: "Samsung", semsang: "Samsung",
  redmi: "Redmi", redme: "Redmi",
  realme: "Realme", riyalme: "Realme", realmi: "Realme",
  oneplus: "OnePlus", oneplush: "OnePlus",
  iphone: "iPhone", ifone: "iPhone", aifone: "iPhone",
  iqoo: "iQOO", iku: "iQOO", iqooz: "iQOO Z",
  poco: "Poco", pokko: "Poco",
  moto: "Moto", motorola: "Motorola",
  infinix: "Infinix", infenix: "Infinix",
  tecno: "Tecno", techno: "Tecno",
  nokia: "Nokia", nothing: "Nothing", lava: "Lava", itel: "Itel",
  nord: "Nord", nard: "Nord", note: "Note", pro: "Pro", max: "Max", plus: "Plus",
  lite: "Lite", mini: "Mini", ultra: "Ultra", prime: "Prime", power: "Power",
  incell: "Incell", insel: "Incell", tft: "TFT", amoled: "AMOLED", oled: "OLED",
  og: "OG", gx: "GX", dd: "DD", diamond: "Diamond", crown: "Crown"
};

// Devanagari single English letter names
const MC_HI_LETTERS = {
  "ए": "A", "बी": "B", "सी": "C", "डी": "D", "ई": "E", "एफ": "F", "एफ़": "F",
  "जी": "G", "एच": "H", "आई": "I", "आइ": "I", "जे": "J", "के": "K", "एल": "L",
  "एम": "M", "एन": "N", "ओ": "O", "पी": "P", "क्यू": "Q", "आर": "R", "एस": "S",
  "टी": "T", "यू": "U", "वी": "V", "डब्ल्यू": "W", "डब्लू": "W", "एक्स": "X",
  "वाई": "Y", "वाय": "Y", "जेड": "Z", "ज़ेड": "Z"
};

// Phonetic Devanagari -> Latin fallback (handles customer names & unknown models)
const MC_DEV_VOWELS = {
  "अ": "a", "आ": "a", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u",
  "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऋ": "ri", "ऑ": "o", "ऍ": "e"
};
const MC_DEV_MATRAS = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai",
  "ो": "o", "ौ": "au", "ृ": "ri", "ॉ": "o", "ॅ": "e"
};
const MC_DEV_CONS = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n",
  "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
  "ष": "sh", "स": "s", "ह": "h", "ळ": "l",
  "क़": "q", "ख़": "kh", "ग़": "gh", "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f"
};

function transliterateDevanagariWord(word) {
  let out = "";
  const chars = Array.from(word);
  for (let i = 0; i < chars.length; i++) {
    let ch = chars[i];
    const next = chars[i + 1] || "";
    if (next === "़" && MC_DEV_CONS[ch + "़"]) {
      ch = ch + "़";
      i++;
    }
    const after = chars[i + 1] || "";
    if (MC_DEV_CONS[ch]) {
      out += MC_DEV_CONS[ch];
      if (after === "्") {
        i++;
      } else if (MC_DEV_MATRAS[after]) {
        out += MC_DEV_MATRAS[after];
        i++;
      } else if (i < chars.length - 1 && after !== "ं" && after !== "ँ" && after !== "ः") {
        out += "a";
      } else if (after === "ं" || after === "ँ") {
        out += "an";
        i++;
      }
    } else if (MC_DEV_VOWELS[ch]) {
      out += MC_DEV_VOWELS[ch];
    } else if (MC_DEV_MATRAS[ch]) {
      out += MC_DEV_MATRAS[ch];
    } else if (ch === "ं" || ch === "ँ") {
      out += "n";
    } else if (ch === "्" || ch === "़" || ch === "।") {
      // skip
    } else {
      out += ch;
    }
  }
  return out;
}

const MC_SEARCH_STOP_WORDS = new Set([
  "folder", "folders", "display", "screen", "combo", "lcd",
  "ka", "ki", "ke", "wala", "wali", "wale", "me", "mein", "ko", "se", "par",
  "dikhao", "dikhaiye", "dhundo", "khojo", "nikalo", "batao", "chahiye",
  "dekhna", "search", "check", "hai", "kya", "please", "pls", "bhaiya", "bhai", "sir", "stock"
]);

function normalizeVoiceText(raw, opts = {}) {
  const digitsOnly = Boolean(opts.digitsOnly);
  const forSearch = Boolean(opts.forSearch);
  let s = String(raw || "").trim();
  if (!s) return "";

  // 1) Devanagari digits -> ASCII digits
  s = s.replace(/[०-९]/g, (d) => MC_DEVANAGARI_DIGITS[d] || d);
  s = s.replace(/[।,!?]+/g, " ").replace(/\.+$/g, " ");

  // 2) Replace Devanagari multi-word & single-word shop terms/brands
  for (const [hi, en] of MC_HI_PHRASE_MAP) {
    if (s.includes(hi)) {
      const rx = new RegExp(`(^|[\\s\\-/])${hi.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[\\s\\-/0-9])`, "g");
      s = s.replace(rx, `$1${en}`);
    }
  }

  // 3) Tokenize and convert Hindi numbers, Devanagari English letters, Hinglish brands & fallback transliteration
  const rawTokens = s.split(/\s+/).filter(Boolean);
  const converted = rawTokens.map((tok) => {
    const cleanTok = tok.trim();
    if (!cleanTok) return "";
    // Check Devanagari number attached to nothing or letters (e.g. "ए83", "वाई20", "तिरासी")
    if (MC_HI_NUM_DEV[cleanTok] !== undefined) return MC_HI_NUM_DEV[cleanTok];
    if (MC_HI_LETTERS[cleanTok] !== undefined) return MC_HI_LETTERS[cleanTok];

    // Check Devanagari prefix + digits (e.g. "वाई20" -> "Y20", "ए83" -> "A83")
    const devPrefM = cleanTok.match(/^([\u0900-\u097F]+)(\d+[a-zA-Z]*)$/);
    if (devPrefM) {
      const pref = MC_HI_LETTERS[devPrefM[1]] || transliterateDevanagariWord(devPrefM[1]);
      return `${pref}${devPrefM[2]}`;
    }

    const low = cleanTok.toLowerCase();
    // Romanized Hindi numbers (guard "do"/"no" to avoid breaking English text)
    if (digitsOnly && low === "no") return "9";
    if (digitsOnly && low === "do") return "2";
    if (MC_HI_NUM_ROMAN[low] !== undefined) return MC_HI_NUM_ROMAN[low];
    // Canonical Hinglish brand/model spelling
    if (MC_HINGLISH_CANON[low] !== undefined) return MC_HINGLISH_CANON[low];

    // Any remaining Devanagari word -> phonetic English transliteration
    if (/[\u0900-\u097F]/.test(cleanTok)) {
      const tr = transliterateDevanagariWord(cleanTok);
      return tr ? tr.charAt(0).toUpperCase() + tr.slice(1) : "";
    }
    return cleanTok;
  }).filter(Boolean);

  if (digitsOnly) {
    // Handle spoken multipliers like "5 100" -> 500, "12 1000" -> 12000
    let joined = converted.join(" ");
    joined = joined.replace(/\b(\d+)\s+1000\b/g, (_, n) => String(Number(n) * 1000));
    joined = joined.replace(/\b(\d+)\s+100\b/g, (_, n) => String(Number(n) * 100));
    return joined.replace(/\D/g, "");
  }

  let outTokens = converted;
  // Convert "15 1000" -> "15000", "5 100" -> "500" for price speech in forms
  const combinedNums = [];
  for (let i = 0; i < outTokens.length; i++) {
    const cur = outTokens[i];
    const nxt = outTokens[i + 1];
    if (/^\d+$/.test(cur) && (nxt === "100" || nxt === "1000")) {
      combinedNums.push(String(Number(cur) * Number(nxt)));
      i++;
    } else {
      combinedNums.push(cur);
    }
  }
  outTokens = combinedNums;

  // Strip trailing / filler shop speech words when searching (keep if everything would be stripped)
  if (forSearch) {
    const filtered = outTokens.filter((t) => !MC_SEARCH_STOP_WORDS.has(t.toLowerCase()));
    if (filtered.length > 0) outTokens = filtered;
  }

  // Merge single model series letter + number: "A 83" -> "A83", "Y 20" -> "Y20", "M 32" -> "M32", "C 35" -> "C35"
  const merged = [];
  for (let i = 0; i < outTokens.length; i++) {
    const cur = outTokens[i];
    const nxt = outTokens[i + 1];
    if (/^[a-zA-Z]$/.test(cur) && nxt && /^\d{1,3}[a-zA-Z]?$/.test(nxt)) {
      // Avoid merging standalone "i 14" etc. unless preceded by a brand — actually fine for mobile models (A83, Y20, M32, C35, V29, S23, F19, G85, T3, Z9)
      merged.push(cur.toUpperCase() + nxt.toUpperCase());
      i++;
    } else if (/^[a-zA-Z]$/.test(cur)) {
      merged.push(cur.toUpperCase());
    } else {
      merged.push(cur);
    }
  }

  // Clean up spacing & normalize casing for known model words
  return merged.join(" ").replace(/\s{2,}/g, " ").trim();
}

function mcSearchMatchesQuery(haystack, rawQuery) {
  const qRaw = String(rawQuery || "").trim();
  if (!qRaw) return true;
  const hLow = String(haystack || "").toLowerCase();
  const qLow = qRaw.toLowerCase();
  if (hLow.includes(qLow)) return true;

  const normQ = normalizeVoiceText(qRaw, { forSearch: true });
  const normLow = normQ.toLowerCase();
  if (normLow && hLow.includes(normLow)) return true;

  const compact = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const hComp = compact(hLow);
  const qComp = compact(normLow || qLow);
  if (qComp.length >= 2 && hComp.includes(qComp)) return true;

  // Token match: every meaningful word/model code in the query exists in the item text
  // e.g. "Vivo Y20" matches "Vivo Y12 / Y15 / Y20 (Incell)"!
  const tokens = (normLow || qLow).split(/\s+/).filter((t) => t.length >= 1);
  if (tokens.length >= 2 && tokens.every((t) => hLow.includes(t) || hComp.includes(compact(t)))) {
    return true;
  }
  return false;
}

window.mcNormalizeVoiceText = normalizeVoiceText;
window.mcSearchMatchesQuery = mcSearchMatchesQuery;

function cleanVoiceQuery(raw, digitsOnly = false, forSearch = false) {
  return normalizeVoiceText(raw, { digitsOnly, forSearch });
}

function stopVoiceSearch() {
  if (activeVoiceRec) {
    try { activeVoiceRec.abort(); } catch {}
    activeVoiceRec = null;
  }
  document.getElementById("mc-voice-overlay")?.remove();
  document.querySelectorAll(".mc-voice-btn.listening").forEach((b) => b.classList.remove("listening"));
}

window.mcStartVoiceSearch = function (targetInputOrId, opts = {}) {
  const input =
    typeof targetInputOrId === "string"
      ? document.getElementById(targetInputOrId)
      : targetInputOrId || getVisibleSectionSearchInput();

  if (!input) {
    notifyScanSuccess("Open any section search bar to use voice search.");
    return;
  }

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Voice search works in Chrome / Android. Use keyboard mic instead.", true);
    }
    input.focus();
    return;
  }

  stopVoiceSearch();
  const isSearchTarget = opts.forSearch !== undefined
    ? Boolean(opts.forSearch)
    : /search/i.test(String(input.id || "") + " " + String(input.type || ""));

  const overlay = document.createElement("div");
  overlay.id = "mc-voice-overlay";
  overlay.innerHTML = `
    <div class="mc-voice-card" role="dialog" aria-modal="true">
      <div class="mc-voice-pulse">${MC_MIC_SVG}</div>
      <div class="mc-voice-title">Listening (${mcVoiceLang === "hi-IN" ? "Hindi + English" : "English + Hindi"})...</div>
      <div class="mc-voice-sub" id="mc-voice-transcript">Say model, folder, name, or IMEI in Hindi or English</div>
      <div class="mc-voice-actions">
        <button type="button" id="mc-voice-lang-btn" class="mc-voice-chip" title="Switch voice recognition language">${mcVoiceLang === "hi-IN" ? "HI" : "EN"}</button>
        <button type="button" id="mc-voice-stop-btn" class="mc-voice-stop">Stop</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) stopVoiceSearch(); });

  const transcriptEl = document.getElementById("mc-voice-transcript");
  const langBtn = document.getElementById("mc-voice-lang-btn");
  const stopBtn = document.getElementById("mc-voice-stop-btn");
  if (stopBtn) stopBtn.onclick = stopVoiceSearch;
  if (langBtn) {
    langBtn.onclick = () => {
      mcVoiceLang = mcVoiceLang === "hi-IN" ? "en-IN" : "hi-IN";
      localStorage.setItem("mc_voice_lang_v1", mcVoiceLang);
      langBtn.textContent = mcVoiceLang === "hi-IN" ? "HI" : "EN";
      window.mcStartVoiceSearch(input, opts);
    };
  }

  const startRec = () => {
    const rec = new SpeechRec();
    activeVoiceRec = rec;
    rec.lang = mcVoiceLang;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.continuous = false;

    let finalText = "";

    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript || "";
        if (res.isFinal) finalText += txt + " ";
        else interim += txt;
      }
      const rawHeard = String(finalText || interim).trim();
      const preview = cleanVoiceQuery(rawHeard, Boolean(opts.digitsOnly), isSearchTarget);
      if (transcriptEl && preview) {
        transcriptEl.textContent = rawHeard && rawHeard.toLowerCase() !== preview.toLowerCase()
          ? `${preview}  (${rawHeard})`
          : preview;
      }
      if (preview) {
        input.value = preview;
        dispatchInputUpdate(input);
      }
    };

    rec.onerror = (err) => {
      const inIframe = window.self !== window.top;
      const msg =
        err?.error === "not-allowed" || err?.error === "service-not-allowed"
          ? inIframe
            ? "Mic blocked in preview. Open the app directly in Chrome or on your phone and tap Allow once."
            : "Tap the lock/site icon in your browser bar and allow Microphone once to use voice search."
          : err?.error === "no-speech"
          ? "No speech heard. Tap mic and try again."
          : "Voice search paused. Please try again.";
      stopVoiceSearch();
      if (typeof window.mcShowToast === "function") window.mcShowToast(msg, true);
    };

    rec.onend = () => {
      const cleanFinal = cleanVoiceQuery(finalText || input.value, Boolean(opts.digitsOnly), isSearchTarget);
      stopVoiceSearch();
      if (cleanFinal && finalText) {
        input.value = cleanFinal;
        dispatchInputUpdate(input);
        notifyScanSuccess(`Searched: "${cleanFinal}"`);
      }
    };

    try {
      rec.start();
    } catch {
      stopVoiceSearch();
    }
  };

  startRec();
};

function enhanceSingleInput(inputId, opts = {}) {
  const input = document.getElementById(inputId);
  if (!input || input.dataset.mcEnhanced === "1") return;
  input.dataset.mcEnhanced = "1";

  const parent = input.parentElement;
  if (!parent) return;

  const wrapper = document.createElement("div");
  wrapper.className = "mc-search-enhance-wrap";
  parent.insertBefore(wrapper, input);
  wrapper.appendChild(input);

  if (opts.voice !== false) {
    const micBtn = document.createElement("button");
    micBtn.type = "button";
    micBtn.className = "mc-inline-tool-btn mc-voice-btn";
    micBtn.title = "Voice Search (Hindi / English)";
    micBtn.setAttribute("aria-label", "Voice Search (Hindi / English)");
    micBtn.innerHTML = MC_MIC_SVG;
    micBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      micBtn.classList.add("listening");
      window.mcStartVoiceSearch(input, { digitsOnly: Boolean(opts.digitsOnly), forSearch: opts.forSearch !== false });
    });
    wrapper.appendChild(micBtn);
  }

  if (opts.scan !== false) {
    const scanBtn = document.createElement("button");
    scanBtn.type = "button";
    scanBtn.className = "mc-inline-tool-btn mc-scan-inline-btn";
    scanBtn.title = opts.isImei ? "Scan IMEI" : "Scan Barcode / IMEI";
    scanBtn.setAttribute("aria-label", scanBtn.title);
    scanBtn.innerHTML = MC_SCAN_SVG;
    scanBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openScanner(opts.isImei ? "imei" : "search", {
        targetInput: input,
        isImei: Boolean(opts.isImei)
      });
    });
    wrapper.appendChild(scanBtn);
  }
}

window.mcEnhanceSearchBars = function () {
  enhanceSingleInput("table-search", { voice: true, scan: true, forSearch: true });
  enhanceSingleInput("restock-search-input", { voice: true, scan: true, forSearch: true });
  enhanceSingleInput("customer-search", { voice: true, scan: true, forSearch: true });
  enhanceSingleInput("mc-ff-search", { voice: true, scan: true, forSearch: true });
  enhanceSingleInput("mc-sh-search", { voice: true, scan: false, forSearch: true });
  enhanceSingleInput("mc-tx-search-input", { voice: true, scan: true, forSearch: true });
  enhanceSingleInput("mc-rpr-search", { voice: true, scan: false, forSearch: true });
  enhanceSingleInput("mc-qs-imei", { voice: false, scan: true, isImei: true });
};

let mcEnhanceTimer = null;
function scheduleEnhanceSearchBars() {
  if (mcEnhanceTimer) return;
  mcEnhanceTimer = setTimeout(() => {
    mcEnhanceTimer = null;
    try { window.mcEnhanceSearchBars(); } catch {}
  }, 120);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    scheduleEnhanceSearchBars();
    if (window.MutationObserver && document.body) {
      new MutationObserver(scheduleEnhanceSearchBars).observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  });
} else {
  scheduleEnhanceSearchBars();
  if (window.MutationObserver && document.body) {
    new MutationObserver(scheduleEnhanceSearchBars).observe(document.body, {
      childList: true,
      subtree: true
    });
  }
}