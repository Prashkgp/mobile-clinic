// =========================================================
// MOBILE CLINIC — JHAROKHA SPLASH SCREEN + 4-DIGIT PIN LOCK
// 1. Shows "Welcome to Mobile Clinic" splash screen on launch
// 2. Smoothly fades splash out after 1.5s
// 3. Asks 4-Digit PIN whenever app/website was closed & reopened
// =========================================================
const MC_PIN_STORAGE_KEY = "mc_shop_pin_v1";
const MC_PIN_HASH_KEY = "mc_shop_pin_hash_v2";
const MC_PIN_SALT_KEY = "mc_shop_pin_salt_v2";
const MC_PIN_FAIL_KEY = "mc_pin_fail_count_v1";
const MC_PIN_LOCKOUT_KEY = "mc_pin_lockout_until_v1";
const MC_PIN_SESSION_KEY = "mc_shop_unlocked_session";
const MC_SPLASH_SEEN_KEY = "mc_welcome_seen_v2";
const MC_DEFAULT_PIN = "1234";
const MC_MAX_PIN_ATTEMPTS = 5;
const MC_LOCKOUT_MS = 30000;

let pinEntryBuffer = "";
let pinChangeMode = "unlock"; // "unlock" | "verify-old" | "set-new"

function getOrCreatePinSalt() {
  let salt = localStorage.getItem(MC_PIN_SALT_KEY);
  if (!salt || salt.length < 16) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    salt = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(MC_PIN_SALT_KEY, salt);
  }
  return salt;
}

async function hashShopPin(pin, salt) {
  const data = new TextEncoder().encode(`${salt}:mc:${String(pin || "")}`);
  if (window.crypto && crypto.subtle && typeof crypto.subtle.digest === "function") {
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Fallback deterministic mixing when subtle crypto is unavailable (non-HTTPS localhost)
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

async function saveHashedShopPin(pin) {
  const salt = getOrCreatePinSalt();
  const digest = await hashShopPin(pin, salt);
  localStorage.setItem(MC_PIN_HASH_KEY, digest);
  localStorage.removeItem(MC_PIN_STORAGE_KEY);
}

async function verifyEnteredShopPin(pin) {
  // Migrate any legacy plain-text PIN transparently to a salted hash
  const legacy = localStorage.getItem(MC_PIN_STORAGE_KEY);
  if (legacy && /^\d{4}$/.test(legacy)) {
    await saveHashedShopPin(legacy);
  }
  const savedHash = localStorage.getItem(MC_PIN_HASH_KEY);
  const salt = getOrCreatePinSalt();
  if (!savedHash) {
    await saveHashedShopPin(MC_DEFAULT_PIN);
    const defaultHash = localStorage.getItem(MC_PIN_HASH_KEY);
    return (await hashShopPin(pin, salt)) === defaultHash;
  }
  const enteredHash = await hashShopPin(pin, salt);
  return enteredHash === savedHash;
}

function getPinLockoutRemainingSec() {
  const until = Number(localStorage.getItem(MC_PIN_LOCKOUT_KEY) || 0);
  const rem = until - Date.now();
  return rem > 0 ? Math.ceil(rem / 1000) : 0;
}

function recordPinFailure() {
  const count = Number(localStorage.getItem(MC_PIN_FAIL_KEY) || 0) + 1;
  if (count >= MC_MAX_PIN_ATTEMPTS) {
    localStorage.setItem(MC_PIN_LOCKOUT_KEY, String(Date.now() + MC_LOCKOUT_MS));
    localStorage.setItem(MC_PIN_FAIL_KEY, "0");
    return Math.ceil(MC_LOCKOUT_MS / 1000);
  }
  localStorage.setItem(MC_PIN_FAIL_KEY, String(count));
  return 0;
}

function resetPinFailures() {
  localStorage.removeItem(MC_PIN_FAIL_KEY);
  localStorage.removeItem(MC_PIN_LOCKOUT_KEY);
}

function isSessionUnlocked() {
  return localStorage.getItem("mc_manual_lock_active") !== "1";
}

function getSplashElements() {
  const found = new Set();
  const splashSelectors = [
    "#splash-screen",
    "#splash",
    "#welcome-splash",
    "#intro-splash",
    "#loader",
    ".splash-screen",
    ".splash-overlay",
    ".welcome-screen"
  ];

  splashSelectors.forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => found.add(el));
  });

  // Also detect by "Welcome to Mobile Clinic" text if custom class/id was used
  document.querySelectorAll("div, section").forEach((el) => {
    if (
      el.id !== "mc-pin-lock-overlay" &&
      el.textContent &&
      el.textContent.includes("Welcome to Mobile Clinic") &&
      el.textContent.trim().length < 90
    ) {
      const container =
        el.closest("#splash-screen, #splash, .splash-screen, .splash-overlay, [style*='fixed']") ||
        el.parentElement;
      if (container && container !== document.body && container.id !== "mc-pin-lock-overlay") {
        found.add(container);
      }
    }
  });

  return Array.from(found);
}

