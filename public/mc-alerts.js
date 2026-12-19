// Branded Mobile Clinic Alert Popup (Replaces Ugly Browser file:// Alerts)
function showMcAlert(message, title = "Mobile Clinic", icon = "⚠️") {
  const modal = document.getElementById("mc-alert-modal");
  const titleEl = document.getElementById("mc-alert-title");
  const msgEl = document.getElementById("mc-alert-message");
  const iconEl = document.getElementById("mc-alert-icon");

  if (!modal || !msgEl) return;

  const text = String(message || "");
  const lower = text.toLowerCase();

  // Auto-pick contextual title & icon based on the message
  if (lower.includes("out of stock") || lower.includes("0 in stock") || lower.includes("cannot sell")) {
    titleEl.textContent = "Out of Stock";
    iconEl.textContent = "🚫";
  } else if (lower.includes("delhi") || lower.includes("export") || lower.includes("pdf")) {
    titleEl.textContent = "Delhi Purchase List";
    iconEl.textContent = "🛒";
  } else if (lower.includes("saved") || lower.includes("added") || lower.includes("success")) {
    titleEl.textContent = "Done";
    iconEl.textContent = "✅";
  } else {
    titleEl.textContent = title;
    iconEl.textContent = icon;
  }

  msgEl.textContent = text;
  modal.classList.remove("hidden");
}

function closeMcAlert() {
  const modal = document.getElementById("mc-alert-modal");
  if (modal) modal.classList.add("hidden");
}

// Override native browser alert() globally across all modules
window.alert = function (message) {
  showMcAlert(message);
};

// Allow closing with Enter or Escape key
document.addEventListener("keydown", (e) => {
  const modal = document.getElementById("mc-alert-modal");
  if (modal && !modal.classList.contains("hidden") && (e.key === "Escape" || e.key === "Enter")) {
    e.preventDefault();
    closeMcAlert();
  }
});