// =========================================================
// MOBILE CLINIC — JHAROKHA SPLASH SCREEN + 4-DIGIT PIN LOCK
// 1. Shows "Welcome to Mobile Clinic" splash screen on launch
// 2. Smoothly fades splash out after 1.5s
// 3. Asks 4-Digit PIN whenever app/website was closed & reopened
// =========================================================
const MC_PIN_STORAGE_KEY = "mc_shop_pin_v1";
const MC_PIN_SESSION_KEY = "mc_shop_unlocked_session";
const MC_DEFAULT_PIN = "1234";

let pinEntryBuffer = "";
let pinChangeMode = "unlock"; // "unlock" | "verify-old" | "set-new"

function getSavedShopPin() {
  const saved = localStorage.getItem(MC_PIN_STORAGE_KEY);
  return saved && /^\d{4}$/.test(saved) ? saved : MC_DEFAULT_PIN;
}

function isSessionUnlocked() {
  return sessionStorage.getItem(MC_PIN_SESSION_KEY) === "true";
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

function showWelcomeSplashThenLock() {
  const splashes = getSplashElements();

  // Ensure splash screen is visible first on fresh launch
  splashes.forEach((el) => {
    el.classList.remove("hidden");
    el.style.display = "flex";
    el.style.opacity = "1";
    el.style.pointerEvents = "auto";
    el.style.zIndex = "99998";
  });

  // After 1.5 seconds of showing the Jharokha splash screen, fade it out and reveal PIN or App
  setTimeout(() => {
    splashes.forEach((el) => {
      el.style.transition = "opacity 0.45s ease";
      el.style.opacity = "0";
      el.style.pointerEvents = "none";
      setTimeout(() => {
        el.classList.add("hidden");
        el.style.display = "none";
      }, 450);
    });

    if (!isSessionUnlocked()) {
      showPinLockOverlay("unlock");
    } else {
      revealMainApp();
    }
  }, 1500);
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
  // Connect your existing frosted "Lock" button in index.html to the session PIN lock
  document.querySelectorAll("header button").forEach((btn) => {
    if (btn.textContent.trim().includes("Lock")) {
      btn.removeAttribute("onclick");
      btn.onclick = window.lockMobileClinicNow;
    }
  });

  if (!isSessionUnlocked()) {
    showWelcomeSplashThenLock();
  } else {
    getSplashElements().forEach((el) => {
      el.classList.add("hidden");
      el.style.display = "none";
    });
    revealMainApp();
  }
}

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
      heading: "🔒 Mobile Clinic Locked",
      sub: "Enter 4-Digit Shop PIN to access counter & Khata"
    },
    "verify-old": {
      heading: "🔑 Verify Current PIN",
      sub: "Enter your existing 4-digit PIN first"
    },
    "set-new": {
      heading: "✨ Set New 4-Digit PIN",
      sub: "Choose a new 4-digit PIN for Mobile Clinic"
    }
  };

  const currentText = titles[mode] || titles.unlock;

  overlay.innerHTML = `
    <div class="mc-pin-card">
      <div class="mc-pin-badge">MOBILE CLINIC SECURITY</div>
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
        <button type="button" class="mc-key-btn mc-key-util" onclick="clearPinDigits()">Clear</button>
        <button type="button" class="mc-key-btn" onclick="handlePinDigit('0')">0</button>
        <button type="button" class="mc-key-btn mc-key-util" onclick="backspacePinDigit()">⌫</button>
      </div>

      <div class="mc-pin-footer-actions">
        ${
          mode === "unlock"
            ? `<button type="button" class="mc-pin-link-btn" onclick="showPinLockOverlay('verify-old')">Change 4-Digit PIN</button>`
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

function evaluateEnteredPin() {
  const savedPin = getSavedShopPin();
  const errEl = document.getElementById("mc-pin-error");
  const cardEl = document.querySelector(".mc-pin-card");

  if (pinChangeMode === "unlock") {
    if (pinEntryBuffer === savedPin) {
      sessionStorage.setItem(MC_PIN_SESSION_KEY, "true");
      const overlay = document.getElementById("mc-pin-lock-overlay");
      if (overlay) overlay.style.display = "none";
      revealMainApp();
    } else {
      triggerPinShake(errEl, cardEl, "❌ Incorrect PIN. Try again.");
    }
    return;
  }

  if (pinChangeMode === "verify-old") {
    if (pinEntryBuffer === savedPin) {
      showPinLockOverlay("set-new");
    } else {
      triggerPinShake(errEl, cardEl, "❌ Current PIN does not match.");
    }
    return;
  }

  if (pinChangeMode === "set-new") {
    localStorage.setItem(MC_PIN_STORAGE_KEY, pinEntryBuffer);
    sessionStorage.setItem(MC_PIN_SESSION_KEY, "true");
    const overlay = document.getElementById("mc-pin-lock-overlay");
    if (overlay) overlay.style.display = "none";
    revealMainApp();
    alert(`✅ New 4-Digit Shop PIN saved!`);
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
  sessionStorage.removeItem(MC_PIN_SESSION_KEY);
  showPinLockOverlay("unlock");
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