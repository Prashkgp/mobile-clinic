// =========================================================
// MOBILE CLINIC — COUNTER PRIVACY MODE & ODOMETER ROLL-UP
// =========================================================
let isPrivacyModeOn = localStorage.getItem("mc_privacy_mode") === "true";

function initFintechUtilities() {
  injectPrivacyToggleButton();
  applyPrivacyState();
  bindOdometerAnimations();
}

// 1. Inject sleek Counter Privacy Pill into the top bar / nav
function injectPrivacyToggleButton() {
  if (document.getElementById("privacy-toggle-btn")) return;

  const targetContainer =
    document.querySelector(".header-actions") ||
    document.querySelector(".top-bar") ||
    document.querySelector(".main-nav") ||
    document.querySelector("nav") ||
    document.querySelector("header");

  if (!targetContainer) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "privacy-toggle-btn";
  btn.className = "privacy-pill-btn";
  btn.title = "Hide or show rupee amounts when customers are at the counter";
  btn.onclick = toggleCounterPrivacy;
  btn.innerHTML = `
    <span id="privacy-eye-icon">👁️</span>
    <span id="privacy-eye-label">Hide ₹</span>
  `;

  targetContainer.appendChild(btn);
}

function toggleCounterPrivacy() {
  isPrivacyModeOn = !isPrivacyModeOn;
  localStorage.setItem("mc_privacy_mode", String(isPrivacyModeOn));
  applyPrivacyState();
}

function applyPrivacyState() {
  document.body.classList.toggle("mc-privacy-active", isPrivacyModeOn);

  const iconEl = document.getElementById("privacy-eye-icon");
  const labelEl = document.getElementById("privacy-eye-label");

  if (iconEl) iconEl.textContent = isPrivacyModeOn ? "🙈" : "👁️";
  if (labelEl) labelEl.textContent = isPrivacyModeOn ? "Show ₹" : "Hide ₹";
}

// 2. Smooth Odometer Number Roll-Up Utility & Auto-Observer
function animateRupeeRollup(el, targetAmount, prefix = "₹") {
  if (!el || el.dataset.animating === "true") return;
  const startAmount = parseFloat(el.dataset.lastVal || "0") || 0;
  if (Math.abs(targetAmount - startAmount) < 1) return;

  el.dataset.lastVal = String(targetAmount);
  el.dataset.animating = "true";

  const duration = 600;
  const startTime = performance.now();

  function step(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // Ease-out cubic
    const current = Math.round(startAmount + (targetAmount - startAmount) * eased);
    el.textContent = prefix + current.toLocaleString("en-IN");

    if (progress < 1) {
      requestAnimationFrame(step);
    } else {
      el.textContent = prefix + Math.round(targetAmount).toLocaleString("en-IN");
      el.dataset.animating = "false";
    }
  }

  requestAnimationFrame(step);
}

// Automatically watches summary totals (Delhi total, Khata totals, etc.) for smooth roll-ups
function bindOdometerAnimations() {
  const summarySelectors = [
    "#delhi-total-cost",
    "#delhi-order-total",
    "#total-khata-due",
    "#khata-total-pending",
    ".stat-value",
    ".total-amount"
  ];

  const targets = document.querySelectorAll(summarySelectors.join(","));
  targets.forEach((el) => {
    const observer = new MutationObserver(() => {
      if (el.dataset.animating === "true") return;
      const numeric = parseFloat((el.textContent || "").replace(/[^\d.]/g, ""));
      if (!isNaN(numeric) && numeric > 0) {
        animateRupeeRollup(el, numeric, "₹");
      }
    });
    observer.observe(el, { childList: true, characterData: true, subtree: true });
  });
}

document.addEventListener("DOMContentLoaded", initFintechUtilities);