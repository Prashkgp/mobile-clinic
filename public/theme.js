// Dedicated Light/Dark Mode + Live Custom Color Wheel Module
const themeBtn = document.getElementById("theme-toggle-btn");

function loadSavedTheme() {
  const savedTheme = localStorage.getItem("shopTheme");
  if (savedTheme === "dark") {
    document.body.classList.add("dark-mode");
    if (themeBtn) themeBtn.textContent = "☀️ Light Mode";
  }

  const savedCustomHex = localStorage.getItem("shopCustomAccent");
  if (savedCustomHex) {
    applyCustomThemeColor(savedCustomHex, false);
  }
}

function toggleTheme() {
  const isDark = document.body.classList.toggle("dark-mode");
  localStorage.setItem("shopTheme", isDark ? "dark" : "light");
  if (themeBtn) {
    themeBtn.textContent = isDark ? "☀️ Light Mode" : "🌙 Dark Mode";
  }

  // Re-apply custom background tint if a custom wheel color is active
  const savedCustomHex = localStorage.getItem("shopCustomAccent");
  if (savedCustomHex) {
    applyCustomThemeColor(savedCustomHex, false);
  }
}

function toggleColorDrawer() {
  const panel = document.getElementById("color-side-panel");
  if (panel) {
    panel.classList.toggle("open");
  }
}

// Convert Hex (#RRGGBB) to RGB & shifted companion hue for rich gradients
function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const bigint = parseInt(clean, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255
  };
}

function shiftColor(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const nr = clamp(r + amount);
  const ng = clamp(g - Math.round(amount * 0.4));
  const nb = clamp(b + Math.round(amount * 0.6));
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function applyCustomThemeColor(hexColor, saveToStorage = true) {
  const root = document.documentElement;
  const { r, g, b } = hexToRgb(hexColor);
  const secondaryTone = shiftColor(hexColor, 38);
  const isDark = document.body.classList.contains("dark-mode");

  // Update primary accent & brand gradients live
  root.style.setProperty("--primary", hexColor);
  root.style.setProperty("--primary-hover", hexColor);
  root.style.setProperty(
    "--brand-gradient",
    `linear-gradient(135deg, ${hexColor} 0%, ${secondaryTone} 100%)`
  );

  // Subtle ambient background tint matching the chosen wheel color
  if (isDark) {
    root.style.setProperty(
      "--bg-mesh",
      `radial-gradient(at 15% 5%, rgba(${r}, ${g}, ${b}, 0.28) 0px, transparent 55%),
       radial-gradient(at 85% 95%, rgba(${r}, ${g}, ${b}, 0.16) 0px, transparent 55%),
       linear-gradient(180deg, #070811 0%, #0b0d19 100%)`
    );
  } else {
    root.style.setProperty(
      "--bg-mesh",
      `radial-gradient(at 10% 0%, rgba(${r}, ${g}, ${b}, 0.20) 0px, transparent 55%),
       radial-gradient(at 90% 100%, rgba(${r}, ${g}, ${b}, 0.16) 0px, transparent 55%),
       linear-gradient(160deg, #f3f4f8 0%, #eae8f2 100%)`
    );
  }

  // Sync UI controls inside the drawer
  const wheelInput = document.getElementById("custom-color-wheel");
  const hexLabel = document.getElementById("selected-hex-label");
  const ring = document.getElementById("wheel-preview-ring");

  if (wheelInput) wheelInput.value = hexColor;
  if (hexLabel) hexLabel.textContent = hexColor.toUpperCase();
  if (ring) ring.style.background = hexColor;

  if (saveToStorage) {
    localStorage.setItem("shopCustomAccent", hexColor);
  }
}

function resetCustomThemeColor() {
  localStorage.removeItem("shopCustomAccent");
  const root = document.documentElement;
  root.style.removeProperty("--primary");
  root.style.removeProperty("--primary-hover");
  root.style.removeProperty("--brand-gradient");
  root.style.removeProperty("--bg-mesh");

  const wheelInput = document.getElementById("custom-color-wheel");
  const hexLabel = document.getElementById("selected-hex-label");
  const ring = document.getElementById("wheel-preview-ring");
  if (wheelInput) wheelInput.value = "#6d28d9";
  if (hexLabel) hexLabel.textContent = "Default Luxury";
  if (ring) ring.style.background = "var(--ig-gradient)";
}

// Run immediately on page load
loadSavedTheme();