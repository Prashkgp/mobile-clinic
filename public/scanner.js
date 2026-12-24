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
// UNIVERSAL VOICE SEARCH (Web Speech API) + MIC & SCAN BAR
// Works in Stock, Folder Finder, 2nd Hand, Khata/Kist, Bills, Restock
// =========================================================
let activeVoiceRec = null;
let mcVoiceLang = localStorage.getItem("mc_voice_lang_v1") || "en-IN";

const MC_MIC_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`;
const MC_SCAN_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="8" y1="8" x2="8" y2="16"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="16" y1="8" x2="16" y2="16"/></svg>`;

function cleanVoiceQuery(raw, digitsOnly = false) {
  let s = String(raw || "").trim().replace(/[।.,!?]+$/g, "").trim();
  if (digitsOnly) return s.replace(/\D/g, "");
  return s;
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

  const overlay = document.createElement("div");
  overlay.id = "mc-voice-overlay";
  overlay.innerHTML = `
    <div class="mc-voice-card" role="dialog" aria-modal="true">
      <div class="mc-voice-pulse">${MC_MIC_SVG}</div>
      <div class="mc-voice-title">Listening...</div>
      <div class="mc-voice-sub" id="mc-voice-transcript">Say item, model name, customer, or IMEI</div>
      <div class="mc-voice-actions">
        <button type="button" id="mc-voice-lang-btn" class="mc-voice-chip">${mcVoiceLang === "hi-IN" ? "HI" : "EN"}</button>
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
    rec.maxAlternatives = 1;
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
      const preview = cleanVoiceQuery(finalText || interim, Boolean(opts.digitsOnly));
      if (transcriptEl && preview) transcriptEl.textContent = preview;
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
      const cleanFinal = cleanVoiceQuery(finalText || input.value, Boolean(opts.digitsOnly));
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

  // Create inline wrapper right around input if parent isn't already a flex row
  const wrapper = document.createElement("div");
  wrapper.className = "mc-search-enhance-wrap";
  parent.insertBefore(wrapper, input);
  wrapper.appendChild(input);

  if (opts.voice !== false) {
    const micBtn = document.createElement("button");
    micBtn.type = "button";
    micBtn.className = "mc-inline-tool-btn mc-voice-btn";
    micBtn.title = "Voice Search";
    micBtn.setAttribute("aria-label", "Voice Search");
    micBtn.innerHTML = MC_MIC_SVG;
    micBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      micBtn.classList.add("listening");
      window.mcStartVoiceSearch(input, { digitsOnly: Boolean(opts.digitsOnly) });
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
  enhanceSingleInput("table-search", { voice: true, scan: true });
  enhanceSingleInput("restock-search-input", { voice: true, scan: true });
  enhanceSingleInput("customer-search", { voice: true, scan: true });
  enhanceSingleInput("mc-ff-search", { voice: true, scan: true });
  enhanceSingleInput("mc-sh-search", { voice: true, scan: false });
  enhanceSingleInput("mc-tx-search-input", { voice: true, scan: true });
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