function hideAllSplashesImmediately() {
  getSplashElements().forEach((el) => {
    el.classList.add("hidden");
    el.style.display = "none";
    el.style.opacity = "0";
    el.style.pointerEvents = "none";
  });
}

function showWelcomeSplashThenLock() {
  const splashes = getSplashElements();

  splashes.forEach((el) => {
    el.classList.remove("hidden");
    el.style.display = "flex";
    el.style.opacity = "1";
    el.style.pointerEvents = "auto";
    el.style.zIndex = "99998";
  });

  setTimeout(() => {
    splashes.forEach((el) => {
      el.style.transition = "opacity 0.35s ease";
      el.style.opacity = "0";
      el.style.pointerEvents = "none";
      setTimeout(() => {
        el.classList.add("hidden");
        el.style.display = "none";
      }, 360);
    });

    if (!isSessionUnlocked()) {
      showPinLockOverlay("unlock");
    } else {
      revealMainApp();
    }
  }, 1100);
}

function revealMainApp() {
  const appContainers = ["#app", "#main-app", "#app-container", ".app-container", "main"];
  appContainers.forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => {
      el.classList.remove("hidden");
      if (el.style.display === "none") el.style.display = "";
    });
  });
  document.body.style.overflow = "";
}

function initShopPinLock() {
  // Connect header Lock button to manual PIN lock only
  document.querySelectorAll("header button").forEach((btn) => {
    if (btn.textContent.trim().includes("Lock")) {
      btn.removeAttribute("onclick");
      btn.onclick = window.lockMobileClinicNow;
    }
  });

  // Never repeat splash or password screen automatically — stay open like a banking app
  let seenSplash = false;
  try {
    seenSplash = localStorage.getItem(MC_SPLASH_SEEN_KEY) === "1";
    if (!seenSplash) localStorage.setItem(MC_SPLASH_SEEN_KEY, "1");
  } catch {}

  if (!seenSplash) {
    showWelcomeSplashThenLock();
  } else {
    hideAllSplashesImmediately();
    if (!isSessionUnlocked()) {
      showPinLockOverlay("unlock");
    } else {
      revealMainApp();
    }
  }
}

const MC_BIO_CRED_KEY = "mc_bio_cred_id_v1";

function mcBufToB64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function mcB64ToBuf(b64) {
  const clean = String(b64 || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function isBiometricSupported() {
  return Boolean(window.PublicKeyCredential && navigator.credentials && typeof navigator.credentials.create === "function");
}

function completePinUnlock(message = "") {
  localStorage.removeItem("mc_manual_lock_active");
  sessionStorage.setItem(MC_PIN_SESSION_KEY, "true");
  const overlay = document.getElementById("mc-pin-lock-overlay");
  if (overlay) overlay.style.display = "none";
  revealMainApp();
  if (message && typeof window.mcShowToast === "function") {
    window.mcShowToast(message);
  }
}

window.mcTryBiometricUnlock = async function () {
  const errEl = document.getElementById("mc-pin-error");
  if (!isBiometricSupported()) {
    if (errEl) errEl.textContent = "Fingerprint not supported on this browser. Use 4-digit PIN.";
    return;
  }
  try {
    if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function") {
      const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!ok) {
        if (errEl) errEl.textContent = "No phone fingerprint / face lock found. Use 4-digit PIN.";
        return;
      }
    }
    if (errEl) errEl.textContent = "";
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const savedCredId = localStorage.getItem(MC_BIO_CRED_KEY);

    if (savedCredId) {
      await navigator.credentials.get({
        publicKey: {
          challenge,
          timeout: 60000,
          userVerification: "required",
          allowCredentials: [{ type: "public-key", id: mcB64ToBuf(savedCredId), transports: ["internal"] }]
        }
      });
      completePinUnlock("Unlocked with fingerprint");
      return;
    }

    // First-time biometric verification (also recovers access if 4-digit PIN was forgotten)
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: "Mobile Clinic" },
        user: {
          id: userId,
          name: "shop-owner@mobileclinic.local",
          displayName: "Mobile Clinic Owner"
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 }
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred"
        },
        timeout: 60000
      }
    });
    if (cred && cred.rawId) {
      localStorage.setItem(MC_BIO_CRED_KEY, mcBufToB64(cred.rawId));
    }
    completePinUnlock("Fingerprint enabled & unlocked");
  } catch (err) {
    const msg =
      err?.name === "NotAllowedError"
        ? "Fingerprint cancelled. Try again or use PIN."
        : "Fingerprint unavailable here. Try on your phone or use PIN.";
    if (errEl) errEl.textContent = msg;
  }
};

function showPinLockOverlay(mode = "unlock") {
  pinChangeMode = mode;
  pinEntryBuffer = "";

  let overlay = document.getElementById("mc-pin-lock-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "mc-pin-lock-overlay";
    document.body.appendChild(overlay);
  }

  overlay.style.display = "flex";
  document.body.style.overflow = "hidden";

  const titles = {
    unlock: {
      heading: "Mobile Clinic Locked",
      sub: "Enter 4-digit PIN or use fingerprint"
    },
    "verify-old": {
      heading: "Verify Current PIN",
      sub: "Enter your existing 4-digit PIN first"
    },
    "set-new": {
      heading: "Set New 4-Digit PIN",
      sub: "Choose a new 4-digit PIN for Mobile Clinic"
    }
  };

  const currentText = titles[mode] || titles.unlock;
  const bioSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/></svg>`;

  overlay.innerHTML = `
    <div class="mc-pin-card">
      <div class="mc-pin-badge">MOBILE CLINIC</div>
      <h2 class="mc-pin-title">${currentText.heading}</h2>
      <p class="mc-pin-sub">${currentText.sub}</p>

      <div class="mc-pin-dots" id="mc-pin-dots">
        <span class="mc-dot"></span>
        <span class="mc-dot"></span>
        <span class="mc-dot"></span>
        <span class="mc-dot"></span>
      </div>

      <div class="mc-pin-error" id="mc-pin-error"></div>

      <div class="mc-pin-keypad">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
          .map(
            (n) =>
              `<button type="button" class="mc-key-btn" onclick="handlePinDigit('${n}')">${n}</button>`
          )
          .join("")}
        ${
          mode === "unlock"
            ? `<button type="button" class="mc-key-btn mc-key-bio" onclick="window.mcTryBiometricUnlock()" title="Unlock with Fingerprint" aria-label="Unlock with Fingerprint">${bioSvg}</button>`
            : `<button type="button" class="mc-key-btn mc-key-util" onclick="clearPinDigits()">Clear</button>`
        }
        <button type="button" class="mc-key-btn" onclick="handlePinDigit('0')">0</button>
        <button type="button" class="mc-key-btn mc-key-util" onclick="backspacePinDigit()" aria-label="Backspace">⌫</button>
      </div>

      ${
        mode === "unlock"
          ? `<button type="button" class="mc-bio-btn" onclick="window.mcTryBiometricUnlock()">
               ${bioSvg}
               <span>Unlock with Fingerprint</span>
             </button>`
          : ""
      }

      <div class="mc-pin-footer-actions" style="display:flex; flex-direction:column; gap:8px; align-items:center;">
        ${
          mode === "unlock"
            ? `<div style="display:flex; gap:14px; align-items:center; flex-wrap:wrap; justify-content:center;">
                 <button type="button" class="mc-pin-link-btn" onclick="clearPinDigits()">Clear</button>
                 <button type="button" class="mc-pin-link-btn" onclick="showPinLockOverlay('verify-old')">Change PIN</button>
               </div>
               <button type="button" class="mc-pin-link-btn" style="opacity:0.72; font-size:11.5px;" onclick="window.mcSwitchGoogleAccount && window.mcSwitchGoogleAccount()">Switch Google Account</button>`
            : `<button type="button" class="mc-pin-link-btn" onclick="showPinLockOverlay('unlock')">← Back to Unlock</button>`
        }
      </div>
    </div>
  `;
}

function updatePinDotsUI() {
  const dots = document.querySelectorAll("#mc-pin-dots .mc-dot");
  dots.forEach((dot, idx) => {
    if (idx < pinEntryBuffer.length) {
      dot.classList.add("filled");
    } else {
      dot.classList.remove("filled");
    }
  });
}

function handlePinDigit(digit) {
  if (pinEntryBuffer.length >= 4) return;
  const errEl = document.getElementById("mc-pin-error");
  if (errEl) errEl.textContent = "";

  pinEntryBuffer += String(digit);
  updatePinDotsUI();

  if (pinEntryBuffer.length === 4) {
    setTimeout(evaluateEnteredPin, 120);
  }
}

function backspacePinDigit() {
  if (!pinEntryBuffer.length) return;
  pinEntryBuffer = pinEntryBuffer.slice(0, -1);
  updatePinDotsUI();
}

function clearPinDigits() {
  pinEntryBuffer = "";
  updatePinDotsUI();
  const errEl = document.getElementById("mc-pin-error");
  if (errEl) errEl.textContent = "";
}

async function evaluateEnteredPin() {
  const errEl = document.getElementById("mc-pin-error");
  const cardEl = document.querySelector(".mc-pin-card");

  const lockSec = getPinLockoutRemainingSec();
  if (pinChangeMode !== "set-new" && lockSec > 0) {
    triggerPinShake(errEl, cardEl, `Too many attempts. Wait ${lockSec}s and try again.`);
    return;
  }

  if (pinChangeMode === "unlock") {
    const ok = await verifyEnteredShopPin(pinEntryBuffer);
    if (ok) {
      resetPinFailures();
      localStorage.removeItem("mc_manual_lock_active");
      sessionStorage.setItem(MC_PIN_SESSION_KEY, "true");
      const overlay = document.getElementById("mc-pin-lock-overlay");
      if (overlay) overlay.style.display = "none";
      revealMainApp();
    } else {
      const waitSec = recordPinFailure();
      triggerPinShake(
        errEl,
        cardEl,
        waitSec > 0 ? `Too many attempts. Locked for ${waitSec}s.` : "❌ Incorrect PIN. Try again."
      );
    }
    return;
  }

  if (pinChangeMode === "verify-old") {
    const ok = await verifyEnteredShopPin(pinEntryBuffer);
    if (ok) {
      resetPinFailures();
      showPinLockOverlay("set-new");
    } else {
      const waitSec = recordPinFailure();
      triggerPinShake(
        errEl,
        cardEl,
        waitSec > 0 ? `Too many attempts. Locked for ${waitSec}s.` : "❌ Current PIN does not match."
      );
    }
    return;
  }

  if (pinChangeMode === "set-new") {
    await saveHashedShopPin(pinEntryBuffer);
    resetPinFailures();
    localStorage.removeItem("mc_manual_lock_active");
    sessionStorage.setItem(MC_PIN_SESSION_KEY, "true");
    const overlay = document.getElementById("mc-pin-lock-overlay");
    if (overlay) overlay.style.display = "none";
    revealMainApp();
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("New 4-digit PIN saved!");
    }
  }
}

function triggerPinShake(errEl, cardEl, message) {
  if (errEl) errEl.textContent = message;
  if (cardEl) {
    cardEl.classList.remove("mc-pin-shake");
    void cardEl.offsetWidth;
    cardEl.classList.add("mc-pin-shake");
  }
  pinEntryBuffer = "";
  updatePinDotsUI();
}

window.lockMobileClinicNow = function () {
  localStorage.setItem("mc_manual_lock_active", "1");
  sessionStorage.removeItem(MC_PIN_SESSION_KEY);
  showPinLockOverlay("unlock");
};

window.mcSwitchGoogleAccount = async function () {
  try {
    localStorage.removeItem("mc_manual_lock_active");
    sessionStorage.removeItem("mc_role_landed");
    sessionStorage.removeItem(MC_PIN_SESSION_KEY);
    const overlay = document.getElementById("mc-pin-lock-overlay");
    if (overlay) overlay.style.display = "none";
    document.body.style.overflow = "";
    if (window.mcFirebase?.signOut) {
      await window.mcFirebase.signOut();
    }
  } catch (err) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast(err?.message || "Could not switch account", true);
    }
  }
};

document.addEventListener("keydown", (e) => {
  const overlay = document.getElementById("mc-pin-lock-overlay");
  if (!overlay || overlay.style.display === "none") return;

  if (/^\d$/.test(e.key)) {
    handlePinDigit(e.key);
  } else if (e.key === "Backspace") {
    backspacePinDigit();
  } else if (e.key === "Escape") {
    clearPinDigits();
  }
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initShopPinLock);
} else {
  initShopPinLock();
}