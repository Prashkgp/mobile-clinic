// =========================================================
// MOBILE CLINIC — FINAL app-workspace.js
// 1. 4.8s Animated Rajasthani Mascot Splash Screen
//    (Exact Bandhani Doodle + Camel, Lion, Peacock & Mandala)
// 2. Dark-Mode-Safe Rajasthani Card & Page Theme + Live Pattern Picker
//    (Clean borderless surfaces — no sharp rectangular bounding boxes)
// 3. Reordered Bottom Dock & Hidden Duplicate Toggles
// 4. Add & Delete Categories & Sub-Categories (Persistent)
// 5. Optional Box Number (#) on Folders & Non-Phone Restock
// 6. Complete Price-Free Folder Finder Database (All Brands)
// 7. Top 5 Rows Limit per Table + Biometric/PIN Unlock
// 8. 2nd Hand Phones: Live Camera IMEI Scanner, Search,
//    Clickable Row Sell Modal, Profit & Official Buyer Form
// =========================================================

const MC_SECONDHAND_KEY = "mc_secondhand_phones_v1";
const MC_CUSTOM_FOLDER_CARDS_KEY = "mc_custom_folder_cards_v1";
const MC_FOLDER_BOXES_KEY = "mc_folder_box_numbers_v1";
const MC_FOLDER_OVERRIDES_KEY = "mc_folder_card_overrides_v1";
const MC_DELETED_FOLDERS_KEY = "mc_deleted_folder_cards_v1";
const MC_CUSTOM_CAT_TREE_KEY = "mc_custom_category_tree_v1";
const MC_CUSTOM_CAT_ICONS_KEY = "mc_custom_category_icons_v1";
const MC_DELETED_CATS_KEY = "mc_deleted_categories_v1";
const MC_DELETED_SUBS_KEY = "mc_deleted_subcategories_v1";
const MC_BG_PATTERN_KEY = "mc_bg_pattern_v1";
const MC_CUSTOM_SALERS_KEY = "mc_custom_salers_v1";
const MC_ITEM_SALERS_KEY = "mc_item_salers_v1";
const MC_CUSTOM_FOLDER_QUALITIES_KEY = "mc_custom_folder_qualities_v1";
const MC_DEMO_FOLDERS_SEEDED_KEY = "mc_demo_folders_seeded_v1";
const MC_DEMO_SH_SEEDED_KEY = "mc_demo_sh_seeded_v1";
let mcShFormOpen = false;
let mcShDateFilterIso = ""; // "" = All Dates, else "YYYY-MM-DD"
let mcShDateFilterMode = "all"; // "all" | "bought" | "sold"
let mcShDatePickerOpen = false;

function shLocalIsoFromDate(d) {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${yr}-${mo}-${da}`;
}
function shTodayIso() {
  return shLocalIsoFromDate(new Date());
}
function shYesterdayIso() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return shLocalIsoFromDate(d);
}
function shDateToIso(str) {
  const s = String(str || "").trim();
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}
function shIsoToDisplay(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : formatIndianDateNow();
}

const FOLDER_VARIANTS = ["GX", "OLED", "Incell", "DD", "Universal"];
const DEFAULT_FIXED_SALERS = [
  "Durgaji Ateli",
  "Puranmal & Company",
  "Kailashchand & Brothers",
  "Single Brothers",
  "Shree Vinayak Distribution",
  "Naveen Agency",
  "Mittal Mobile",
  "Laxmi Enterprises",
  "MM Electronics",
  "Deepak Soni Online"
];

function mcEsc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

window.MC_ALLOW_FALLBACK_PASSBOOK = true;

const BG_PATTERNS = {
  mandala: {
    label: "Mandala",
    svg: `<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'><g fill='none' stroke='rgba(217,119,6,0.12)' stroke-width='1.15'><circle cx='40' cy='40' r='22'/><circle cx='40' cy='40' r='10'/><path d='M40 6 L46 22 L62 18 L54 34 L70 40 L54 46 L62 62 L46 58 L40 74 L34 58 L18 62 L26 46 L10 40 L26 34 L18 18 L34 22 Z'/></g></svg>`
  },
  jaali: {
    label: "Jaali Grid",
    svg: `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'><g fill='none' stroke='rgba(217,119,6,0.13)' stroke-width='1.2'><path d='M24 0 L48 24 L24 48 L0 24 Z'/><circle cx='24' cy='24' r='6'/></g></svg>`
  },
  dots: {
    label: "Royal Dots",
    svg: `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'><circle cx='9' cy='9' r='2.3' fill='rgba(217,119,6,0.14)'/><circle cx='27' cy='27' r='2.3' fill='rgba(236,72,153,0.13)'/></svg>`
  },
  waves: {
    label: "Desert Waves",
    svg: `<svg xmlns='http://www.w3.org/2000/svg' width='80' height='40' viewBox='0 0 80 40'><path d='M0 20 Q20 4 40 20 T80 20' fill='none' stroke='rgba(217,119,6,0.14)' stroke-width='1.5'/></svg>`
  },
  none: {
    label: "Plain",
    svg: ""
  }
};

const DEFAULT_CATEGORY_SUBCATEGORIES = {
  "Mobile phones": [],
  "Folder/Display": [],
  "Body Panel": ["back panel", "chrome", "middle"],
  "spare parts": [
    "charging flex", "charging jack", "main flex", "lcd flex", "speaker",
    "mic", "ringer", "on/off flex", "fingerprint flex", "volume flex",
    "network cable", "camera glass", "front & back camera"
  ],
  "accessories": [
    "airpod", "headphones", "neckband", "cables", "power bank",
    "bluetooth speaker", "smart watch", "earphones", "chargers"
  ]
};

const DEFAULT_CATEGORY_ICONS = {
  "All": "✨",
  "Mobile phones": "📱",
  "Folder/Display": "🖥️",
  "Body Panel": "🛡️",
  "spare parts": "🔧",
  "accessories": "🎧"
};

// Complete Folder Finder Database (NO prices attached — Mobile Clinic custom pricing)
const FULL_FOLDER_DATABASE = [
  { id: "sam_i_1", brand: "Samsung", type: "INCELL", title: "M30 / M30s / M21 / M31", exactModels: ["Samsung M30", "M30s", "M21", "M31"] },
  { id: "sam_i_2", brand: "Samsung", type: "INCELL", title: "M54 / F54 / M52 / M53", exactModels: ["M54", "F54", "M52", "M53"] },
  { id: "sam_i_3", brand: "Samsung", type: "INCELL", title: "M55 / F55 / C55", exactModels: ["M55", "F55", "C55"] },
  { id: "sam_i_4", brand: "Samsung", type: "INCELL", title: "M56 / F56", exactModels: ["M56", "F56"] },
  { id: "sam_i_5", brand: "Samsung", type: "INCELL", title: "M40 / A60", exactModels: ["M40", "A60"] },
  { id: "sam_i_6", brand: "Samsung", type: "INCELL", title: "A50 / A30 / A50s", exactModels: ["A50", "A30", "A50s"] },
  { id: "sam_i_7", brand: "Samsung", type: "INCELL", title: "A71 / M51 / F62 / M62", exactModels: ["A71", "M51", "F62", "M62"] },
  { id: "sam_i_8", brand: "Samsung", type: "INCELL", title: "A25 / A24 / M34 / F34", exactModels: ["A25", "A24", "M34", "F34"] },
  { id: "sam_i_9", brand: "Samsung", type: "INCELL", title: "A42 / M42 (4G / 5G)", exactModels: ["A42", "M42 4G", "M42 5G"] },
  { id: "sam_i_10", brand: "Samsung", type: "INCELL", title: "A27 / M47", exactModels: ["A27", "M47"] },
  { id: "sam_i_11", brand: "Samsung", type: "INCELL", title: "A52 4G / 5G / A52s", exactModels: ["A52 4G", "A52 5G", "A52s"] },
  { id: "sam_i_12", brand: "Samsung", type: "INCELL", title: "A22 4G / F22 / M22", exactModels: ["A22 4G", "F22", "M22"] },
  { id: "sam_i_13", brand: "Samsung", type: "INCELL", title: "A35 / A55 / M35", exactModels: ["A35", "A55", "M35"] },
  { id: "sam_i_14", brand: "Samsung", type: "INCELL", title: "A32-4G / M32-4G", exactModels: ["A32 4G", "M32 4G"] },
  { id: "sam_i_15", brand: "Samsung", type: "INCELL", title: "A15 / F15 / M15", exactModels: ["A15", "F15", "M15"] },
  { id: "sam_i_16", brand: "Samsung", type: "INCELL", title: "A70 / A70s", exactModels: ["A70", "A70s"] },
  { id: "sam_i_17", brand: "Samsung", type: "INCELL", title: "A750 / A7-18", exactModels: ["A750", "A7 2018"] },
  { id: "sam_i_18", brand: "Samsung", type: "INCELL", title: "A20 / M10s", exactModels: ["A20", "M10s"] },
  { id: "sam_i_19", brand: "Samsung", type: "INCELL", title: "A73 / A73-5G", exactModels: ["A73", "A73 5G"] },
  { id: "sam_i_20", brand: "Samsung", type: "INCELL", title: "A51 / M31s", exactModels: ["A51", "M31s"] },
  { id: "sam_i_21", brand: "Samsung", type: "INCELL", title: "A33 / A33-5G", exactModels: ["A33", "A33 5G"] },
  { id: "sam_i_22", brand: "Samsung", type: "INCELL", title: "A8+ / A730", exactModels: ["A8+", "A730"] },
  { id: "sam_i_23", brand: "Samsung", type: "INCELL", title: "A53 / A53-5G", exactModels: ["A53", "A53 5G"] },
  { id: "sam_i_24", brand: "Samsung", type: "INCELL", title: "A34 / A34-5G", exactModels: ["A34", "A34 5G"] },
  { id: "sam_i_25", brand: "Samsung", type: "INCELL", title: "A54 / S23FE", exactModels: ["A54", "S23 FE"] },
  { id: "sam_i_26", brand: "Samsung", type: "INCELL", title: "A36 / A56 / A37", exactModels: ["A36", "A56", "A37"] },
  { id: "sam_i_27", brand: "Samsung", type: "INCELL", title: "A57 / S25FE", exactModels: ["A57", "S25 FE"] },
  { id: "sam_i_28", brand: "Samsung", type: "INCELL", title: "A16 / A26 / A17", exactModels: ["A16", "A26", "A17"] },
  { id: "sam_i_29", brand: "Samsung", type: "INCELL", title: "A72 / A72-5G", exactModels: ["A72", "A72 5G"] },
  { id: "sam_i_30", brand: "Samsung", type: "INCELL", title: "A12 / A13-5G / A04s", exactModels: ["A12", "A13 5G", "A04s"] },
  { id: "sam_i_31", brand: "Samsung", type: "INCELL", title: "A23 / M33 / A13 / M13", exactModels: ["A23", "M33", "A13", "M13"] },
  { id: "sam_i_32", brand: "Samsung", type: "INCELL", title: "A14-5G / M14 / F14", exactModels: ["A14 5G", "M14", "F14"] },
  { id: "sam_i_33", brand: "Samsung", type: "INCELL", title: "A03 / A03s / M02s / A02s", exactModels: ["A03", "A03s", "M02s", "A02s"] },
  { id: "sam_i_34", brand: "Samsung", type: "INCELL", title: "A06 5G / M06 / F06", exactModels: ["A06 5G", "M06", "F06"] },
  { id: "sam_i_35", brand: "Samsung", type: "INCELL", title: "M01 / A01", exactModels: ["M01", "A01"] },
  { id: "sam_i_36", brand: "Samsung", type: "INCELL", title: "M11 / A11", exactModels: ["M11", "A11"] },
  { id: "sam_i_37", brand: "Samsung", type: "INCELL", title: "M01-Core / A01-Core", exactModels: ["M01 Core", "A01 Core"] },
  { id: "sam_i_38", brand: "Samsung", type: "INCELL", title: "J4+ / J6+", exactModels: ["J4+", "J6+"] },
  { id: "sam_i_39", brand: "Samsung", type: "INCELL", title: "J6 / A6", exactModels: ["J6", "A6"] },
  { id: "sam_i_40", brand: "Samsung", type: "INCELL", title: "A10 / M10", exactModels: ["A10", "M10"] },
  { id: "sam_o_1", brand: "Samsung", type: "OLED/OG", title: "M30 / M30s / M21 (OG)", exactModels: ["M30", "M30s", "M21"] },
  { id: "sam_o_2", brand: "Samsung", type: "OLED/OG", title: "M52 / M53 / M54 / F54", exactModels: ["M52", "M53", "M54", "F54"] },
  { id: "sam_o_3", brand: "Samsung", type: "OLED/OG", title: "A71 / M51 / F62 / M62", exactModels: ["A71", "M51", "F62", "M62"] },
  { id: "sam_o_4", brand: "Samsung", type: "OLED/OG", title: "M35 / A35 / A55 (FULL)", exactModels: ["M35", "A35", "A55"] },
  { id: "sam_o_5", brand: "Samsung", type: "OLED/OG", title: "M34 / F34 / A24 / A25", exactModels: ["M34", "F34", "A24", "A25"] },
  { id: "sam_o_6", brand: "Samsung", type: "OLED/OG", title: "M55 / F55 / C55 (FULL)", exactModels: ["M55", "F55", "C55"] },
  { id: "sam_o_7", brand: "Samsung", type: "OLED/OG", title: "A51 / M31s (FULL)", exactModels: ["A51", "M31s"] },
  { id: "sam_o_8", brand: "Samsung", type: "OLED/OG", title: "A15 / F15 / M15 (FULL)", exactModels: ["A15", "F15", "M15"] },
  { id: "sam_o_9", brand: "Samsung", type: "OLED/OG", title: "A16 / A26 / A17 (FULL)", exactModels: ["A16", "A26", "A17"] },
  { id: "mi_1", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-8 / MI-8A / 8 Dual", exactModels: ["Redmi 8", "Redmi 8A", "8A Dual"] },
  { id: "mi_2", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-9A / 9C / 9i", exactModels: ["Redmi 9A", "Redmi 9C", "Redmi 9i", "Poco C3"] },
  { id: "mi_3", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-9 / 9 Prime / Poco M2", exactModels: ["Redmi 9", "9 Prime", "Poco M2"] },
  { id: "mi_4", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-9 Power / Poco M3", exactModels: ["Redmi 9 Power", "Poco M3"] },
  { id: "mi_5", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-Note 7 / Note 7s", exactModels: ["Note 7", "Note 7s", "Note 7 Pro"] },
  { id: "mi_6", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-12C / 10C / Poco C55", exactModels: ["Redmi 12C", "Redmi 10C", "Poco C55"] },
  { id: "mi_7", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-14C / Poco C75", exactModels: ["Redmi 14C", "Poco C75"] },
  { id: "mi_8", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-13C / Poco C65", exactModels: ["Redmi 13C", "Poco C65"] },
  { id: "mi_9", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-11 Prime / Poco M4 / M5", exactModels: ["Redmi 11 Prime", "Poco M4", "Poco M5"] },
  { id: "mi_10", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-10i / Poco X3", exactModels: ["Mi 10i", "Poco X3"] },
  { id: "mi_11", brand: "Mi/Redmi", type: "UNIVERSAL", title: "MI-12 5G / M6 Pro 5G", exactModels: ["Redmi 12 5G", "Poco M6 Pro 5G"] },
  { id: "mi_12", brand: "Mi/Redmi", type: "INCELL", title: "Note 10 / 10s", exactModels: ["Redmi Note 10", "Note 10s"] },
  { id: "mi_13", brand: "Mi/Redmi", type: "INCELL", title: "Note 11 / 11s", exactModels: ["Redmi Note 11", "Note 11s"] },
  { id: "mi_14", brand: "Mi/Redmi", type: "INCELL", title: "Note 13 / 14 / 10 Pro", exactModels: ["Note 13", "Note 14", "Note 10 Pro"] },
  { id: "or_1", brand: "Oppo/Realme", type: "UNIVERSAL", title: "A3s / A5 / RM-2 / C1", exactModels: ["Oppo A3s", "A5", "Realme 2", "Realme C1"] },
  { id: "or_2", brand: "Oppo/Realme", type: "UNIVERSAL", title: "A5s / A12 / A7 / A7N", exactModels: ["Oppo A5s", "A12", "A7", "A7N"] },
  { id: "or_3", brand: "Oppo/Realme", type: "UNIVERSAL", title: "C11 / A57 / C35 / A53s / A16", exactModels: ["Realme C11", "Oppo A57", "C35", "A53s", "A16"] },
  { id: "or_4", brand: "Oppo/Realme", type: "UNIVERSAL", title: "C55 / A3X / C65 / CE3 Lite", exactModels: ["Realme C55", "A3X", "C65", "CE3 Lite"] },
  { id: "or_5", brand: "Oppo/Realme", type: "UNIVERSAL", title: "RM-C20 / C21 / C11-21", exactModels: ["Realme C20", "C21", "C11 2021"] },
  { id: "or_6", brand: "Oppo/Realme", type: "UNIVERSAL", title: "RM-C30 / C33 / C30s", exactModels: ["Realme C30", "C33", "C30s"] },
  { id: "or_7", brand: "Oppo/Realme", type: "UNIVERSAL", title: "RM-C53 / C51 / N53", exactModels: ["Realme C53", "C51", "Narzo N53"] },
  { id: "or_8", brand: "Oppo/Realme", type: "UNIVERSAL", title: "RM-C61 / C63 / N63", exactModels: ["Realme C61", "C63", "Narzo N63"] },
  { id: "or_9", brand: "Oppo/Realme", type: "UNIVERSAL", title: "8i / 9 Pro / CE2 Lite / A53", exactModels: ["Realme 8i", "9 Pro", "1+ CE2 Lite", "Oppo A53"] },
  { id: "or_10", brand: "Oppo/Realme", type: "INCELL", title: "F27 / P1 / CE4 Lite / 12+", exactModels: ["Oppo F27", "Realme P1", "CE4 Lite", "12+"] },
  { id: "or_11", brand: "Oppo/Realme", type: "INCELL", title: "F25 Pro / CE3 / 4 / 1+ 10R", exactModels: ["Oppo F25 Pro", "1+ CE3", "1+ CE4", "1+ 10R"] },
  { id: "vv_1", brand: "Vivo", type: "UNIVERSAL", title: "Y91 / Y93 / Y95", exactModels: ["Vivo Y91", "Y93", "Y95"] },
  { id: "vv_2", brand: "Vivo", type: "UNIVERSAL", title: "Y20 / Y22 / Y33s / Y52s", exactModels: ["Vivo Y20", "Y22", "Y33s", "Y52s"] },
  { id: "vv_3", brand: "Vivo", type: "UNIVERSAL", title: "Y12 / Y15 / Y17", exactModels: ["Vivo Y12", "Y15", "Y17"] },
  { id: "vv_4", brand: "Vivo", type: "UNIVERSAL", title: "Y03 / Y18 / Y28s", exactModels: ["Vivo Y03", "Y18", "Y28s"] },
  { id: "vv_5", brand: "Vivo", type: "UNIVERSAL", title: "T3X / Y39 / Y38 / Y29", exactModels: ["Vivo T3X", "Y39", "Y38", "Y29"] },
  { id: "vv_6", brand: "Vivo", type: "UNIVERSAL", title: "Y36 / Y27 / Y27s", exactModels: ["Vivo Y36", "Y27", "Y27s"] },
  { id: "vv_7", brand: "Vivo", type: "UNIVERSAL", title: "Y02 / Y02T / Y02A", exactModels: ["Vivo Y02", "Y02T", "Y02A"] },
  { id: "vv_8", brand: "Vivo", type: "INCELL", title: "V20 / Y73 / V23E / V21E", exactModels: ["V20", "Y73", "V23E", "V21E"] },
  { id: "vv_9", brand: "Vivo", type: "INCELL", title: "V21 / V25 / T2 Pro", exactModels: ["V21", "V25", "T2 Pro"] },
  { id: "vv_10", brand: "Vivo", type: "INCELL", title: "V27 / V29E / V27 Pro", exactModels: ["V27", "V29E", "V27 Pro"] },
  { id: "vv_11", brand: "Vivo", type: "INCELL", title: "V30 / V40", exactModels: ["V30", "V40"] },
  { id: "vv_12", brand: "Vivo", type: "INCELL", title: "V50 / V50E / T4R", exactModels: ["V50", "V50E", "T4R"] },
  { id: "op_1", brand: "OnePlus", type: "INCELL", title: "1+6T / 1+7 / XT / K1", exactModels: ["1+6T", "1+7", "Realme XT", "Oppo K1"] },
  { id: "op_2", brand: "OnePlus", type: "INCELL", title: "1+8T / 1+9R / X7 Pro", exactModels: ["1+8T", "1+9R", "Realme X7 Pro"] },
  { id: "op_3", brand: "OnePlus", type: "INCELL", title: "1+ Nord 3 / Nord 4", exactModels: ["Nord 3", "Nord 4"] },
  { id: "op_4", brand: "OnePlus", type: "INCELL", title: "1+ Nord 2 / Reno 5", exactModels: ["Nord 2", "Reno 5"] },
  { id: "op_5", brand: "OnePlus", type: "INCELL", title: "1+ CE2 / F21 Pro 4G", exactModels: ["1+ CE2", "Oppo F21 Pro 4G"] },
  { id: "op_6", brand: "OnePlus", type: "INCELL", title: "1+ 11R / Reno 10 Pro+", exactModels: ["1+ 11R", "Reno 10 Pro+"] },
  { id: "ip_1", brand: "iPhone", type: "GX/DD/INCELL", title: "iPhone X / XS / XS Max", exactModels: ["iPhone X", "XS", "XS Max"] },
  { id: "ip_2", brand: "iPhone", type: "GX/DD/INCELL", title: "iPhone XR / 11", exactModels: ["iPhone XR", "iPhone 11"] },
  { id: "ip_3", brand: "iPhone", type: "GX/DD/INCELL", title: "iPhone 12 / 12 Pro", exactModels: ["iPhone 12", "12 Pro"] },
  { id: "ip_4", brand: "iPhone", type: "GX/DD/INCELL", title: "iPhone 13 / 13 Pro / Max", exactModels: ["iPhone 13", "13 Pro", "13 Pro Max"] },
  { id: "ip_5", brand: "iPhone", type: "GX/DD/INCELL", title: "iPhone 14 / 14+ / 14 Pro / Max", exactModels: ["iPhone 14", "14+", "14 Pro", "14 Pro Max"] },
  { id: "ip_6", brand: "iPhone", type: "GX/DD/INCELL", title: "iPhone 15 / 15+ / 15 Pro / Max", exactModels: ["iPhone 15", "15+", "15 Pro", "15 Pro Max"] },
  { id: "ip_7", brand: "iPhone", type: "GX/DD/INCELL", title: "iPhone 16 / 16+ / 16 Pro / Max", exactModels: ["iPhone 16", "16+", "16 Pro", "16 Pro Max"] },
  { id: "ip_8", brand: "iPhone", type: "GX/DD/INCELL", title: "iPhone 17 / 17 Pro / Max", exactModels: ["iPhone 17", "17 Pro", "17 Pro Max"] },
  { id: "mt_1", brand: "Motorola", type: "UNIVERSAL", title: "G10 / G20 / G30 / G10 Power", exactModels: ["Moto G10", "G20", "G30", "G10 Power"] },
  { id: "mt_2", brand: "Motorola", type: "UNIVERSAL", title: "G22 / E32 / E32s / E22s", exactModels: ["G22", "E32", "E32s", "E22s"] },
  { id: "mt_3", brand: "Motorola", type: "UNIVERSAL", title: "G34 / G45 / G13 / G23", exactModels: ["G34", "G45", "G13", "G23"] },
  { id: "mt_4", brand: "Motorola", type: "UNIVERSAL", title: "G14 / G32 / G54 / G64", exactModels: ["G14", "G32", "G54", "G64"] },
  { id: "mt_5", brand: "Motorola", type: "UNIVERSAL", title: "G24 / G04 / G04s / E14", exactModels: ["G24", "G04", "G04s", "E14"] },
  { id: "mt_6", brand: "Motorola", type: "INCELL/OLED", title: "G31 / G41 / G71", exactModels: ["G31", "G41", "G71"] },
  { id: "mt_7", brand: "Motorola", type: "INCELL/OLED", title: "G52 / G82 / G72 / G71s", exactModels: ["G52", "G82", "G72", "G71s"] },
  { id: "mt_8", brand: "Motorola", type: "INCELL/OLED", title: "G85 / Edge 50 Fusion", exactModels: ["G85", "Edge 50 Fusion"] },
  { id: "nk_1", brand: "Nokia", type: "UNIVERSAL", title: "Nokia C10 / C20 / C21", exactModels: ["Nokia C10", "C20", "C21"] },
  { id: "nk_2", brand: "Nokia", type: "UNIVERSAL", title: "Nokia G10 / G20", exactModels: ["Nokia G10", "G20"] },
  { id: "nk_3", brand: "Nokia", type: "UNIVERSAL", title: "Nokia G11 / G21", exactModels: ["Nokia G11", "G21"] },
  { id: "inf_1", brand: "Infinix/Tecno", type: "UNIVERSAL", title: "X6515 / BF7 / BF6 / A60", exactModels: ["Infinix X6515", "BF7", "BF6", "A60"] },
  { id: "inf_2", brand: "Infinix/Tecno", type: "UNIVERSAL", title: "X6525 / BG7 / Smart 8", exactModels: ["X6525", "BG7", "Smart 8"] },
  { id: "inf_3", brand: "Infinix/Tecno", type: "UNIVERSAL", title: "X650 / Hot 8 / KC2 / KC8", exactModels: ["X650", "Hot 8", "KC2", "KC8"] },
  { id: "nt_1", brand: "Nothing", type: "INCELL/OLED", title: "Nothing CMF1 / 1 / 2 / 2A / 3A", exactModels: ["CMF Phone 1", "Nothing 1", "Nothing 2", "2A", "3A"] },
  { id: "lv_1", brand: "Lava/Benco", type: "UNIVERSAL", title: "Z2 / Z3 / Yuva Pro / IN1B", exactModels: ["Lava Z2", "Z3", "Yuva Pro", "IN1B"] },
  { id: "gn_1", brand: "Gionee/Micromax", type: "UNIVERSAL", title: "Max / F10 / F11 / A7 / BEU", exactModels: ["Gionee Max", "F10", "F11", "A7"] },
  { id: "mm_1", brand: "Gionee/Micromax", type: "UNIVERSAL", title: "IN2B / IN2C / Z18", exactModels: ["Micromax IN2B", "IN2C", "Z18"] },
  { id: "as_1", brand: "Asus/Lenovo", type: "UNIVERSAL", title: "ROG-5 / ROG-6 / ROG-7 (OG)", exactModels: ["ROG 5", "ROG 6", "ROG 7"] },
  { id: "ln_1", brand: "Asus/Lenovo", type: "UNIVERSAL", title: "K10 Note / Z6 Lite", exactModels: ["Lenovo K10 Note", "Z6 Lite"] },
  { id: "cp_1", brand: "Other Brands", type: "UNIVERSAL", title: "Coolpad Cool-3 / Cool-3+", exactModels: ["Cool 3", "Cool 3+"] },
  { id: "lt_1", brand: "Other Brands", type: "UNIVERSAL", title: "LeTV-1s / X507 / X509", exactModels: ["LeTV 1s", "X507", "X509"] },
  { id: "zt_1", brand: "Other Brands", type: "UNIVERSAL", title: "ZTE A51 / A51 Lite / A52 / A54", exactModels: ["ZTE A51", "A51 Lite", "A52", "A54"] }
];

function formatIndianDateNow() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

function getFolderBoxes() {
  try { return JSON.parse(localStorage.getItem(MC_FOLDER_BOXES_KEY) || "{}"); } catch (e) { return {}; }
}

window.mcSetFolderBox = function (folderId, currentTitle) {
  const boxes = getFolderBoxes();
  const val = prompt(`Enter Box Number for "${currentTitle}" (leave blank to clear):`, boxes[folderId] || "");
  if (val === null) return;
  if (val.trim()) boxes[folderId] = val.trim();
  else delete boxes[folderId];
  localStorage.setItem(MC_FOLDER_BOXES_KEY, JSON.stringify(boxes));
  mcPushShopListMap("folder_boxes", boxes);
  renderFolderFinderWorkspace();
};

function mcPushShopListMap(listKey, mapVal) {
  if (window.mcFirebase && typeof window.mcFirebase.saveShopList === "function" && window.mcFirebase.getState?.()?.user) {
    void window.mcFirebase.saveShopList(listKey, { mapData: mapVal && typeof mapVal === "object" ? mapVal : {} });
  }
}

function mcPushShopListArr(listKey, arrVal) {
  if (window.mcFirebase && typeof window.mcFirebase.saveShopList === "function" && window.mcFirebase.getState?.()?.user) {
    void window.mcFirebase.saveShopList(listKey, { listData: Array.isArray(arrVal) ? arrVal : [] });
  }
}

function getCategoryIcons() {
  try {
    const saved = JSON.parse(localStorage.getItem(MC_CUSTOM_CAT_ICONS_KEY) || "{}");
    return { ...DEFAULT_CATEGORY_ICONS, ...saved };
  } catch (e) { return { ...DEFAULT_CATEGORY_ICONS }; }
}

function getCategoryTree() {
  try {
    const saved = JSON.parse(localStorage.getItem(MC_CUSTOM_CAT_TREE_KEY) || "{}");
    const delCats = new Set(JSON.parse(localStorage.getItem(MC_DELETED_CATS_KEY) || "[]"));
    const delSubs = JSON.parse(localStorage.getItem(MC_DELETED_SUBS_KEY) || "{}");

    const merged = {};
    const allCats = new Set([...Object.keys(DEFAULT_CATEGORY_SUBCATEGORIES), ...Object.keys(saved)]);
    for (const cat of allCats) {
      if (delCats.has(cat)) continue;
      if (String(cat).trim().toLowerCase() === "other") continue;
      const blocked = new Set(delSubs[cat] || []);
      const combined = Array.from(new Set([...(DEFAULT_CATEGORY_SUBCATEGORIES[cat] || []), ...(saved[cat] || [])]));
      merged[cat] = combined.filter((s) => !blocked.has(s));
    }
    return merged;
  } catch (e) {
    return { ...DEFAULT_CATEGORY_SUBCATEGORIES };
  }
}

function addSubcategoryToTree(cat, sub) {
  const saved = JSON.parse(localStorage.getItem(MC_CUSTOM_CAT_TREE_KEY) || "{}");
  saved[cat] = Array.from(new Set([...(saved[cat] || []), sub]));
  localStorage.setItem(MC_CUSTOM_CAT_TREE_KEY, JSON.stringify(saved));

  const delSubs = JSON.parse(localStorage.getItem(MC_DELETED_SUBS_KEY) || "{}");
  if (Array.isArray(delSubs[cat])) {
    delSubs[cat] = delSubs[cat].filter((s) => s !== sub);
    localStorage.setItem(MC_DELETED_SUBS_KEY, JSON.stringify(delSubs));
  }
}

function addNewTopCategory(name, icon = "📦") {
  const clean = name.trim();
  if (!clean) return;
  const savedTree = JSON.parse(localStorage.getItem(MC_CUSTOM_CAT_TREE_KEY) || "{}");
  if (!savedTree[clean]) savedTree[clean] = [];
  localStorage.setItem(MC_CUSTOM_CAT_TREE_KEY, JSON.stringify(savedTree));

  const delCats = new Set(JSON.parse(localStorage.getItem(MC_DELETED_CATS_KEY) || "[]"));
  if (delCats.has(clean)) {
    delCats.delete(clean);
    localStorage.setItem(MC_DELETED_CATS_KEY, JSON.stringify(Array.from(delCats)));
  }

  const savedIcons = JSON.parse(localStorage.getItem(MC_CUSTOM_CAT_ICONS_KEY) || "{}");
  savedIcons[clean] = icon.trim() || "📦";
  localStorage.setItem(MC_CUSTOM_CAT_ICONS_KEY, JSON.stringify(savedIcons));
}

function deleteTopCategory(cat) {
  const delCats = new Set(JSON.parse(localStorage.getItem(MC_DELETED_CATS_KEY) || "[]"));
  delCats.add(cat);
  localStorage.setItem(MC_DELETED_CATS_KEY, JSON.stringify(Array.from(delCats)));

  const savedTree = JSON.parse(localStorage.getItem(MC_CUSTOM_CAT_TREE_KEY) || "{}");
  if (savedTree[cat]) {
    delete savedTree[cat];
    localStorage.setItem(MC_CUSTOM_CAT_TREE_KEY, JSON.stringify(savedTree));
  }
}

function deleteSubcategoryFromTree(cat, sub) {
  const delSubs = JSON.parse(localStorage.getItem(MC_DELETED_SUBS_KEY) || "{}");
  delSubs[cat] = Array.from(new Set([...(delSubs[cat] || []), sub]));
  localStorage.setItem(MC_DELETED_SUBS_KEY, JSON.stringify(delSubs));

  const savedTree = JSON.parse(localStorage.getItem(MC_CUSTOM_CAT_TREE_KEY) || "{}");
  if (Array.isArray(savedTree[cat])) {
    savedTree[cat] = savedTree[cat].filter((s) => s !== sub);
    localStorage.setItem(MC_CUSTOM_CAT_TREE_KEY, JSON.stringify(savedTree));
  }
}

// =========================================================
// 1. 4.8s ANIMATED RAJASTHANI MASCOT SPLASH SCREEN
// =========================================================
function showMascotSplashScreen() {
  try {
    if (localStorage.getItem("mc_mascot_splash_seen_v2") === "1") return;
    localStorage.setItem("mc_mascot_splash_seen_v2", "1");
  } catch {
    return;
  }

  const splash = document.createElement("div");
  splash.id = "mc-cool-splash";
  splash.style.cssText = `
    position:fixed; inset:0; z-index:99999; display:flex; flex-direction:column; align-items:center; justify-content:center;
    background:
      radial-gradient(circle at 20% 20%, rgba(254,240,138,0.25), transparent 45%),
      radial-gradient(circle at 80% 80%, rgba(236,72,153,0.25), transparent 45%),
      linear-gradient(145deg,#fb923c,#f97316,#c2410c);
    color:#fff; transition:opacity 0.65s ease; overflow:hidden;
  `;

  const motionDoodleTile = `data:image/svg+xml,${encodeURIComponent(`
    <svg xmlns='http://www.w3.org/2000/svg' width='260' height='260' viewBox='0 0 260 260'>
      <g fill='none' stroke='rgba(254,240,138,0.42)' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>
        <circle cx='130' cy='130' r='28'/>
        <circle cx='130' cy='130' r='12'/>
        <path d='M130 92 L138 112 L158 104 L148 124 L168 130 L148 136 L158 156 L138 148 L130 168 L122 148 L102 156 L112 136 L92 130 L112 124 L102 104 L122 112 Z'/>
      </g>
      <text x='22' y='64' font-size='44' opacity='0.72'>🐪</text>
      <text x='186' y='68' font-size='42' opacity='0.72'>🦁</text>
      <text x='28' y='224' font-size='40' opacity='0.72'>🦚</text>
      <text x='184' y='222' font-size='40' opacity='0.72'>🐪</text>
    </svg>
  `)}`;

  const exactDoodleSvg = `
    <svg viewBox="0 0 220 220" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <rect width="220" height="220" fill="#fba45c"/>
      <path d="M52 200 C56 158, 164 158, 168 200 Z" fill="#e5e7eb" stroke="#1f2937" stroke-width="2.5"/>
      <path d="M72 178 C78 174, 88 174, 92 178" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
      <path d="M128 178 C132 174, 142 174, 148 178" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="70" cy="128" rx="11" ry="8" fill="#d99a6c" stroke="#1f2937" stroke-width="2"/>
      <ellipse cx="150" cy="128" rx="11" ry="8" fill="#d99a6c" stroke="#1f2937" stroke-width="2"/>
      <circle cx="67" cy="134" r="3.5" fill="#facc15" stroke="#1f2937" stroke-width="1.2"/>
      <circle cx="153" cy="134" r="3.5" fill="#facc15" stroke="#1f2937" stroke-width="1.2"/>
      <rect x="78" y="96" width="64" height="62" rx="6" fill="#d99a6c" stroke="#1f2937" stroke-width="2"/>
      <path d="M84 114 Q94 109 102 114" stroke="#111827" stroke-width="4.5" stroke-linecap="round" fill="none"/>
      <path d="M118 114 Q126 109 136 114" stroke="#111827" stroke-width="4.5" stroke-linecap="round" fill="none"/>
      <path d="M89 124 Q94 118 99 124" stroke="#111827" stroke-width="2.5" stroke-linecap="round" fill="none"/>
      <path d="M121 124 Q126 118 131 124" stroke="#111827" stroke-width="2.5" stroke-linecap="round" fill="none"/>
      <path d="M108 124 Q105 135 102 138 M112 124 Q115 135 118 138" stroke="#1f2937" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      <path d="M104 152 Q110 157 116 152" fill="#fff" stroke="#1f2937" stroke-width="1.5"/>
      <path d="M110 140 C98 132, 76 152, 58 140 C50 135, 50 146, 58 153 C72 165, 96 160, 110 149 C124 160, 148 165, 162 153 C170 146, 170 135, 162 140 C144 152, 122 132, 110 140 Z" fill="#111827"/>
      <path d="M109 154 C103 156, 94 172, 95 190 C96 196, 108 196, 109 190 Z" fill="#d99a6c" stroke="#1f2937" stroke-width="1.8"/>
      <path d="M111 154 C117 156, 126 172, 125 190 C124 196, 112 196, 111 190 Z" fill="#d99a6c" stroke="#1f2937" stroke-width="1.8"/>
      <path d="M40 94 C26 68, 56 46, 76 46 C86 18, 138 14, 156 44 C182 46, 198 68, 186 96 C172 118, 148 112, 140 100 L80 100 C72 114, 52 116, 40 94 Z" fill="#ef4444" stroke="#1f2937" stroke-width="2.2"/>
      <path d="M114 20 L132 21 L126 58 L112 58 Z" fill="#15803d"/>
      <path d="M52 72 L70 72 L66 106 L52 100 Z" fill="#15803d"/>
      <path d="M42 74 Q110 40 182 64" stroke="#f97316" stroke-width="11" fill="none"/>
      <path d="M48 92 Q110 62 178 82" stroke="#f97316" stroke-width="9" fill="none"/>
      <path d="M138 56 Q168 62 184 94" stroke="#1d4ed8" stroke-width="9" fill="none"/>
      <g fill="#fff">
        <circle cx="72" cy="52" r="2.2"/><circle cx="88" cy="46" r="2.2"/><circle cx="104" cy="44" r="2.2"/>
        <circle cx="122" cy="36" r="2.2"/><circle cx="138" cy="46" r="2.2"/><circle cx="156" cy="52" r="2.2"/>
        <circle cx="62" cy="68" r="2.2"/><circle cx="94" cy="62" r="2.2"/><circle cx="128" cy="56" r="2.2"/>
        <circle cx="152" cy="68" r="2.2"/><circle cx="168" cy="78" r="2.2"/><circle cx="76" cy="84" r="2.2"/>
        <circle cx="108" cy="74" r="2.2"/><circle cx="140" cy="76" r="2.2"/><circle cx="60" cy="88" r="2.2"/>
      </g>
    </svg>
  `;

  splash.innerHTML = `
    <style>
      @keyframes mcPop { 0% { transform: scale(0.72); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
      @keyframes mcFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
      @keyframes mcDrift { 0% { background-position: 0 0; } 100% { background-position: 260px 260px; } }
      @keyframes mcSpinSlow { 0% { transform: translate(-50%, -50%) rotate(0deg); } 100% { transform: translate(-50%, -50%) rotate(360deg); } }
    </style>
    <div style="position:absolute; inset:0; background-image:url("${motionDoodleTile}"); background-repeat:repeat; animation:mcDrift 14s linear infinite; pointer-events:none;"></div>
    <div style="position:absolute; top:50%; left:50%; width:420px; height:420px; border-radius:50%; border:2px dashed rgba(254,240,138,0.45); animation:mcSpinSlow 20s linear infinite; pointer-events:none;"></div>
    <div id="mc-splash-frame" style="position:relative; width:190px; height:190px; border-radius:36px; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.34), 0 0 0 6px rgba(254,240,138,0.48); border:4px solid #fff; animation:mcPop 0.6s ease forwards, mcFloat 2.4s ease-in-out infinite; background:#fba45c;">
      <img id="mc-splash-img" src="./splash.png" alt="Mobile Clinic" style="width:100%; height:100%; object-fit:cover; display:block;" />
    </div>
    <h1 style="position:relative; margin:20px 0 4px; font-size:32px; font-weight:900; letter-spacing:0.6px; text-shadow:0 4px 14px rgba(0,0,0,0.28);">Khamma Ghani 🙏</h1>
    <p style="position:relative; margin:0; font-size:15.5px; font-weight:800; color:#fef08a; letter-spacing:0.5px;">✨ Welcome to Mobile Clinic ✨</p>
  `;
  document.body.appendChild(splash);

  const img = document.getElementById("mc-splash-img");
  img.onerror = () => {
    const frame = document.getElementById("mc-splash-frame");
    if (frame) frame.innerHTML = exactDoodleSvg;
  };

  setTimeout(() => {
    splash.style.opacity = "0";
    setTimeout(() => splash.remove(), 450);
  }, 1100);
}

// =========================================================
// 2. DARK-MODE-SAFE RAJASTHANI CARD & PAGE THEME (NO BOXES)
// =========================================================
function isDarkModeActive() {
  const root = document.documentElement;
  const body = document.body;
  if (
    root.classList.contains("dark") ||
    root.dataset.theme === "dark" ||
    body.classList.contains("dark") ||
    body.classList.contains("dark-mode") ||
    body.dataset.theme === "dark"
  ) {
    return true;
  }

  const modeBtn = Array.from(document.querySelectorAll("button")).find((b) =>
    /\b(light mode|dark mode)\b/i.test(b.textContent || "")
  );
  if (modeBtn && /light mode/i.test(modeBtn.textContent || "")) {
    return true;
  }

  return false;
}

function injectRajasthaniCardTheme() {
  const key = localStorage.getItem(MC_BG_PATTERN_KEY) || "none";
  const pat = BG_PATTERNS[key] || BG_PATTERNS.none;
  const dark = isDarkModeActive();

  const strokeColor = dark ? "rgba(148,163,184,0.12)" : "rgba(15,23,42,0.06)";
  const dotColor1 = dark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.07)";
  const dotColor2 = dark ? "rgba(20,184,166,0.12)" : "rgba(15,118,110,0.07)";

  const themedSvg = pat.svg
    ? pat.svg
        .replace(/rgba\(217,119,6,0\.1[234]\)/g, strokeColor)
        .replace(/rgba\(217,119,6,0\.14\)/g, dotColor1)
        .replace(/rgba\(236,72,153,0\.13\)/g, dotColor2)
    : "";

  const patternUrl = themedSvg ? `url("data:image/svg+xml,${encodeURIComponent(themedSvg)}")` : "none";

  let st = document.getElementById("mc-rajasthani-theme-css");
  if (!st) {
    st = document.createElement("style");
    st.id = "mc-rajasthani-theme-css";
    document.head.appendChild(st);
  }

  const cardSurface = dark ? "#111827" : "#ffffff";
  const subCardSurface = dark ? "#0f172a" : "#ffffff";
  const borderCol = dark ? "#1f2937" : "#e2e8f0";

  st.textContent = `
    html, body {
      background-image: ${patternUrl} !important;
      background-repeat: repeat !important;
      background-attachment: fixed !important;
      background-color: ${dark ? "#0b1120" : "#f8fafc"} !important;
      color: ${dark ? "#f1f5f9" : "#0f172a"} !important;
    }
    body::before, body::after {
      display: none !important;
    }

    #mc-secondhand-view > div,
    #mc-folder-finder-view > div,
    #mc-bills-view > div > div,
    #mc-admin-view > div > div {
      background-color: ${cardSurface} !important;
      background-image: ${patternUrl === "none" ? "none" : patternUrl} !important;
      border: 1px solid ${borderCol} !important;
      border-radius: 16px !important;
      box-shadow: ${dark ? "0 4px 16px rgba(0,0,0,0.35)" : "0 2px 10px rgba(15,23,42,0.04)"} !important;
      outline: none !important;
      position: relative !important;
      color: ${dark ? "#f8fafc" : "#0f172a"} !important;
    }

    input:focus,
    select:focus,
    textarea:focus,
    button:focus {
      outline: none !important;
    }

    #mc-ff-grid > div {
      background: ${subCardSurface} !important;
      border: 1px solid ${borderCol} !important;
      border-radius: 14px !important;
      box-shadow: ${dark ? "0 2px 10px rgba(0,0,0,0.28)" : "0 1px 4px rgba(15,23,42,0.04)"} !important;
    }

    #mc-restock-cat-pills > span {
      border-radius: 10px !important;
      padding: 4px 8px 4px 12px !important;
      transition: transform 0.15s ease, box-shadow 0.15s ease !important;
    }

    ${dark ? `
      table, thead, tbody, tr, th, td {
        color: #f1f5f9 !important;
        border-color: #1f2937 !important;
      }
      thead tr, th {
        background: #0f172a !important;
        color: #94a3b8 !important;
      }
      input, select, textarea {
        background-color: #0f172a !important;
        color: #f8fafc !important;
        border-color: #334155 !important;
      }
      #mc-stock-ig-rings-bar {
        background: #111827 !important;
        border: 1px solid #1f2937 !important;
      }
      .mc-ig-ring-circle {
        background: #1e293b !important;
        border-color: #334155 !important;
        color: #fff !important;
      }
    ` : ""}

    #mc-app-dock {
      border: 1px solid ${borderCol} !important;
      background: ${dark ? "rgba(17, 24, 39, 0.96)" : "rgba(255, 255, 255, 0.97)"} !important;
      box-shadow: ${dark ? "0 10px 30px rgba(0,0,0,0.55)" : "0 8px 24px rgba(15,23,42,0.12)"} !important;
    }
    ${dark ? `#mc-app-dock .mc-dock-tab { color: #cbd5e1 !important; }` : ""}

    #inventory-list .sell-btn,
    #inventory-list .add-btn {
      display: none !important;
    }
    #inventory-list .delete-btn,
    #customer-list .delete-btn {
      background: ${dark ? "rgba(220,38,38,0.18)" : "#fee2e2"} !important;
      color: ${dark ? "#fca5a5" : "#dc2626"} !important;
      border: 1px solid ${dark ? "rgba(248,113,113,0.3)" : "#fecaca"} !important;
      pointer-events: auto !important;
      cursor: pointer !important;
    }
    #inventory-list .delete-btn:hover,
    #customer-list .delete-btn:hover {
      background: #dc2626 !important;
      color: #ffffff !important;
    }
  `;
}

window.mcShowToast = function (message, isError = false) {
  const old = document.getElementById("mc-toast-banner");
  if (old) old.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const toast = document.createElement("div");
  toast.id = "mc-toast-banner";
  toast.style.cssText = `position:fixed; top:18px; left:50%; transform:translateX(-50%); z-index:10450; max-width:92vw; padding:10px 18px; border-radius:999px; font-size:12.5px; font-weight:800; box-shadow:0 12px 30px rgba(0,0,0,0.25); background:${isError ? "#dc2626" : (dark ? "#1e293b" : "#0f172a")}; color:#ffffff; border:1px solid ${isError ? "#fca5a5" : "rgba(255,255,255,0.18)"};`;
  toast.textContent = String(message || "");
  document.body.appendChild(toast);
  setTimeout(() => {
    if (toast && toast.parentNode) toast.remove();
  }, 3200);
};

window.mcConfirmAction = function (message, confirmLabel = "🗑️ Yes, Delete", options = {}) {
  return new Promise((resolve) => {
    const old = document.getElementById("mc-confirm-modal");
    if (old) old.remove();
    const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
    const isPrimary = options && options.tone === "primary";
    const title = (options && options.title) || (isPrimary ? "Confirm" : "⚠️ Confirm Delete");
    const cancelLabel = (options && options.cancelLabel) || "Cancel";
    const titleColor = isPrimary ? (dark ? "#fdba74" : "#0f172a") : (dark ? "#fca5a5" : "#dc2626");
    const okBg = isPrimary
      ? "linear-gradient(135deg,#0f766e,#0d9488)"
      : "linear-gradient(135deg,#ef4444,#dc2626)";

    const modal = document.createElement("div");
    modal.id = "mc-confirm-modal";
    modal.style.cssText = "position:fixed; inset:0; z-index:10400; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:16px;";
    modal.innerHTML = `
      <div style="max-width:390px; width:100%; background:${dark ? "#0f172a" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:22px; padding:20px; border:1px solid ${dark ? "rgba(148,163,184,0.24)" : "rgba(15,23,42,0.08)"}; box-shadow:0 24px 60px rgba(0,0,0,0.35);">
        <div style="font-size:16px; font-weight:900; margin-bottom:8px; color:${titleColor};">${mcEsc(title)}</div>
        <div style="font-size:13px; font-weight:700; line-height:1.45; margin-bottom:16px; white-space:pre-line; color:${dark ? "#cbd5e1" : "#334155"};">
          ${mcEsc(message)}
        </div>
        <div style="display:flex; gap:8px;">
          <button type="button" id="mc-confirm-cancel-btn"
            style="flex:1; padding:10px 12px; border-radius:12px; border:1px solid ${dark ? "#475569" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#f8fafc"}; color:${dark ? "#e2e8f0" : "#334155"}; font-size:13px; font-weight:800; cursor:pointer;">
            ${mcEsc(cancelLabel)}
          </button>
          <button type="button" id="mc-confirm-ok-btn"
            style="flex:1; padding:10px 12px; border-radius:12px; border:none; background:${okBg}; color:#ffffff; font-size:13px; font-weight:900; cursor:pointer;">
            ${mcEsc(confirmLabel)}
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const finish = (val) => {
      document.removeEventListener("keydown", onKey);
      modal.remove();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === "Escape") finish(false);
    };
    document.addEventListener("keydown", onKey);

    modal.addEventListener("click", (e) => {
      if (e.target === modal) finish(false);
    });
    modal.querySelector("#mc-confirm-cancel-btn").onclick = () => finish(false);
    modal.querySelector("#mc-confirm-ok-btn").onclick = () => finish(true);
  });
};
function wirePatternPickerIntoThemeButton() {
  const paletteBtn = document.getElementById("mc-color-header-btn")
    || Array.from(document.querySelectorAll("button")).find((b) => (b.textContent || "").includes("🎨"));
  if (!paletteBtn || paletteBtn.dataset.mcPatternWired) return;
  paletteBtn.dataset.mcPatternWired = "1";

  paletteBtn.addEventListener("click", () => {
    setTimeout(() => {
      const existingBar = document.getElementById("mc-bg-pattern-bar");
      const panel = document.getElementById("color-side-panel");
      if (panel && !panel.classList.contains("open")) {
        if (existingBar) existingBar.remove();
        return;
      }
      if (existingBar) return;
      const bar = document.createElement("div");
      bar.id = "mc-bg-pattern-bar";
      bar.style.cssText = "position:fixed; right:16px; top:68px; z-index:10099; background:var(--card,#fff); color:var(--text,#0f172a); border:1px solid var(--border,#cbd5e1); border-radius:14px; padding:12px; box-shadow:0 16px 40px rgba(15,23,42,0.2); max-width:260px;";
      const current = localStorage.getItem(MC_BG_PATTERN_KEY) || "none";
      bar.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <strong style="font-size:12px; color:#0f766e;">🎨 Background Pattern</strong>
          <button type="button" onclick="this.closest('#mc-bg-pattern-bar').remove()" style="border:none; background:rgba(148,163,184,0.2); width:22px; height:22px; border-radius:50%; font-weight:900; cursor:pointer; color:inherit;">✕</button>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          ${Object.entries(BG_PATTERNS).map(([k, v]) => `
            <button type="button" data-pat="${k}" style="border:1px solid ${k === current ? "#0f766e" : "#cbd5e1"}; background:${k === current ? "#0f766e" : "#f8fafc"}; color:${k === current ? "#fff" : "#0f172a"}; padding:5px 10px; border-radius:999px; font-size:11px; font-weight:800; cursor:pointer;">
              ${v.label}
            </button>`).join("")}
        </div>
      `;
      document.body.appendChild(bar);
      bar.querySelectorAll("button[data-pat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          localStorage.setItem(MC_BG_PATTERN_KEY, btn.dataset.pat);
          injectRajasthaniCardTheme();
          bar.querySelectorAll("button[data-pat]").forEach((b) => {
            const active = b.dataset.pat === btn.dataset.pat;
            b.style.background = active ? "#0f766e" : "#f8fafc";
            b.style.color = active ? "#fff" : "#0f172a";
            b.style.borderColor = active ? "#0f766e" : "#cbd5e1";
          });
        });
      });
    }, 100);
  });
}

// =========================================================
// 3. HIDE REDUNDANT TOP BAR, SCAN COUNTER SALE & DUPLICATE TOGGLE
// =========================================================
function hideRedundantTopBar() {
  Array.from(document.querySelectorAll("button")).forEach((b) => {
    const t = (b.textContent || "").trim();
    if (t.includes("Shop Inventory & Delhi List") || t.includes("Customer Khata, Kist & IMEI")) {
      const container = b.closest("nav, div");
      if (container) {
        container.dataset.mcHiddenTopbar = "1";
        container.style.setProperty("display", "none", "important");
      }
    }
    if (t.includes("Scan Counter Sale")) {
      b.style.setProperty("display", "none", "important");
    }
    if (t === "All Stock" || t.includes("Delhi Purchase List")) {
      const pillGroup = b.parentElement;
      if (pillGroup && pillGroup.querySelectorAll("button").length <= 3) {
        pillGroup.style.setProperty("display", "none", "important");
      }
    }
  });
}

// =========================================================
// 4. REORDERED BOTTOM DOCK
// =========================================================
function buildReorderedDock() {
  if (!document.getElementById("mc-dock-css")) {
    const st = document.createElement("style");
    st.id = "mc-dock-css";
    st.textContent = `
      div[data-mc-hidden-topbar="1"], nav[data-mc-hidden-topbar="1"], .mobile-bottom-dock { display:none !important; }
      header.top-bar {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        flex-wrap: nowrap !important;
        gap: 10px !important;
        padding: 12px 14px !important;
        border-radius: 18px !important;
        margin-bottom: 14px !important;
      }
      header.top-bar .header-brand {
        display: flex !important;
        align-items: center !important;
        gap: 10px !important;
        min-width: 0 !important;
      }
      header.top-bar .header-brand p {
        display: none !important;
      }
      header.top-bar .header-brand h1 {
        font-size: 18px !important;
        line-height: 1.2 !important;
        margin: 0 !important;
        white-space: nowrap !important;
      }
      header.top-bar .header-logo {
        width: 38px !important;
        height: 38px !important;
        border-radius: 10px !important;
        flex-shrink: 0 !important;
      }
      header.top-bar .header-actions {
        display: flex !important;
        align-items: center !important;
        flex-wrap: nowrap !important;
        gap: 6px !important;
        flex-shrink: 0 !important;
      }
      header.top-bar .header-actions > button:not(#mc-auth-status-btn):not(#mc-header-logout-btn):not(#mc-clean-menu-btn) {
        display: none !important;
      }
      #mc-auth-status-btn {
        height: 36px !important;
        min-height: 36px !important;
        padding: 0 11px !important;
        border-radius: 999px !important;
        font-size: 12px !important;
        font-weight: 800 !important;
        white-space: nowrap !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
      }
      #mc-header-logout-btn {
        height: 36px !important;
        min-height: 36px !important;
        padding: 0 11px !important;
        border-radius: 999px !important;
        font-size: 12px !important;
        font-weight: 800 !important;
        white-space: nowrap !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 5px !important;
        background: rgba(255, 255, 255, 0.96) !important;
        color: #b91c1c !important;
        border: 1px solid rgba(255, 255, 255, 0.8) !important;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14) !important;
        cursor: pointer !important;
      }
      #mc-header-logout-btn:active {
        transform: scale(0.95) !important;
      }
      #mc-clean-menu-btn {
        width: 36px !important;
        height: 36px !important;
        min-width: 36px !important;
        min-height: 36px !important;
        padding: 0 !important;
        border-radius: 999px !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        flex-shrink: 0 !important;
      }
      @media (max-width: 420px) {
        header.top-bar {
          padding: 10px 12px !important;
          gap: 8px !important;
        }
        header.top-bar .header-logo {
          width: 34px !important;
          height: 34px !important;
        }
        header.top-bar .header-brand h1 {
          font-size: 15.5px !important;
        }
        header.top-bar .header-actions {
          gap: 5px !important;
        }
        #mc-auth-status-btn, #mc-header-logout-btn {
          height: 33px !important;
          min-height: 33px !important;
          padding: 0 9px !important;
          font-size: 11.5px !important;
        }
        #mc-clean-menu-btn {
          width: 33px !important;
          height: 33px !important;
          min-width: 33px !important;
          min-height: 33px !important;
        }
      }
      #mc-app-dock {
        position: fixed !important; bottom: 10px !important; left: 50% !important; transform: translateX(-50%) !important;
        z-index: 9990 !important; display: flex !important; align-items: center !important; justify-content: space-between !important;
        gap: 2px !important; padding: 6px 8px !important; border-radius: 18px !important; background: rgba(255,255,255,0.97) !important;
        width: calc(100vw - 20px) !important; max-width: 520px !important; box-sizing: border-box !important; overflow: visible !important;
      }
      .mc-dock-tab {
        flex: 1 1 0 !important; border:none !important; background:transparent !important; color:#475569 !important;
        padding:4px 2px !important; border-radius:14px !important; cursor:pointer !important;
        display:flex !important; flex-direction:column !important; align-items:center !important; gap:3px !important; min-width:0 !important;
      }
      .mc-dock-tab.active { background:transparent !important; color:var(--primary, #0f766e) !important; box-shadow:none !important; }
      button[data-mc-hidden-action="1"] { display:none !important; }
      .mc-ig-ring-btn { border:none; background:transparent; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:5px; min-width:74px; }
      .mc-ig-ring-circle { width:54px; height:54px; border-radius:14px; display:flex; align-items:center; justify-content:center; font-size:23px; background:#f8fafc; border:1.5px solid #cbd5e1; transition:transform .15s ease, border-color .15s ease; }
      .mc-ig-ring-btn.active .mc-ig-ring-circle { border:2px solid var(--primary, #0f766e); background:color-mix(in srgb, var(--primary, #0f766e) 12%, transparent); transform:translateY(-2px); }
    `;
    document.head.appendChild(st);
  }

  hideRedundantTopBar();
  ensureCleanHeaderMenuButton();

  let dock = document.getElementById("mc-app-dock");
  if (!dock) { dock = document.createElement("div"); dock.id = "mc-app-dock"; document.body.appendChild(dock); }
  if (dock.dataset.mcBuilt === "1") return;
  dock.dataset.mcBuilt = "1";

  const tabs = [
    {
      id: "khata",
      label: "Khata",
      svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`
    },
    {
      id: "stock",
      label: "Stock",
      svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`
    },
    {
      id: "bills",
      label: "Bills",
      svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`
    },
    {
      id: "folders",
      label: "Folders",
      svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`
    },
    {
      id: "more",
      label: "More",
      svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>`
    }
  ];

  dock.innerHTML = tabs.map((t) => `
    <button type="button" class="mc-dock-tab" data-mc-tab="${t.id}">
      <span class="mc-dock-icon-pill">${t.svg}</span>
      <span style="font-size:10.5px; font-weight:600; white-space:nowrap;">${t.label}</span>
    </button>`).join("");

  dock.querySelectorAll(".mc-dock-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.mcTab === "more") {
        openMoreNavigationSheet();
      } else {
        switchIsolatedWorkspace(btn.dataset.mcTab);
      }
    });
  });

  const host = document.body;
  if (!document.getElementById("mc-secondhand-view")) {
    const sh = document.createElement("section");
    sh.id = "mc-secondhand-view";
    sh.style.cssText = "display:none; max-width:1080px; margin:16px auto 96px; padding:0 14px;";
    host.appendChild(sh);
  }
  if (!document.getElementById("mc-folder-finder-view")) {
    const ff = document.createElement("section");
    ff.id = "mc-folder-finder-view";
    ff.style.cssText = "display:none; max-width:1080px; margin:16px auto 96px; padding:0 14px;";
    host.appendChild(ff);
  }
  if (!document.getElementById("mc-bills-view")) {
    const bv = document.createElement("section");
    bv.id = "mc-bills-view";
    bv.style.cssText = "display:none; max-width:1080px; margin:16px auto 96px; padding:0 14px;";
    host.appendChild(bv);
  }
  if (!document.getElementById("mc-admin-view")) {
    const av = document.createElement("section");
    av.id = "mc-admin-view";
    av.style.cssText = "display:none; max-width:1080px; margin:16px auto 96px; padding:0 14px;";
    host.appendChild(av);
  }

  if (typeof window.mcApplyRolePermissions === "function") {
    window.mcApplyRolePermissions();
  }
  const initialTab = sessionStorage.getItem("mc_active_workspace_tab");
  if (!sessionStorage.getItem("mc_role_landed") || !initialTab || initialTab === "hub" || initialTab === "admin") {
    if (typeof window.mcOpenSectionsHub === "function") {
      window.mcOpenSectionsHub(false);
    } else {
      switchIsolatedWorkspace("stock", { silent: true });
    }
  } else {
    switchIsolatedWorkspace(initialTab, { silent: true });
  }
}

function findAddRestockCard() {
  return Array.from(document.querySelectorAll("section, div")).find((el) => {
    const h = el.querySelector("h1, h2, h3, h4");
    return h && (h.textContent || "").includes("Add / Restock Item");
  });
}

function findShopInventoryCard() {
  return Array.from(document.querySelectorAll("section, div")).find((el) => {
    const h = el.querySelector("h1, h2, h3, h4");
    return h && (h.textContent || "").includes("Shop Inventory") && !(el.textContent || "").includes("Add / Restock Item");
  }) || null;
}

function applyStrictTabVisibility(tabId) {
  const addCard = document.getElementById("item-form")?.closest(".card") || findAddRestockCard();
  const invCard = document.querySelector("#view-inventory .mc-inventory-card") || findShopInventoryCard();
  if (tabId === "restock") {
    if (addCard) addCard.style.setProperty("display", "", "important");
    if (invCard) invCard.style.setProperty("display", "none", "important");
  } else if (tabId === "stock" || tabId === "delhi") {
    if (addCard) addCard.style.setProperty("display", "none", "important");
    if (invCard) invCard.style.setProperty("display", "", "important");
  }
}

function ensureCleanHeaderMenuButton() {
  const actionsEl = document.querySelector("header.top-bar .header-actions");
  if (!actionsEl) return;

  if (!document.getElementById("mc-header-logout-btn")) {
    const lockBtn = document.createElement("button");
    lockBtn.type = "button";
    lockBtn.id = "mc-header-logout-btn";
    lockBtn.title = "Log Out / Lock with PIN";
    lockBtn.setAttribute("aria-label", "Log Out and Lock with PIN");
    lockBtn.innerHTML = `<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span>Lock</span>`;
    lockBtn.onclick = () => {
      if (typeof window.lockMobileClinicNow === "function") {
        window.lockMobileClinicNow();
      } else if (window.mcFirebase?.signOut) {
        window.mcFirebase.signOut();
      }
    };
    const existingMenu = document.getElementById("mc-clean-menu-btn");
    if (existingMenu) actionsEl.insertBefore(lockBtn, existingMenu);
    else actionsEl.appendChild(lockBtn);
  }

  let menuBtn = document.getElementById("mc-clean-menu-btn");
  if (!menuBtn) {
    menuBtn = document.createElement("button");
    menuBtn.type = "button";
    menuBtn.id = "mc-clean-menu-btn";
    menuBtn.className = "theme-btn";
    menuBtn.title = "Settings";
    menuBtn.setAttribute("aria-label", "Settings");
    menuBtn.onclick = () => openQuickSettingsSheet();
    actionsEl.appendChild(menuBtn);
  }
  menuBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
}

function openQuickSettingsSheet() {
  document.getElementById("mc-quick-settings-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const isPrivacy = document.body.classList.contains("mc-privacy-active");
  const perms = typeof window.mcGetEffectivePermissions === "function" ? window.mcGetEffectivePermissions() : {};
  const isAdmin = typeof window.mcIsShopAdmin === "function" && window.mcIsShopAdmin();
  const canSeeCost = perms.viewCostPrice !== false;
  const canScan = perms.stock !== false || perms.khata !== false || perms.secondhand !== false;
  const canDelhi = perms.delhi !== false;

  const cardBg = dark ? "#111827" : "#ffffff";
  const fg = dark ? "#f8fafc" : "#0f172a";
  const muted = dark ? "#94a3b8" : "#64748b";
  const border = dark ? "#1f2937" : "#e2e8f0";
  const surface = dark ? "#1e293b" : "#f8fafc";

  const shortcuts = [
    {
      id: "mc-qs-sc-earnings",
      label: "Earnings",
      color: dark ? "#2dd4bf" : "#0f766e",
      bg: dark ? "rgba(20,184,166,0.16)" : "#f0fdfa",
      bd: dark ? "rgba(45,212,191,0.28)" : "#99f6e4",
      svg: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`
    },
    ...(canDelhi ? [{
      id: "mc-qs-sc-delhi",
      label: "Delhi List",
      color: dark ? "#fbbf24" : "#b45309",
      bg: dark ? "rgba(245,158,11,0.16)" : "#fffbeb",
      bd: dark ? "rgba(251,191,36,0.28)" : "#fde68a",
      svg: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`
    }] : []),
    {
      id: "mc-qs-sc-replace",
      label: "Replace",
      color: dark ? "#fb7185" : "#be123c",
      bg: dark ? "rgba(244,63,94,0.16)" : "#fff1f2",
      bd: dark ? "rgba(251,113,133,0.28)" : "#fecdd3",
      svg: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`
    },
    ...(canScan ? [{
      id: "mc-qs-scan",
      label: "Scan IMEI",
      color: dark ? "#60a5fa" : "#1d4ed8",
      bg: dark ? "rgba(59,130,246,0.16)" : "#eff6ff",
      bd: dark ? "rgba(96,165,250,0.28)" : "#bfdbfe",
      svg: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg>`
    }] : [])
  ];

  const rowHtml = (id, label, rightHtml, iconBg, iconColor, iconSvg, borderBottom = true) => `
    <button type="button" id="${id}" style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 6px; border:none; ${borderBottom ? `border-bottom:1px solid ${border};` : ""} background:transparent; color:${fg}; font-size:13.5px; font-weight:700; cursor:pointer; text-align:left;">
      <span style="display:inline-flex; align-items:center; gap:11px; min-width:0;">
        <span style="width:32px; height:32px; border-radius:10px; background:${iconBg}; color:${iconColor}; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">${iconSvg}</span>
        <span>${label}</span>
      </span>
      <span style="flex-shrink:0;">${rightHtml}</span>
    </button>
  `;

  const pillToggle = (on, text, activeBg, activeColor) =>
    `<span style="display:inline-flex; align-items:center; padding:4px 10px; border-radius:999px; font-size:11.5px; font-weight:800; background:${on ? activeBg : surface}; color:${on ? activeColor : muted}; border:1px solid ${on ? "transparent" : border};">${text}</span>`;

  const modal = document.createElement("div");
  modal.id = "mc-quick-settings-modal";
  modal.style.cssText =
    "position:fixed; inset:0; z-index:10150; display:flex; align-items:flex-end; justify-content:center; background:rgba(15,23,42,0.52); backdrop-filter:blur(5px); padding:12px;";
  modal.innerHTML = `
    <div style="width:100%; max-width:420px; max-height:90vh; overflow-y:auto; background:${cardBg}; color:${fg}; border:1px solid ${border}; border-radius:22px; padding:16px 16px 18px; box-shadow:0 24px 56px rgba(0,0,0,0.32);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:13px;">
        <div>
          <strong style="font-size:16.5px; font-weight:800; letter-spacing:-0.01em; display:block;">Settings &amp; Shortcuts</strong>
          <span style="font-size:11.5px; color:${muted}; font-weight:600;">Quick actions, theme &amp; account</span>
        </div>
        <button type="button" data-close-qs="1" aria-label="Close" style="border:1px solid ${border}; width:34px; height:34px; border-radius:10px; background:${surface}; color:${fg}; display:inline-flex; align-items:center; justify-content:center; cursor:pointer;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <div style="display:grid; grid-template-columns:repeat(${Math.min(shortcuts.length, 4)}, minmax(0, 1fr)); gap:8px; margin-bottom:14px;">
        ${shortcuts.map((s) => `
          <button type="button" id="${s.id}" style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; padding:11px 4px; border-radius:14px; border:1px solid ${s.bd}; background:${s.bg}; color:${s.color}; cursor:pointer; font-size:11.5px; font-weight:800; line-height:1.15;">
            ${s.svg}
            <span>${s.label}</span>
          </button>
        `).join("")}
      </div>

      <div style="background:${dark ? "rgba(30,41,59,0.5)" : "#f8fafc"}; border:1px solid ${border}; border-radius:15px; padding:4px 10px; margin-bottom:12px;">
        ${rowHtml(
          "mc-qs-theme",
          "Dark / Light Mode",
          pillToggle(dark, dark ? "Dark" : "Light", "rgba(99,102,241,0.22)", "#a5b4fc"),
          dark ? "rgba(99,102,241,0.2)" : "#eef2ff",
          dark ? "#a5b4fc" : "#4f46e5",
          dark
            ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
            : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/></svg>`
        )}
        ${canSeeCost ? rowHtml(
          "mc-qs-privacy",
          "Buy Prices",
          pillToggle(isPrivacy, isPrivacy ? "Hidden" : "Visible", dark ? "rgba(245,158,11,0.24)" : "#fef3c7", dark ? "#fcd34d" : "#b45309"),
          dark ? "rgba(245,158,11,0.18)" : "#fffbeb",
          dark ? "#fbbf24" : "#d97706",
          isPrivacy
            ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
            : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`
        ) : ""}
        ${rowHtml(
          "mc-qs-color",
          "Theme Color",
          `<span style="color:${muted}; font-size:12px; font-weight:700;">Customize →</span>`,
          dark ? "rgba(236,72,153,0.18)" : "#fdf2f8",
          dark ? "#f472b6" : "#db2777",
          `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
          false
        )}
      </div>

      <div style="background:${dark ? "rgba(30,41,59,0.5)" : "#f8fafc"}; border:1px solid ${border}; border-radius:15px; padding:4px 10px; margin-bottom:13px;">
        ${rowHtml(
          "mc-qs-salers",
          "Manage Salers",
          `<span style="color:${muted}; font-size:12px; font-weight:700;">Open</span>`,
          dark ? "rgba(59,130,246,0.18)" : "#eff6ff",
          dark ? "#60a5fa" : "#2563eb",
          `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`
        )}
        ${rowHtml(
          "mc-qs-pdf",
          "Daily Party PDF",
          `<span style="color:${muted}; font-size:12px; font-weight:700;">Share</span>`,
          dark ? "rgba(139,92,246,0.18)" : "#f5f3ff",
          dark ? "#a78bfa" : "#7c3aed",
          `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
        )}
        ${!isAppStandaloneMode() ? rowHtml(
          "mc-qs-install",
          "Install App on Phone",
          pillToggle(true, window.__mcDeferredInstallPrompt ? "Install" : "Guide", dark ? "rgba(16,185,129,0.22)" : "#ecfdf5", dark ? "#6ee7b7" : "#047857"),
          dark ? "rgba(16,185,129,0.18)" : "#ecfdf5",
          dark ? "#34d399" : "#059669",
          `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`
        ) : ""}
        ${rowHtml(
          "mc-qs-hub",
          "All Sections (Home)",
          `<span style="color:${dark ? "#2dd4bf" : "#0f766e"}; font-size:12px; font-weight:800;">Open</span>`,
          dark ? "rgba(20,184,166,0.18)" : "#f0fdfa",
          dark ? "#2dd4bf" : "#0f766e",
          `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`,
          Boolean(isAdmin)
        )}
        ${isAdmin ? rowHtml(
          "mc-qs-admin",
          "Admin Setup",
          `<span style="color:${dark ? "#fb923c" : "#c2410c"}; font-size:12px; font-weight:800;">Manage</span>`,
          dark ? "rgba(234,88,12,0.18)" : "#fff7ed",
          dark ? "#fb923c" : "#c2410c",
          `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
          false
        ) : ""}
      </div>

      <button type="button" id="mc-qs-logout" style="width:100%; min-height:44px; border-radius:13px; border:1px solid ${dark ? "rgba(248,113,113,0.35)" : "#fecaca"}; background:${dark ? "rgba(220,38,38,0.16)" : "#fef2f2"}; color:${dark ? "#fca5a5" : "#dc2626"}; font-size:13.5px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; gap:8px; cursor:pointer;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        <span>Log Out &amp; Lock (PIN)</span>
      </button>
    </div>
  `;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.addEventListener("click", (e) => { if (e.target === modal || e.target.closest("[data-close-qs]")) close(); });
  document.getElementById("mc-qs-sc-earnings")?.addEventListener("click", () => {
    close();
    window.mcOpenDailyEarningsModal?.("all");
  });
  document.getElementById("mc-qs-sc-delhi")?.addEventListener("click", () => {
    close();
    const hubDelhi = document.getElementById("mc-hub-delhi-btn");
    if (hubDelhi && document.body.classList.contains("mc-hub-open")) {
      hubDelhi.click();
    } else if (typeof window.switchIsolatedWorkspace === "function") {
      window.switchIsolatedWorkspace("delhi");
    }
  });
  document.getElementById("mc-qs-sc-replace")?.addEventListener("click", () => {
    close();
    window.mcOpenReplacementListModal?.();
  });
  document.getElementById("mc-qs-salers")?.addEventListener("click", () => {
    close();
    window.mcOpenSalersManager?.("mobile");
  });
  document.getElementById("mc-qs-pdf")?.addEventListener("click", () => {
    close();
    window.mcOpenDailyPartyPdfModal?.("all");
  });
  document.getElementById("mc-qs-theme").onclick = () => { close(); if (typeof window.toggleTheme === "function") window.toggleTheme(); };
  const privacyBtn = document.getElementById("mc-qs-privacy");
  if (privacyBtn) {
    privacyBtn.onclick = () => {
      close();
      if (typeof window.toggleCounterPrivacy === "function") window.toggleCounterPrivacy();
      else if (typeof toggleCounterPrivacy === "function") toggleCounterPrivacy();
      else document.getElementById("privacy-toggle-btn")?.click();
    };
  }
  document.getElementById("mc-qs-color").onclick = () => { close(); if (typeof window.toggleColorDrawer === "function") window.toggleColorDrawer(); };
  const scanBtn = document.getElementById("mc-qs-scan");
  if (scanBtn) {
    scanBtn.onclick = () => { close(); if (typeof window.openScanner === "function") window.openScanner("barcode"); };
  }
  const installBtn = document.getElementById("mc-qs-install");
  if (installBtn) {
    installBtn.onclick = () => {
      close();
      triggerPwaInstallOrGuide();
    };
  }
  const hubBtn = document.getElementById("mc-qs-hub");
  if (hubBtn) {
    hubBtn.onclick = () => {
      close();
      if (typeof window.mcOpenSectionsHub === "function") window.mcOpenSectionsHub();
    };
  }
  const adminQsBtn = document.getElementById("mc-qs-admin");
  if (adminQsBtn) {
    adminQsBtn.onclick = () => { close(); window.switchIsolatedWorkspace("admin"); };
  }
  document.getElementById("mc-qs-logout").onclick = () => {
    close();
    if (typeof window.lockMobileClinicNow === "function") {
      window.lockMobileClinicNow();
    } else if (window.mcFirebase?.signOut) {
      window.mcFirebase.signOut();
    }
  };
}

function isAppStandaloneMode() {
  try {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
}

if (!window.__mcPwaListenersBound) {
  window.__mcPwaListenersBound = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    window.__mcDeferredInstallPrompt = e;
  });
  window.addEventListener("appinstalled", () => {
    window.__mcDeferredInstallPrompt = null;
    if (typeof window.mcShowToast === "function") window.mcShowToast("Mobile Clinic installed on your phone.");
  });
}

async function triggerPwaInstallOrGuide() {
  const deferred = window.__mcDeferredInstallPrompt;
  if (deferred && typeof deferred.prompt === "function") {
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice && choice.outcome === "accepted") {
        window.__mcDeferredInstallPrompt = null;
      }
      return;
    } catch {}
  }

  document.getElementById("mc-install-guide-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent || "");
  const cardBg = dark ? "#111827" : "#ffffff";
  const fg = dark ? "#f8fafc" : "#0f172a";
  const muted = dark ? "#94a3b8" : "#64748b";
  const border = dark ? "#1f2937" : "#e2e8f0";

  const guide = document.createElement("div");
  guide.id = "mc-install-guide-modal";
  guide.style.cssText =
    "position:fixed; inset:0; z-index:10170; display:flex; align-items:flex-end; justify-content:center; background:rgba(15,23,42,0.52); backdrop-filter:blur(4px); padding:12px;";
  guide.innerHTML = `
    <div style="width:100%; max-width:420px; background:${cardBg}; color:${fg}; border:1px solid ${border}; border-radius:18px; padding:18px; box-shadow:0 20px 50px rgba(0,0,0,0.28);">
      <h3 style="margin:0 0 6px; font-size:17px; font-weight:700;">Install Mobile Clinic</h3>
      <p style="margin:0 0 12px; font-size:13px; color:${muted}; line-height:1.45;">
        Open the shared app link directly in your phone browser (not inside WhatsApp preview), then:
      </p>
      <div style="font-size:13.5px; line-height:1.65; margin-bottom:14px;">
        ${isIOS
          ? `1. Tap the <strong>Share</strong> icon in Safari.<br/>2. Scroll down and tap <strong>Add to Home Screen</strong>.<br/>3. Tap <strong>Add</strong>.`
          : `1. Tap the <strong>3-dot menu (⋮)</strong> in Chrome.<br/>2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.<br/>3. Confirm <strong>Install</strong>.`
        }
      </div>
      <button type="button" id="mc-install-guide-close" style="width:100%; min-height:42px; border:none; border-radius:10px; background:#0f766e; color:#fff; font-weight:700; font-size:14px; cursor:pointer;">Got it</button>
    </div>
  `;
  document.body.appendChild(guide);
  const close = () => guide.remove();
  guide.addEventListener("click", (e) => { if (e.target === guide) close(); });
  document.getElementById("mc-install-guide-close").onclick = close;
}

function mcOpenTextPromptSheet({ title, label, placeholder, submitLabel = "Save", onSubmit }) {
  document.getElementById("mc-prompt-sheet-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const cardBg = dark ? "#111827" : "#ffffff";
  const fg = dark ? "#f8fafc" : "#0f172a";
  const muted = dark ? "#94a3b8" : "#64748b";
  const border = dark ? "#334155" : "#cbd5e1";
  const inputBg = dark ? "#0f172a" : "#f8fafc";

  const overlay = document.createElement("div");
  overlay.id = "mc-prompt-sheet-modal";
  overlay.style.cssText =
    "position:fixed; inset:0; z-index:10175; display:flex; align-items:flex-end; justify-content:center; background:rgba(15,23,42,0.52); backdrop-filter:blur(4px); padding:12px;";
  overlay.innerHTML = `
    <div role="dialog" aria-modal="true" style="width:100%; max-width:420px; background:${cardBg}; color:${fg}; border:1px solid ${border}; border-radius:18px; padding:18px; box-shadow:0 20px 50px rgba(0,0,0,0.28);">
      <h3 style="margin:0 0 12px; font-size:16.5px; font-weight:700;">${title}</h3>
      <form id="mc-prompt-sheet-form" style="display:flex; flex-direction:column; gap:10px;">
        <div>
          <label for="mc-prompt-sheet-input" style="display:block; font-size:12px; font-weight:600; color:${muted}; margin-bottom:4px;">${label}</label>
          <input id="mc-prompt-sheet-input" type="text" placeholder="${placeholder || ""}" autocomplete="off"
            style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid ${border}; background:${inputBg}; color:${fg}; font-size:14px; font-weight:600; box-sizing:border-box;" />
        </div>
        <div id="mc-prompt-sheet-err" style="display:none; color:#dc2626; font-size:12px; font-weight:600;"></div>
        <div style="display:flex; gap:8px;">
          <button type="button" data-close-ps="1" style="flex:1; min-height:42px; border-radius:10px; border:1px solid ${border}; background:${cardBg}; color:${fg}; font-weight:600; font-size:13.5px; cursor:pointer;">Cancel</button>
          <button type="submit" style="flex:1.5; min-height:42px; border-radius:10px; border:none; background:#0f766e; color:#fff; font-weight:700; font-size:13.5px; cursor:pointer;">${submitLabel}</button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(overlay);
  const input = document.getElementById("mc-prompt-sheet-input");
  const errEl = document.getElementById("mc-prompt-sheet-err");
  const close = () => overlay.remove();
  setTimeout(() => input?.focus(), 40);
  overlay.addEventListener("click", (e) => { if (e.target === overlay || e.target.closest("[data-close-ps]")) close(); });
  document.getElementById("mc-prompt-sheet-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = (input.value || "").trim();
    if (!val) {
      errEl.textContent = "Please enter a name.";
      errEl.style.display = "block";
      return;
    }
    close();
    if (typeof onSubmit === "function") onSubmit(val);
  });
}

function openMoreNavigationSheet() {
  document.getElementById("mc-more-nav-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const perms = typeof window.mcGetEffectivePermissions === "function" ? window.mcGetEffectivePermissions() : {};
  const activeTab = sessionStorage.getItem("mc_active_workspace_tab") || "khata";

  const cardBg = dark ? "#111827" : "#ffffff";
  const fg = dark ? "#f8fafc" : "#0f172a";
  const muted = dark ? "#94a3b8" : "#64748b";
  const border = dark ? "#1f2937" : "#e2e8f0";
  const surface = dark ? "#1e293b" : "#f8fafc";

  const isAdmin = typeof window.mcIsShopAdmin === "function" && window.mcIsShopAdmin();
  const items = [
    { id: "delhi", title: "Delhi Purchase List", sub: "Low-stock items to buy & PDF", show: perms.delhi !== false },
    { id: "replace_list", title: "Delhi Replacement List", sub: "Damaged folders & parts to replace", show: true },
    { id: "restock", title: "Add or Restock Item", sub: "Only when not buying from fixed suppliers", show: perms.restock !== false },
    { id: "secondhand", title: "2nd Hand Phones", sub: "Buy/sell records & seller IDs", show: perms.secondhand !== false },
    { id: "admin", title: "Admin Setup", sub: "Link 2 Gmails, staff & app lock", show: isAdmin }
  ].filter((i) => i.show);
  if (items.length === 0) return;

  const modal = document.createElement("div");
  modal.id = "mc-more-nav-modal";
  modal.style.cssText =
    "position:fixed; inset:0; z-index:10150; display:flex; align-items:flex-end; justify-content:center; background:rgba(15,23,42,0.5); backdrop-filter:blur(4px); padding:12px;";
  modal.innerHTML = `
    <div style="width:100%; max-width:440px; background:${cardBg}; color:${fg}; border:1px solid ${border}; border-radius:18px; padding:18px; box-shadow:0 20px 50px rgba(0,0,0,0.28);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <strong style="font-size:16px; font-weight:700;">More tools</strong>
        <button type="button" data-close-more="1" aria-label="Close" style="border:1px solid ${border}; width:32px; height:32px; border-radius:8px; background:${surface}; color:${fg}; display:inline-flex; align-items:center; justify-content:center; cursor:pointer;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div style="display:flex; flex-direction:column;">
        ${items
          .map((it, idx) => {
            const isAct = activeTab === it.id;
            return `
              <button type="button" class="mc-more-item-btn" data-tab="${it.id}"
                style="width:100%; text-align:left; display:flex; align-items:center; justify-content:space-between; gap:12px; padding:13px 6px; border:none; ${idx < items.length - 1 ? `border-bottom:1px solid ${border};` : ""} background:transparent; color:${isAct ? "#0f766e" : fg}; cursor:pointer;">
                <span>
                  <div style="font-size:14.5px; font-weight:700;">${it.title}</div>
                  <div style="font-size:12px; color:${muted}; margin-top:2px;">${it.sub}</div>
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="opacity:0.5; flex-shrink:0;"><polyline points="9 18 15 12 9 6"/></svg>
              </button>`;
          })
          .join("")}
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.addEventListener("click", (e) => { if (e.target === modal || e.target.closest("[data-close-more]")) close(); });
  modal.querySelectorAll(".mc-more-item-btn").forEach((b) => {
    b.onclick = () => {
      close();
      if (b.dataset.tab === "replace_list") {
        window.mcOpenReplacementListModal?.();
        return;
      }
      window.switchIsolatedWorkspace(b.dataset.tab);
    };
  });
}

window.switchIsolatedWorkspace = function (tabId, opts = {}) {
  const silent = Boolean(opts && opts.silent);
  const perms = typeof window.mcGetEffectivePermissions === "function" ? window.mcGetEffectivePermissions() : null;
  const isAdmin = typeof window.mcIsShopAdmin === "function" && window.mcIsShopAdmin();
  const khataAllowed = isAdmin;
  if (tabId === "admin" && !isAdmin) {
    const fallbackTab = ["stock", "bills", "folders", "secondhand", "delhi", "restock", ...(khataAllowed ? ["khata"] : [])].find((t) => !perms || (t === "khata" ? khataAllowed : perms[t] !== false)) || "stock";
    tabId = fallbackTab;
  } else if (tabId === "khata" && !khataAllowed) {
    const fallbackTab = ["stock", "bills", "folders", "secondhand", "delhi", "restock"].find((t) => !perms || perms[t] !== false) || "stock";
    if (!silent) window.mcShowToast("Khata / Kist is available only on the Admin phone.", true);
    tabId = fallbackTab;
  } else if (tabId !== "admin" && perms && perms[tabId] === false) {
    const fallbackTab = ["stock", "bills", "folders", "secondhand", "delhi", "restock", ...(khataAllowed ? ["khata"] : [])].find((t) => t === "khata" ? khataAllowed : perms[t] !== false) || "stock";
    if (!silent) window.mcShowToast("This section is restricted for your worker account.", true);
    tabId = fallbackTab;
  }

  sessionStorage.setItem("mc_active_workspace_tab", tabId);
  const hubEl = document.getElementById("mc-sections-hub");
  if (hubEl) {
    hubEl.classList.add("hidden");
    hubEl.classList.remove("active-hub");
    hubEl.style.display = "none";
  }
  document.body.classList.remove("mc-hub-open");
  const isMoreSection = ["delhi", "restock", "secondhand", "admin"].includes(tabId);
  document.querySelectorAll("#mc-app-dock .mc-dock-tab").forEach((b) => {
    if (b.dataset.secDock) return;
    const active = b.dataset.mcTab === tabId || (b.dataset.mcTab === "more" && isMoreSection);
    b.classList.toggle("active", active);
  });

  const shView = document.getElementById("mc-secondhand-view");
  const ffView = document.getElementById("mc-folder-finder-view");
  const billsView = document.getElementById("mc-bills-view");
  const adminView = document.getElementById("mc-admin-view");
  const rprView = document.getElementById("mc-repairing-view");
  if (shView) shView.style.display = "none";
  if (ffView) ffView.style.display = "none";
  if (billsView) billsView.style.display = "none";
  if (adminView) adminView.style.display = "none";
  if (rprView) rprView.style.display = "none";

  const topSwitchBtns = Array.from(document.querySelectorAll("button")).filter((b) => {
    const t = (b.textContent || "").trim();
    return t.includes("Shop Inventory") || t.includes("Customer Khata");
  });
  const invTopBtn = topSwitchBtns.find((b) => (b.textContent || "").includes("Shop Inventory"));
  const khataTopBtn = topSwitchBtns.find((b) => (b.textContent || "").includes("Customer Khata"));

  const nativeBlocks = Array.from(document.querySelectorAll("main > div, main > section, body > div.container > div, body > div.container > section")).filter(
    (el) => el.id !== "mc-secondhand-view" && el.id !== "mc-repairing-view" && el.id !== "mc-folder-finder-view" && el.id !== "mc-bills-view" && el.id !== "mc-admin-view" && el.id !== "mc-app-dock" && !el.querySelector("#mc-app-dock")
  );

  if (tabId === "bills") {
    nativeBlocks.forEach((el) => (el.style.display = "none"));
    if (billsView) {
      billsView.style.display = "block";
      if (typeof window.renderBillsWorkspace === "function") window.renderBillsWorkspace();
    }
    return;
  }
  if (tabId === "admin") {
    nativeBlocks.forEach((el) => (el.style.display = "none"));
    if (adminView) {
      adminView.style.display = "block";
      if (typeof window.renderAdminWorkspace === "function") window.renderAdminWorkspace();
    }
    return;
  }
  if (tabId === "secondhand") {
    nativeBlocks.forEach((el) => (el.style.display = "none"));
    if (shView) { shView.style.display = "block"; renderSecondHandWorkspace(); }
    enforceTop5RowsLimit();
    return;
  }
  if (tabId === "folders") {
    nativeBlocks.forEach((el) => (el.style.display = "none"));
    if (ffView) { ffView.style.display = "block"; renderFolderFinderWorkspace(); }
    return;
  }

  nativeBlocks.forEach((el) => (el.style.display = ""));
  if (tabId === "khata") {
    if (khataTopBtn) khataTopBtn.click();
    hideRedundantTopBar();
    setTimeout(() => {
      enforceTop5RowsLimit();
      enableMobileKhataRowTaps();
    }, 120);
    return;
  }

  if (invTopBtn) invTopBtn.click();
  setTimeout(() => {
    hideRedundantTopBar();
    applyStrictTabVisibility(tabId);
    if (tabId === "stock") {
      const allBtn = Array.from(document.querySelectorAll("button")).find((b) => (b.textContent || "").trim() === "All Stock");
      if (allBtn) allBtn.click();
    } else if (tabId === "delhi") {
      const delhiBtn = Array.from(document.querySelectorAll("button")).find((b) => (b.textContent || "").includes("Delhi Purchase List"));
      if (delhiBtn) delhiBtn.click();
    }
    enforceNoSellButtonsAndAestheticCategories();
    enforceTop5RowsLimit();
  }, 60);
};

// =========================================================
// 5. ADD & DELETE CATEGORIES & SUB-CATEGORIES + OPTIONAL BOX #
// =========================================================
function renderSubTypePopoverForCategory(cat, targetContainer, onPick) {
  const old = document.getElementById("mc-subtype-popover");
  if (old) old.remove();
  const tree = getCategoryTree();
  const subs = tree[cat] || [];

  const pop = document.createElement("div");
  pop.id = "mc-subtype-popover";
  pop.style.cssText = "width:100%; flex-basis:100%; margin-top:8px; padding:12px 14px; border-radius:16px; background:#fff; border:1px solid #cbd5e1; box-shadow:0 14px 30px rgba(15,23,42,0.12); z-index:50;";
  pop.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:9px;">
      <strong style="font-size:11px; color:#4f46e5; text-transform:uppercase;">SELECT ${cat} SUB-TYPE (${subs.length})</strong>
      <button type="button" onclick="this.closest('#mc-subtype-popover').remove()" style="border:none; background:#f1f5f9; width:24px; height:24px; border-radius:50%; cursor:pointer; font-weight:900;">✕</button>
    </div>
    <div style="display:flex; flex-direction:row; flex-wrap:wrap; align-items:center; gap:7px; width:100%;">
      <button type="button" data-sub="General" style="border:none; padding:6px 13px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer; background:#0f766e; color:#fff; white-space:nowrap;">General</button>
      ${subs.map((s) => `
        <span style="display:inline-flex; align-items:center; gap:4px; border:1px solid #cbd5e1; padding:4px 10px; border-radius:999px; background:#f8fafc;">
          <button type="button" data-sub="${s}" style="border:none; background:transparent; padding:2px 2px; font-size:11.5px; font-weight:800; cursor:pointer; color:#0f172a; white-space:nowrap;">${s}</button>
          <button type="button" data-del-sub="${s}" title="Delete sub-category" style="border:none; background:#fee2e2; color:#dc2626; width:18px; height:18px; border-radius:50%; font-size:10px; font-weight:900; cursor:pointer; line-height:1;">×</button>
        </span>`).join("")}
      <button type="button" id="mc-pop-add-new" style="border:1.5px dashed #10b981; padding:6px 12px; border-radius:999px; font-size:11.5px; font-weight:900; cursor:pointer; background:#ecfdf5; color:#059669; white-space:nowrap;">+ Add New</button>
    </div>
  `;
  targetContainer.appendChild(pop);

  pop.querySelectorAll("button[data-sub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (typeof onPick === "function") onPick(btn.dataset.sub);
      pop.remove();
    });
  });

  pop.querySelectorAll("button[data-del-sub]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const subName = btn.dataset.delSub;
      const ok = typeof window.mcConfirmAction === "function"
        ? await window.mcConfirmAction(`Delete sub-category "${subName}" from "${cat}"?`)
        : true;
      if (!ok) return;
      deleteSubcategoryFromTree(cat, subName);
      renderSubTypePopoverForCategory(cat, targetContainer, onPick);
      if (typeof window.mcShowToast === "function") window.mcShowToast(`Removed "${subName}"`);
    });
  });

  pop.querySelector("#mc-pop-add-new").addEventListener("click", () => {
    mcOpenTextPromptSheet({
      title: `Add sub-type in ${cat}`,
      label: "Sub-type name",
      placeholder: "e.g., Back glass, Charging pin",
      submitLabel: "Add",
      onSubmit: (name) => {
        addSubcategoryToTree(cat, name);
        renderSubTypePopoverForCategory(cat, targetContainer, onPick);
        if (typeof window.mcShowToast === "function") window.mcShowToast(`Added "${name}" to ${cat}`);
      }
    });
  });
}

function getAllSalersList(sectionOverride = null) {
  if (typeof window.mcGetSectionSalerNames === "function") {
    return window.mcGetSectionSalerNames(sectionOverride || "all");
  }
  let custom = [];
  try { custom = JSON.parse(localStorage.getItem(MC_CUSTOM_SALERS_KEY) || "[]"); } catch (e) { custom = []; }
  const sec = sectionOverride || "mobile";
  const base = sec === "mobile" || sec === "all" ? DEFAULT_FIXED_SALERS : [];
  const out = [];
  const seen = new Set();
  [...base, ...(Array.isArray(custom) ? custom : [])].forEach((s) => {
    const clean = String(s || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  });
  return out;
}

function getCustomSalersSet() {
  try {
    const arr = JSON.parse(localStorage.getItem(MC_CUSTOM_SALERS_KEY) || "[]");
    return new Set((Array.isArray(arr) ? arr : []).map((s) => String(s || "").trim().toLowerCase()));
  } catch (e) {
    return new Set();
  }
}

function saveCustomSalerName(name, sectionOverride = "mobile") {
  const clean = String(name || "").trim();
  if (!clean) return;
  if (typeof window.mcAddSectionSaler === "function") {
    window.mcAddSectionSaler(sectionOverride || "mobile", { name: clean });
    return;
  }
  let custom = [];
  try { custom = JSON.parse(localStorage.getItem(MC_CUSTOM_SALERS_KEY) || "[]"); } catch (e) { custom = []; }
  const exists = [...DEFAULT_FIXED_SALERS, ...custom].some((s) => String(s || "").trim().toLowerCase() === clean.toLowerCase());
  if (!exists) {
    custom.push(clean);
    localStorage.setItem(MC_CUSTOM_SALERS_KEY, JSON.stringify(custom));
  }
}

function removeCustomSalerName(name) {
  const key = String(name || "").trim().toLowerCase();
  let custom = [];
  try { custom = JSON.parse(localStorage.getItem(MC_CUSTOM_SALERS_KEY) || "[]"); } catch (e) { custom = []; }
  custom = custom.filter((s) => String(s || "").trim().toLowerCase() !== key);
  localStorage.setItem(MC_CUSTOM_SALERS_KEY, JSON.stringify(custom));
}

function getItemSalersMap() {
  try { return JSON.parse(localStorage.getItem(MC_ITEM_SALERS_KEY) || "{}"); } catch (e) { return {}; }
}

function recordItemSaler(itemName, salerName, salerPhone = "") {
  const itemKey = String(itemName || "").trim().toLowerCase();
  const saler = String(salerName || "").trim();
  const phone = String(salerPhone || "").trim();
  if (!itemKey) return;
  const map = getItemSalersMap();
  if (!saler) {
    delete map[itemKey];
  } else {
    map[itemKey] = { saler, phone, updatedAt: new Date().toISOString() };
  }
  localStorage.setItem(MC_ITEM_SALERS_KEY, JSON.stringify(map));
  if (window.mcFirebase && typeof window.mcFirebase.saveShopList === "function" && window.mcFirebase.getState?.()?.user) {
    void window.mcFirebase.saveShopList("item_salers", { mapData: map });
  }
}

function getItemSalerInfo(itemName) {
  const itemKey = String(itemName || "").trim().toLowerCase();
  if (!itemKey) return null;
  const map = getItemSalersMap();
  return map[itemKey] || null;
}
window.getItemSalerInfo = getItemSalerInfo;

function syncNativeCategorySelect(catLabel) {
  const sel = document.getElementById("item-category");
  if (!sel) return;
  const cleanLabel = String(catLabel || "").trim();
  const low = cleanLabel.toLowerCase();
  let targetVal = "Body Panel";
  if (low.includes("mobile") || low.includes("phone")) targetVal = "Mobile Phones";
  else if (low.includes("folder") || low.includes("display")) targetVal = "Folder";
  else if (low.includes("body") || low.includes("panel")) targetVal = "Body Panel";
  else if (low.includes("batter")) targetVal = "Battery";
  else if (low.includes("cable") || low.includes("charger")) targetVal = "Cables";
  else if (low.includes("headphone") || low.includes("earphone") || low.includes("neckband") || low.includes("accessories")) targetVal = "Headphones";
  else if (cleanLabel && !Array.from(sel.options).some((o) => o.value === cleanLabel)) {
    const opt = document.createElement("option");
    opt.value = cleanLabel;
    opt.textContent = cleanLabel;
    sel.appendChild(opt);
    targetVal = cleanLabel;
  } else if (cleanLabel) {
    targetVal = cleanLabel;
  }
  if (Array.from(sel.options).some((o) => o.value === targetVal)) {
    sel.value = targetVal;
    if (typeof window.toggleCategoryFields === "function") {
      try { window.toggleCategoryFields(); } catch (e) {}
    }
  }
  // Keep custom category name visible in hidden field for accurate saving
  const hiddenCat = document.getElementById("mc-restock-cat-sel");
  if (hiddenCat && cleanLabel) hiddenCat.value = cleanLabel;
}

function renderAddRestockSalerPills() {
  const existing = document.getElementById("mc-saler-pills-wrapper");
  if (existing) existing.remove();
}

window.getAllSalersList = getAllSalersList;
window.saveCustomSalerName = saveCustomSalerName;
window.recordItemSaler = recordItemSaler;
window.decorateInventoryRowsWithSaler = decorateInventoryRowsWithSaler;

function decorateInventoryRowsWithSaler() {
  const tbody = document.getElementById("inventory-list");
  if (!tbody) return;
  const map = getItemSalersMap();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  tbody.querySelectorAll("tr").forEach((tr) => {
    const nameCell = tr.children[1];
    if (!nameCell) return;
    const strong = nameCell.querySelector("strong");
    if (!strong) return;
    const key = (strong.textContent || "").trim().toLowerCase();
    const info = map[key];
    const existingBadge = nameCell.querySelector(".mc-item-saler-badge");
    if (!info || !info.saler) {
      if (existingBadge) existingBadge.remove();
      return;
    }
    const label = `· ${info.saler}`;
    if (existingBadge) {
      if (existingBadge.textContent !== label) existingBadge.textContent = label;
    } else {
      const badge = document.createElement("span");
      badge.className = "mc-item-saler-badge";
      badge.style.cssText = `display:inline-block; margin-left:6px; font-size:11.5px; font-weight:500; color:${dark ? "#5eead4" : "#0f766e"};`;
      badge.textContent = label;
      const metaEl = nameCell.querySelector(".mc-mobile-meta") || nameCell;
      metaEl.appendChild(badge);
    }
  });
}

function getScopedRestockCategories(allCats, scope) {
  const sec = scope || window.mcActiveStockSectionScope || "all";
  const clean = allCats.filter((c) => String(c).trim().toLowerCase() !== "other");
  if (sec === "mobile") {
    const m = clean.filter((c) => /mobile|phone/i.test(c));
    return m.length ? m : ["Mobile phones"];
  }
  if (sec === "folders") {
    const f = clean.filter((c) => /folder|display/i.test(c));
    return f.length ? f : ["Folder/Display"];
  }
  if (sec === "parts") {
    const p = clean.filter((c) => !/mobile|phone|folder|display/i.test(c));
    return p.length ? p : ["Body Panel", "spare parts", "accessories"];
  }
  return clean;
}

function renderRestockCategoryPills(forceRebuild = false, scopeOverride = null) {
  const addCard = document.getElementById("item-form")?.closest(".card") || findAddRestockCard();
  if (!addCard) return;
  const activeScope = scopeOverride || window.mcActiveStockSectionScope || "all";
  const existing = document.getElementById("mc-restock-cat-wrapper");
  if (existing && !forceRebuild && existing.dataset.scope === activeScope) {
    renderAddRestockSalerPills(false);
    return;
  }
  if (existing) existing.remove();

  addCard.querySelectorAll("select").forEach((sel) => sel.style.setProperty("display", "none", "important"));
  const tree = getCategoryTree();
  const icons = getCategoryIcons();
  const cats = getScopedRestockCategories(Object.keys(tree), activeScope);
  const firstCat = cats[0] || "";
  syncNativeCategorySelect(firstCat);

  const wrap = document.createElement("div");
  wrap.id = "mc-restock-cat-wrapper";
  wrap.dataset.scope = activeScope;
  wrap.style.cssText = "width:100%; grid-column:1/-1; margin:2px 0 4px; display:flex; flex-direction:column; gap:8px;";
  const hideCatRow = activeScope === "mobile" || activeScope === "folders";
  const isPartsScope = activeScope === "parts";
  const prettyCatLabel = (raw) =>
    String(raw || "").replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  const partsBrands = ["Universal", "Samsung", "Vivo", "Oppo", "Realme", "Mi/Redmi", "OnePlus", "Apple", "Poco"];
  const darkMode = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;

  wrap.innerHTML = `
    <div id="mc-restock-cat-pills" style="display:${hideCatRow ? "none" : "flex"}; flex-wrap:wrap; gap:7px; align-items:center;">
      ${cats.map((c, idx) => `
        <span style="display:inline-flex; align-items:center; gap:3px; padding:4px 6px 4px 12px; border-radius:999px;
          border:${idx === 0 ? "none" : "1px solid #cbd5e1"};
          background:${idx === 0 ? "#0f766e" : "#f8fafc"};">
          <button type="button" class="mc-restock-cat-pill" data-cat="${mcEsc(c)}"
            style="border:none; background:transparent; padding:3px 4px; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap;
            color:${idx === 0 ? "#fff" : "#0f172a"};">
            ${icons[c] || "📦"} ${mcEsc(prettyCatLabel(c))}
          </button>
          <button type="button" class="mc-del-cat-btn" data-del-cat="${mcEsc(c)}" title="Delete category"
            style="border:none; background:rgba(255,255,255,0.85); color:#dc2626; width:19px; height:19px; border-radius:50%; font-size:11px; font-weight:900; cursor:pointer; line-height:1;">×</button>
        </span>`).join("")}
      <button type="button" id="mc-add-new-cat-btn"
        style="border:1.5px dashed #10b981; padding:7px 14px; border-radius:999px; font-size:12px; font-weight:900; cursor:pointer; background:#ecfdf5; color:#059669; white-space:nowrap;">
        + Add Category
      </button>
    </div>
    <div id="mc-restock-sub-holder" style="width:100%;"></div>
    <input type="hidden" id="mc-restock-cat-sel" value="${mcEsc(firstCat)}" />
    <input type="hidden" id="mc-restock-sub-sel" value="" />
    <span id="mc-restock-sub-badge" style="font-size:12px; font-weight:800; color:#4f46e5;"></span>
    ${isPartsScope ? `
      <div id="mc-parts-brand-block" style="display:flex; flex-direction:column; gap:6px; padding-top:2px;">
        <div style="font-size:11.5px; font-weight:800; color:${darkMode ? "#cbd5e1" : "#475569"};">Company / Brand *</div>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          ${partsBrands.map((b) => `
            <button type="button" class="mc-parts-brand-chip" data-brand="${mcEsc(b)}"
              style="border:1px solid ${darkMode ? "#334155" : "#cbd5e1"}; background:${darkMode ? "#1e293b" : "#f8fafc"}; color:${darkMode ? "#e2e8f0" : "#0f172a"}; padding:5px 10px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer;">
              ${mcEsc(b)}
            </button>`).join("")}
        </div>
        <input type="text" id="parts-company" list="mc-parts-brand-list" placeholder="Or type company / brand name *"
          style="width:100%; padding:10px 12px; border-radius:12px; border:1.5px solid ${darkMode ? "#334155" : "#cbd5e1"}; background:${darkMode ? "#0f172a" : "#fff"}; color:${darkMode ? "#f8fafc" : "#0f172a"}; font-size:13px; font-weight:700;" />
        <datalist id="mc-parts-brand-list">${partsBrands.map((b) => `<option value="${mcEsc(b)}"></option>`).join("")}</datalist>
      </div>
    ` : ""}
  `;

  // Exact form field order: 1. Item Name -> 2. Type -> 3. Saler -> 4. Current Stock -> 5. Alert Limit -> 6. Buy -> 7. Sell -> 8. IMEI
  const form = document.getElementById("item-form") || addCard.querySelector("form") || addCard;
  const itemNameInput = form.querySelector("#item-name");
  if (itemNameInput) {
    itemNameInput.required = !isPartsScope;
    if (isPartsScope) {
      itemNameInput.placeholder = "Specific name (optional — auto-fills)";
    }
    itemNameInput.insertAdjacentElement("afterend", wrap);
  } else {
    form.insertBefore(wrap, form.firstChild);
  }

  if (isPartsScope) {
    const partsCompInput = wrap.querySelector("#parts-company");
    const syncBrandChips = (val) => {
      const low = String(val || "").trim().toLowerCase();
      wrap.querySelectorAll(".mc-parts-brand-chip").forEach((cBtn) => {
        const on = low && cBtn.dataset.brand.toLowerCase() === low;
        cBtn.style.background = on ? "#0f766e" : (darkMode ? "#1e293b" : "#f8fafc");
        cBtn.style.color = on ? "#fff" : (darkMode ? "#e2e8f0" : "#0f172a");
        cBtn.style.borderColor = on ? "#0f766e" : (darkMode ? "#334155" : "#cbd5e1");
      });
    };
    wrap.querySelectorAll(".mc-parts-brand-chip").forEach((cBtn) => {
      cBtn.addEventListener("click", () => {
        if (partsCompInput) partsCompInput.value = cBtn.dataset.brand;
        syncBrandChips(cBtn.dataset.brand);
      });
    });
    if (partsCompInput) {
      partsCompInput.addEventListener("input", () => syncBrandChips(partsCompInput.value));
    }
  }

  renderAddRestockSalerPills(forceRebuild);

  const subHolder = wrap.querySelector("#mc-restock-sub-holder");
  wrap.querySelectorAll(".mc-restock-cat-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.cat;
      document.getElementById("mc-restock-cat-sel").value = cat;
      const subSelEl = document.getElementById("mc-restock-sub-sel");
      if (subSelEl) subSelEl.value = "";
      document.getElementById("mc-restock-sub-badge").textContent = "";
      syncNativeCategorySelect(cat);
      wrap.querySelectorAll(".mc-restock-cat-pill").forEach((b) => {
        const active = b.dataset.cat === cat;
        const pillWrap = b.parentElement;
        pillWrap.style.background = active ? "#0f766e" : "#f8fafc";
        pillWrap.style.border = active ? "none" : "1px solid #cbd5e1";
        b.style.color = active ? "#fff" : "#0f172a";
      });
      subHolder.innerHTML = "";
      renderSubTypePopoverForCategory(cat, subHolder, (sub) => {
        const subEl = document.getElementById("mc-restock-sub-sel");
        if (subEl) subEl.value = sub || "";
        document.getElementById("mc-restock-sub-badge").textContent = `Selected: ${prettyCatLabel(cat)} → ${sub}`;
      });
    });
  });

  wrap.querySelectorAll(".mc-del-cat-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const cat = btn.dataset.delCat;
      const ok = typeof window.mcConfirmAction === "function"
        ? await window.mcConfirmAction(`Delete category "${cat}"?`)
        : true;
      if (!ok) return;
      deleteTopCategory(cat);
      renderRestockCategoryPills(true);
      const oldBar = document.getElementById("mc-stock-ig-rings-bar");
      if (oldBar) oldBar.remove();
      enforceNoSellButtonsAndAestheticCategories();
      if (typeof window.mcShowToast === "function") window.mcShowToast(`Removed "${cat}"`);
    });
  });

  document.getElementById("mc-add-new-cat-btn").addEventListener("click", () => {
    mcOpenTextPromptSheet({
      title: "Add new category",
      label: "Category name",
      placeholder: "e.g., Tempered Glass, Covers, Speakers",
      submitLabel: "Add category",
      onSubmit: (newName) => {
        addNewTopCategory(newName, "📦");
        renderRestockCategoryPills(true);
        const selEl = document.getElementById("mc-restock-cat-sel");
        if (selEl) selEl.value = newName;
        syncNativeCategorySelect(newName);
        const oldBar = document.getElementById("mc-stock-ig-rings-bar");
        if (oldBar) oldBar.remove();
        enforceNoSellButtonsAndAestheticCategories();
        if (typeof window.mcShowToast === "function") window.mcShowToast(`Category "${newName}" added.`);
      }
    });
  });
}

window.mcRenderScopedRestockPills = renderRestockCategoryPills;

function enforceNoSellButtonsAndAestheticCategories() {
  const activeTab = sessionStorage.getItem("mc_active_workspace_tab") || "khata";
  applyStrictTabVisibility(activeTab);

  document.querySelectorAll("button").forEach((btn) => {
    if (btn.closest("#mc-app-dock, #mc-secondhand-view, #mc-folder-finder-view, #mc-restock-cat-wrapper, #mc-saler-pills-wrapper, #mc-stock-ig-rings-bar, #mc-subtype-popover")) return;
    const txt = (btn.textContent || "").trim();
    if (/^Sell\s*\d*$/i.test(txt) || /^\+\s*1$/.test(txt)) {
      btn.dataset.mcHiddenAction = "1";
      btn.style.setProperty("display", "none", "important");
    }
  });

  Array.from(document.querySelectorAll("div")).forEach((div) => {
    if (div.id === "mc-stock-ig-rings-bar") return;
    const t = div.textContent || "";
    if (t.includes("All Categories") && t.includes("Battery") && t.includes("Headphones") && div.children.length <= 12) {
      div.style.setProperty("display", "none", "important");
    }
  });

  renderRestockCategoryPills(false);
  decorateInventoryRowsWithSaler();

  const tree = getCategoryTree();
  const stockTable = Array.from(document.querySelectorAll("table")).find((t) => {
    const h = (t.querySelector("thead")?.textContent || t.querySelector("thead")?.innerText || "").toUpperCase();
    return h.includes("STOCK") && h.includes("ALERT");
  });
  if (stockTable && !document.getElementById("mc-stock-ig-rings-bar")) {
    const bar = document.createElement("div");
    bar.id = "mc-stock-ig-rings-bar";
    bar.style.cssText = "padding:0 0 10px 0; margin-bottom:10px; border-bottom:1px solid var(--border-subtle, #e2e8f0);";
    const wrap = stockTable.closest(".table-wrap, .table-responsive, .table-wrapper") || stockTable;
    wrap.parentNode.insertBefore(bar, wrap);
    const partsCats = Object.keys(tree).filter((cat) => !/mobile|phone|folder|display|^other$/i.test(cat));
    bar.innerHTML = `
      <div style="display:flex; gap:6px; overflow-x:auto; scrollbar-width:none; -webkit-overflow-scrolling:touch;">
        <button type="button" class="mc-ig-ring-btn active" onclick="filterStockByCat('ALL', this)">All</button>
        ${partsCats.map((cat) => `
          <button type="button" class="mc-ig-ring-btn" onclick="filterStockByCat('${cat.replace(/'/g, "\\'")}', this)">${cat}</button>`).join("")}
      </div>
      <div id="mc-stock-subtype-holder"></div>`;
  }
}

window.mcNormalizeStockCategoryBucket = function (rawCat) {
  const c = String(rawCat || "").trim().toLowerCase();
  if (!c) return "other";
  if (c.includes("mobile") || c.includes("phone")) return "mobile";
  if (c.includes("folder") || c.includes("display") || c.includes("lcd") || c.includes("screen")) return "folder";
  if (c.includes("panel") || c.includes("body") || c.includes("chrome") || c.includes("middle")) return "body panel";
  if (c.includes("spare") || c.includes("flex") || c.includes("jack") || c.includes("battery") || c.includes("mic") || c.includes("speaker") || c.includes("ringer") || c.includes("camera")) return "spare parts";
  if (c.includes("accessor") || c.includes("cable") || c.includes("charger") || c.includes("headphone") || c.includes("earphone") || c.includes("neckband") || c.includes("airpod") || c.includes("watch") || c.includes("power bank")) return "accessories";
  return c;
};

window.mcActiveStockCatFilter = "ALL";
window.mcActiveStockSubFilter = "";

window.filterStockByCat = function (cat, btnEl) {
  window.mcActiveStockCatFilter = cat || "ALL";
  window.mcActiveStockSubFilter = "";
  document.querySelectorAll("#mc-stock-ig-rings-bar .mc-ig-ring-btn").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");

  if (typeof window.setCategoryFilter === "function" && (cat === "ALL" || cat === "all")) {
    window.setCategoryFilter("all");
  } else if (typeof window.renderTable === "function") {
    window.renderTable();
  }

  const holder = document.getElementById("mc-stock-subtype-holder");
  if (holder) {
    holder.innerHTML = "";
    const tree = getCategoryTree();
    if (cat !== "ALL" && (tree[cat] || []).length > 0) {
      renderSubTypePopoverForCategory(cat, holder, (sub) => {
        window.mcActiveStockSubFilter = sub && sub !== "General" ? sub : "";
        if (typeof window.renderTable === "function") window.renderTable();
      });
    }
  }
};

// =========================================================
// 6. FOLDER FINDER (EDITABLE CARDS, VARIANTS BUY/SELL & DELETE + BOX #)
// =========================================================
function getFolderOverrides() {
  try { return JSON.parse(localStorage.getItem(MC_FOLDER_OVERRIDES_KEY) || "{}"); } catch (e) { return {}; }
}

function saveFolderOverrides(map) {
  const safe = map || {};
  localStorage.setItem(MC_FOLDER_OVERRIDES_KEY, JSON.stringify(safe));
  mcPushShopListMap("folder_overrides", safe);
}

function getDeletedFolderIds() {
  try {
    const arr = JSON.parse(localStorage.getItem(MC_DELETED_FOLDERS_KEY) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function getCustomFolderQualities() {
  try {
    const arr = JSON.parse(localStorage.getItem(MC_CUSTOM_FOLDER_QUALITIES_KEY) || "[]");
    return Array.isArray(arr) ? arr.filter((x) => String(x || "").trim()) : [];
  } catch (e) {
    return [];
  }
}

function saveCustomFolderQuality(name) {
  const clean = String(name || "").trim();
  if (!clean) return clean;
  const custom = getCustomFolderQualities();
  const exists = [...FOLDER_VARIANTS, ...custom].some((q) => q.toLowerCase() === clean.toLowerCase());
  if (!exists) {
    custom.push(clean);
    localStorage.setItem(MC_CUSTOM_FOLDER_QUALITIES_KEY, JSON.stringify(custom));
  }
  return clean;
}

function getAllFolderQualitiesList(card = null) {
  const out = [];
  const seen = new Set();
  const addUnique = (q) => {
    const clean = String(q || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  };
  FOLDER_VARIANTS.forEach(addUnique);
  getCustomFolderQualities().forEach(addUnique);
  if (card && card.variants && typeof card.variants === "object") {
    Object.keys(card.variants).forEach(addUnique);
  }
  return out;
}

function getCardDefaultVariantsMap(card) {
  const existing = (card && card.variants && typeof card.variants === "object") ? card.variants : {};
  const existingLower = {};
  Object.keys(existing).forEach((k) => { existingLower[k.toLowerCase()] = existing[k]; });
  const typeUpper = String(card?.type || "").toUpperCase();
  const out = {};
  getAllFolderQualitiesList(card).forEach((v) => {
    const prev = existing[v] || existingLower[v.toLowerCase()];
    if (prev && typeof prev === "object") {
      out[v] = {
        enabled: !!prev.enabled || Number(prev.buy) > 0 || Number(prev.sell) > 0,
        buy: prev.buy !== "" && prev.buy !== undefined && prev.buy !== null ? Number(prev.buy) : "",
        sell: prev.sell !== "" && prev.sell !== undefined && prev.sell !== null ? Number(prev.sell) : ""
      };
    } else {
      const autoHit = typeUpper.includes(v.toUpperCase());
      out[v] = { enabled: autoHit, buy: "", sell: "" };
    }
  });
  return out;
}

const MC_DELHI_SUPPLIERS_KEY = "mc_delhi_folder_suppliers_v1";

function getDelhiSuppliers() {
  let extra = [];
  try {
    const raw = JSON.parse(localStorage.getItem(MC_DELHI_SUPPLIERS_KEY) || "[]");
    if (Array.isArray(raw)) extra = raw;
  } catch (e) {}
  const out = [];
  const seen = new Set();
  ["Pink Box", "KLP", ...extra].forEach((s) => {
    const clean = String(s || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  });
  return out;
}

function saveDelhiSuppliers(arr) {
  const seen = new Set();
  const cleanList = ["Pink Box", "KLP", ...(Array.isArray(arr) ? arr : [])]
    .map((s) => String(s || "").trim())
    .filter((s) => {
      if (!s) return false;
      const k = s.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 60);
  localStorage.setItem(MC_DELHI_SUPPLIERS_KEY, JSON.stringify(cleanList));
  mcPushShopListArr("delhi_suppliers", cleanList);
  return cleanList;
}

function getAllMergedFolderCards() {
  let custom = [];
  try { custom = JSON.parse(localStorage.getItem(MC_CUSTOM_FOLDER_CARDS_KEY) || "[]"); } catch (e) { custom = []; }
  const deletedSet = new Set(getDeletedFolderIds());
  const overrides = getFolderOverrides();
  const klpBase = Array.isArray(window.MC_KLP_FOLDER_DATABASE) ? window.MC_KLP_FOLDER_DATABASE : [];

  return [...(Array.isArray(custom) ? custom : []), ...FULL_FOLDER_DATABASE, ...klpBase]
    .filter((c) => c && !deletedSet.has(c.id))
    .map((c) => {
      const ov = overrides[c.id];
      const merged = ov ? { ...c, ...ov, exactModels: ov.exactModels || c.exactModels, variants: ov.variants || c.variants } : { ...c };
      merged.supplier = String(merged.supplier || "Pink Box").trim() || "Pink Box";
      return merged;
    });
}

function mcSupplierBadgeColors(sup, dark) {
  const low = String(sup || "pink box").trim().toLowerCase();
  if (low === "pink box") {
    return { activeBg: "#be185d", bg: dark ? "rgba(190,24,93,0.22)" : "#fce7f3", fg: dark ? "#f9a8d4" : "#be185d", border: dark ? "rgba(190,24,93,0.4)" : "#fbcfe8" };
  }
  if (low === "uv") {
    return { activeBg: "#4f46e5", bg: dark ? "rgba(79,70,229,0.24)" : "#e0e7ff", fg: dark ? "#a5b4fc" : "#4338ca", border: dark ? "rgba(99,102,241,0.45)" : "#c7d2fe" };
  }
  if (low === "klp") {
    return { activeBg: "#b45309", bg: dark ? "rgba(217,119,6,0.22)" : "#fef3c7", fg: dark ? "#fcd34d" : "#92400e", border: dark ? "rgba(245,158,11,0.45)" : "#fde68a" };
  }
  return { activeBg: "#0f766e", bg: dark ? "rgba(15,118,110,0.22)" : "#ccfbf1", fg: dark ? "#5eead4" : "#0f766e", border: dark ? "#1f2937" : "#e2e8f0" };
}

function mcPromptAddDelhiShop(onDone) {
  document.getElementById("mc-add-delhi-shop-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const currentList = getDelhiSuppliers();
  const starterSuggestions = ["UV", "KLP"].filter(
    (s) => !currentList.some((x) => x.toLowerCase() === s.toLowerCase())
  );
  const customOnly = currentList.filter((s) => s.toLowerCase() !== "pink box");
  const borderCol = dark ? "#334155" : "#e2e8f0";
  const modal = document.createElement("div");
  modal.id = "mc-add-delhi-shop-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10120; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.68); backdrop-filter:blur(5px); padding:14px;";
  modal.innerHTML = `
    <div style="max-width:390px; width:100%; background:${dark ? "#0f172a" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:18px; padding:18px; border:1px solid ${borderCol}; display:flex; flex-direction:column; gap:11px;">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <h3 style="margin:0; font-size:16px; font-weight:800;">Create / Manage Folder Lists</h3>
        <button type="button" id="mc-ads-close" style="border:1px solid ${borderCol}; width:30px; height:30px; border-radius:8px; background:${dark ? "#1e293b" : "#f8fafc"}; color:inherit; font-weight:800; cursor:pointer;">✕</button>
      </div>
      <div style="font-size:12px; color:${dark ? "#94a3b8" : "#64748b"};">Make your own lists like <strong>Pink Box</strong>, <strong>UV</strong>, <strong>KLP</strong>, or any Delhi shop to organize and compare folder prices.</div>
      ${starterSuggestions.length ? `
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <span style="font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">Quick add:</span>
          ${starterSuggestions.map((s) => `<button type="button" class="mc-ads-quick-btn" data-name="${mcEsc(s)}" style="border:1px dashed #0f766e; background:${dark ? "rgba(15,118,110,0.16)" : "#f0fdfa"}; color:${dark ? "#5eead4" : "#0f766e"}; padding:4px 11px; border-radius:999px; font-size:12px; font-weight:800; cursor:pointer;">+ ${mcEsc(s)}</button>`).join("")}
        </div>` : ""}
      <form id="mc-ads-form" style="display:flex; gap:8px;">
        <input type="text" id="mc-ads-name" placeholder="New list name (e.g. UV, KLP) *" required maxlength="60" style="flex:1; min-width:0; padding:10px 12px; border-radius:10px; border:1.5px solid #0f766e; background:${dark ? "#1e293b" : "#fff"}; color:inherit; font-weight:700; font-size:13.5px;" />
        <button type="submit" style="min-height:42px; padding:0 16px; border:none; border-radius:10px; background:#0f766e; color:#fff; font-weight:800; font-size:13px; cursor:pointer; white-space:nowrap;">+ Add</button>
      </form>
      ${customOnly.length ? `
        <div style="border-top:1px solid ${borderCol}; padding-top:9px;">
          <div style="font-size:11px; font-weight:800; color:${dark ? "#94a3b8" : "#64748b"}; margin-bottom:6px; text-transform:uppercase;">Your Lists (Pink Box is protected)</div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            ${customOnly.map((s) => {
              const col = mcSupplierBadgeColors(s, dark);
              return `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 9px; border-radius:999px; font-size:12px; font-weight:800; background:${col.bg}; color:${col.fg}; border:1px solid ${col.border};">
                ${mcEsc(s)}
                <button type="button" class="mc-ads-del-btn" data-name="${mcEsc(s)}" title="Remove list ${mcEsc(s)}" style="border:none; background:transparent; color:inherit; font-weight:900; cursor:pointer; padding:0 2px; font-size:12px; line-height:1;">✕</button>
              </span>`;
            }).join("")}
          </div>
        </div>` : ""}
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
  document.getElementById("mc-ads-close").onclick = () => modal.remove();
  const addAndFinish = (name) => {
    const clean = String(name || "").trim();
    if (!clean) return;
    const list = getDelhiSuppliers();
    if (!list.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      list.push(clean);
      saveDelhiSuppliers(list);
    }
    modal.remove();
    if (typeof onDone === "function") onDone(clean);
    else renderFolderFinderWorkspace();
    window.mcShowToast?.(`List "${clean}" ready`);
  };
  modal.querySelectorAll(".mc-ads-quick-btn").forEach((btn) => {
    btn.onclick = () => addAndFinish(btn.dataset.name);
  });
  modal.querySelectorAll(".mc-ads-del-btn").forEach((btn) => {
    btn.onclick = () => {
      const target = String(btn.dataset.name || "").trim().toLowerCase();
      if (!target || target === "pink box") return;
      const next = getDelhiSuppliers().filter((s) => s.toLowerCase() !== target);
      saveDelhiSuppliers(next);
      modal.remove();
      renderFolderFinderWorkspace();
      mcPromptAddDelhiShop(onDone);
    };
  });
  setTimeout(() => document.getElementById("mc-ads-name")?.focus(), 40);
  document.getElementById("mc-ads-form").onsubmit = (e) => {
    e.preventDefault();
    addAndFinish(document.getElementById("mc-ads-name").value);
  };
}
window.mcOpenManageSupplierListsModal = mcPromptAddDelhiShop;

function formatVariantPrice(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? `₹${n.toLocaleString("en-IN")}` : "—";
}

function seedSampleFoldersIfNeeded() {
  try {
    localStorage.setItem(MC_DEMO_FOLDERS_SEEDED_KEY, "1");
  } catch (_) {}
}

function renderFolderFinderWorkspace() {
  const container = document.getElementById("mc-folder-finder-view");
  if (!container) return;

  seedSampleFoldersIfNeeded();
  const prevQuery = document.getElementById("mc-ff-search")?.value || "";
  const prevBrand = container.dataset.mcActiveBrand || "All";
  const prevSupplier = container.dataset.mcActiveSupplier || "All Shops";
  let compareMode = container.dataset.mcCompareMode === "1";

  const all = getAllMergedFolderCards();
  const deletedIds = getDeletedFolderIds();
  const knownSuppliers = getDelhiSuppliers();
  // Ensure every supplier appearing on any card is listed in the tabs
  const supplierSet = new Set(knownSuppliers.map((s) => s.toLowerCase()));
  const suppliers = [...knownSuppliers];
  all.forEach((c) => {
    const sup = String(c.supplier || "Pink Box").trim() || "Pink Box";
    if (!supplierSet.has(sup.toLowerCase())) {
      supplierSet.add(sup.toLowerCase());
      suppliers.push(sup);
    }
  });
  const supplierTabs = ["All Shops", ...suppliers];
  const activeInitialSupplier = supplierTabs.includes(prevSupplier) ? prevSupplier : "All Shops";
  const brands = ["All", ...Array.from(new Set(all.map((c) => c.brand).filter(Boolean)))];
  const activeInitialBrand = brands.includes(prevBrand) ? prevBrand : "All";
  const boxes = getFolderBoxes();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;

  const supCounts = {};
  all.forEach((c) => {
    const sup = String(c.supplier || "Pink Box").trim() || "Pink Box";
    supCounts[sup] = (supCounts[sup] || 0) + 1;
  });

  container.innerHTML = `
    <div style="background:var(--card,${dark ? "#111827" : "#fff"}); border-radius:14px; padding:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px;">
        <h2 style="margin:0; font-size:16px; font-weight:800; white-space:nowrap;">Folder Finder <span style="font-size:12px; font-weight:700; opacity:0.6;">(${all.length})</span></h2>
        <div style="display:flex; gap:5px; align-items:center; flex-shrink:0;">
          ${deletedIds.length > 0 ? `<button type="button" onclick="window.mcRestoreDeletedFolders()" title="Restore deleted cards" style="border:1px solid #cbd5e1; padding:6px 8px; border-radius:8px; background:${dark ? "#1e293b" : "#f8fafc"}; color:${dark ? "#cbd5e1" : "#334155"}; font-weight:700; font-size:11.5px; cursor:pointer;">↺ ${deletedIds.length}</button>` : ""}
          <button type="button" id="mc-ff-compare-btn" style="border:1px solid ${compareMode ? "#0f766e" : (dark ? "#334155" : "#cbd5e1")}; padding:6px 10px; border-radius:8px; background:${compareMode ? "#0f766e" : (dark ? "#1e293b" : "#f8fafc")}; color:${compareMode ? "#fff" : (dark ? "#e2e8f0" : "#0f172a")}; font-weight:700; font-size:12px; cursor:pointer; white-space:nowrap;">⇄ Compare</button>
          <button type="button" id="mc-ff-add-sup-card-btn" style="border:none; padding:6.5px 10px; border-radius:8px; background:#0f766e; color:#fff; font-weight:700; font-size:12px; cursor:pointer; white-space:nowrap;">+ Card</button>
        </div>
      </div>

      <div id="mc-ff-supplier-tabs" style="display:flex; gap:5px; overflow-x:auto; padding-bottom:7px; margin-bottom:7px; border-bottom:1px solid ${dark ? "#1f2937" : "#e2e8f0"};">
        ${supplierTabs.map((sup) => {
          const active = sup === activeInitialSupplier;
          const cnt = sup === "All Shops" ? all.length : (supCounts[sup] || 0);
          const col = sup === "All Shops" ? { activeBg: "#0f766e" } : mcSupplierBadgeColors(sup, dark);
          const label = sup === "All Shops" ? "All" : sup;
          return `<button type="button" class="mc-ff-sup-btn" data-supplier="${mcEsc(sup)}"
            style="border:1px solid ${active ? col.activeBg : (dark ? "#334155" : "#cbd5e1")}; padding:5px 10px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer; white-space:nowrap;
            background:${active ? col.activeBg : (dark ? "#1e293b" : "#fff")}; color:${active ? "#fff" : (dark ? "#e2e8f0" : "#334155")};">${mcEsc(label)} <span style="opacity:0.78; font-weight:700;">${cnt}</span></button>`;
        }).join("")}
        <button type="button" id="mc-ff-add-delhi-shop"
          style="border:1px dashed #0f766e; padding:5px 10px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer; white-space:nowrap; background:${dark ? "rgba(15,118,110,0.14)" : "#f0fdfa"}; color:${dark ? "#5eead4" : "#0f766e"};">+ List</button>
      </div>

      ${activeInitialSupplier.toLowerCase() === "klp" && window.MC_KLP_LIST_META ? `
        <div style="margin-bottom:7px; padding:6px 9px; border-radius:9px; font-size:11px; font-weight:700; line-height:1.35; background:${dark ? "rgba(217,119,6,0.16)" : "#fffbeb"}; color:${dark ? "#fcd34d" : "#92400e"}; border:1px solid ${dark ? "rgba(245,158,11,0.35)" : "#fde68a"};">
          KLP (${mcEsc(window.MC_KLP_LIST_META.date)}) · MO: <a href="tel:${mcEsc(window.MC_KLP_LIST_META.phone)}" style="color:inherit; text-decoration:underline;">${mcEsc(window.MC_KLP_LIST_META.phone)}</a> · ${mcEsc(window.MC_KLP_LIST_META.note)}
        </div>` : ""}

      <input type="search" id="mc-ff-search" value="${mcEsc(prevQuery)}" placeholder="Search model (e.g. M31, Y20, A15, iPhone 14)..."
        style="width:100%; padding:9px 12px; border-radius:9px; border:1px solid ${dark ? "#334155" : "#cbd5e1"}; margin-bottom:7px; font-weight:600; font-size:13px; background:${dark ? "#0f172a" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"};" />
      <div id="mc-ff-brand-pills" style="display:flex; gap:5px; overflow-x:auto; padding-bottom:6px; margin-bottom:8px;">
        ${brands.map((b) => {
          const active = b === activeInitialBrand;
          return `
          <button type="button" class="mc-ff-brand-btn" data-brand="${mcEsc(b)}"
            style="border:1px solid ${active ? "#0f766e" : (dark ? "#334155" : "#cbd5e1")}; padding:4.5px 10px; border-radius:7px; font-size:11.5px; font-weight:700; cursor:pointer; white-space:nowrap;
            background:${active ? "#0f766e" : (dark ? "#1e293b" : "#fff")}; color:${active ? "#fff" : (dark ? "#e2e8f0" : "#334155")};">${mcEsc(b)}</button>`;
        }).join("")}
      </div>
      <div id="mc-ff-grid" style="display:grid; grid-template-columns:repeat(auto-fill,minmax(265px,1fr)); gap:8px;"></div>
    </div>
  `;

  let activeBrand = activeInitialBrand;
  let activeSupplier = activeInitialSupplier;
  let renderLimit = 80;

  const paint = () => {
    container.dataset.mcActiveBrand = activeBrand;
    container.dataset.mcActiveSupplier = activeSupplier;
    container.dataset.mcCompareMode = compareMode ? "1" : "0";
    const rawQuery = (document.getElementById("mc-ff-search").value || "").trim();
    const query = rawQuery.toLowerCase();
    const boxQuery =
      typeof window.mcParseBoxQuery === "function"
        ? window.mcParseBoxQuery(rawQuery)
        : { isBoxExplicit: false, isPlainNum: false, boxVal: "" };
    const hi = (txt, q) =>
      typeof window.mcHighlightMatch === "function" ? window.mcHighlightMatch(txt, q) : mcEsc(txt);

    const list = all.filter((c) => {
      const sup = String(c.supplier || "Pink Box").trim() || "Pink Box";
      const supOk = compareMode || activeSupplier === "All Shops" || sup.toLowerCase() === activeSupplier.toLowerCase();
      const boxRaw = String(boxes[c.id] || "").trim();
      const boxStr = boxRaw.toLowerCase();
      const cardQualities = getAllFolderQualitiesList(c);
      const vMap = getCardDefaultVariantsMap(c);
      const variantBoxes = cardQualities.map((v) => String(vMap[v]?.box || "").trim().toLowerCase()).filter(Boolean);
      const brandOk = activeBrand === "All" || c.brand === activeBrand;
      const activeVariantNames = cardQualities
        .filter((v) => vMap[v]?.enabled || Number(vMap[v]?.buy) > 0 || Number(vMap[v]?.sell) > 0)
        .map((v) => v.toLowerCase())
        .join(" ");
      let textOk = !query;
      if (query) {
        if (boxQuery.isBoxExplicit) {
          textOk = boxStr === boxQuery.boxVal || variantBoxes.includes(boxQuery.boxVal);
        } else {
          const hay = [
            c.title || "",
            c.brand || "",
            sup,
            boxStr ? `box #${boxStr} box ${boxStr}` : "",
            variantBoxes.map((vb) => `box #${vb} ${vb}`).join(" "),
            c.type || "",
            activeVariantNames,
            (c.exactModels || []).join(" ")
          ].join(" ");
          textOk = typeof window.mcSearchMatchesQuery === "function"
            ? window.mcSearchMatchesQuery(hay, rawQuery)
            : hay.toLowerCase().includes(query);
        }
      }
      return supOk && brandOk && textOk;
    });

    const gridEl = document.getElementById("mc-ff-grid");
    if (compareMode) {
      gridEl.style.display = "block";
      const rows = [];
      const bestBuyByKey = new Map();
      const cmpLimit = query || activeBrand !== "All" ? 400 : 120;
      list.forEach((c) => {
        const sup = String(c.supplier || "Pink Box").trim() || "Pink Box";
        const cardQualities = getAllFolderQualitiesList(c);
        const vMap = getCardDefaultVariantsMap(c);
        const configured = cardQualities.filter((v) => vMap[v] && (vMap[v].enabled || Number(vMap[v].buy) > 0 || Number(vMap[v].sell) > 0));
        const modelKey = String(c.title || "").trim().toLowerCase().replace(/\s+/g, " ");
        if (configured.length === 0) {
          rows.push({ id: c.id, title: c.title, brand: c.brand || "", supplier: sup, quality: c.type || "—", buy: 0, sell: 0, box: boxes[c.id] || "", modelKey });
        } else {
          configured.forEach((q) => {
            const en = vMap[q] || {};
            const buyNum = Number(en.buy) > 0 ? Number(en.buy) : 0;
            const compKey = `${modelKey}__${q.toLowerCase()}`;
            if (buyNum > 0 && (!bestBuyByKey.has(compKey) || buyNum < bestBuyByKey.get(compKey))) {
              bestBuyByKey.set(compKey, buyNum);
            }
            rows.push({ id: c.id, title: c.title, brand: c.brand || "", supplier: sup, quality: q, buy: buyNum, sell: Number(en.sell) > 0 ? Number(en.sell) : 0, box: en.box || boxes[c.id] || "", modelKey, compKey });
          });
        }
      });
      rows.sort((a, b) => a.modelKey.localeCompare(b.modelKey) || a.quality.localeCompare(b.quality) || (a.buy || 999999) - (b.buy || 999999));
      const shownRows = rows.slice(0, cmpLimit);

      gridEl.innerHTML = shownRows.length ? `
        <div style="overflow-x:auto; border:1px solid ${dark ? "#1f2937" : "#e2e8f0"}; border-radius:10px;">
          <table style="width:100%; border-collapse:collapse; font-size:12px;">
            <thead>
              <tr style="background:${dark ? "#1e293b" : "#f8fafc"}; color:${dark ? "#cbd5e1" : "#334155"}; text-align:left;">
                <th style="padding:7px 8px; border-bottom:1px solid ${dark ? "#334155" : "#e2e8f0"};">Model</th>
                <th style="padding:7px 8px; border-bottom:1px solid ${dark ? "#334155" : "#e2e8f0"};">List</th>
                <th style="padding:7px 8px; border-bottom:1px solid ${dark ? "#334155" : "#e2e8f0"};">Quality</th>
                <th style="padding:7px 8px; border-bottom:1px solid ${dark ? "#334155" : "#e2e8f0"};">Buy ₹</th>
                <th style="padding:7px 8px; border-bottom:1px solid ${dark ? "#334155" : "#e2e8f0"};">Sell ₹</th>
                <th style="padding:7px 8px; border-bottom:1px solid ${dark ? "#334155" : "#e2e8f0"};">Edit</th>
              </tr>
            </thead>
            <tbody>
              ${shownRows.map((r) => {
                const isBest = r.buy > 0 && r.compKey && bestBuyByKey.get(r.compKey) === r.buy && list.some((x) => String(x.title || "").trim().toLowerCase().replace(/\s+/g, " ") === r.modelKey && String(x.supplier || "Pink Box").toLowerCase() !== r.supplier.toLowerCase());
                const col = mcSupplierBadgeColors(r.supplier, dark);
                return `
                  <tr style="border-bottom:1px solid ${dark ? "#1f2937" : "#f1f5f9"}; background:${isBest ? (dark ? "rgba(16,185,129,0.12)" : "#ecfdf5") : "transparent"};">
                    <td style="padding:6px 8px; font-weight:700;">${hi(r.title, boxQuery.isBoxExplicit ? "" : rawQuery)}${r.brand ? ` <span style="font-size:10px; opacity:0.6;">(${mcEsc(r.brand)})</span>` : ""}</td>
                    <td style="padding:6px 8px;"><span style="padding:1.5px 7px; border-radius:999px; font-size:10.5px; font-weight:800; background:${col.bg}; color:${col.fg};">${mcEsc(r.supplier)}</span></td>
                    <td style="padding:6px 8px; font-weight:700;">${mcEsc(r.quality)}</td>
                    <td style="padding:6px 8px; font-weight:800; color:${isBest ? "#059669" : "#b45309"}; font-variant-numeric:tabular-nums;" class="mc-cost-sensitive">${r.buy > 0 ? formatVariantPrice(r.buy) : "—"}${isBest ? " ★" : ""}</td>
                    <td style="padding:6px 8px; font-weight:800; color:#059669; font-variant-numeric:tabular-nums;">${r.sell > 0 ? formatVariantPrice(r.sell) : "—"}</td>
                    <td style="padding:6px 8px;"><button type="button" onclick="window.mcEditFolderCard('${mcEsc(r.id)}')" style="border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#f8fafc"}; color:inherit; padding:3px 7px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;">Edit</button></td>
                  </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
        ${rows.length > cmpLimit ? `<div style="text-align:center; font-size:11.5px; color:${dark ? "#94a3b8" : "#64748b"}; margin-top:7px;">Showing first ${cmpLimit} of ${rows.length} rows — search a model to narrow down.</div>` : ""}` : `<div style="text-align:center; padding:18px; font-weight:700; color:#64748b;">No matching folders to compare.</div>`;
      return;
    }

    gridEl.style.display = "grid";
    const visibleList = query ? list.slice(0, Math.max(renderLimit, 150)) : list.slice(0, renderLimit);
    const remainingCount = list.length - visibleList.length;

    gridEl.innerHTML = visibleList.length ? visibleList.map((c) => {
      const sup = String(c.supplier || "Pink Box").trim() || "Pink Box";
      const supCol = mcSupplierBadgeColors(sup, dark);
      const cardQualities = getAllFolderQualitiesList(c);
      const vMap = getCardDefaultVariantsMap(c);
      const configuredVariants = cardQualities.filter((v) => {
        const entry = vMap[v];
        return entry && (entry.enabled || Number(entry.buy) > 0 || Number(entry.sell) > 0);
      });
      const effectiveBox = String(boxes[c.id] || "").trim();
      const boxHit = Boolean(effectiveBox && (boxQuery.isBoxExplicit || boxQuery.isPlainNum) && effectiveBox.toLowerCase() === boxQuery.boxVal);
      const rawModelsStr = (c.exactModels || []).join(", ");
      const showModelsLine = rawModelsStr && rawModelsStr.toLowerCase().replace(/\s+/g, "") !== String(c.title || "").toLowerCase().replace(/\s+/g, "");
      const modelHiQ = boxQuery.isBoxExplicit ? "" : rawQuery;

      const variantsBlockHtml = configuredVariants.length > 0 ? `
        <div style="margin-top:6px; padding:6px 8px; border-radius:8px; background:${dark ? "#0f172a" : "#f8fafc"}; border:1px solid ${dark ? "#1f2937" : "#e2e8f0"}; display:flex; flex-direction:column; gap:3px;">
          ${configuredVariants.map((v) => {
            const entry = vMap[v];
            const qBox = String(entry.box || "").trim();
            const qBoxHit = Boolean(qBox && (boxQuery.isBoxExplicit || boxQuery.isPlainNum) && qBox.toLowerCase() === boxQuery.boxVal);
            return `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:11.5px; font-weight:700; font-variant-numeric:tabular-nums;">
                <span style="display:inline-flex; align-items:center; gap:4px; min-width:0;">
                  <span style="padding:1.5px 6px; border-radius:5px; font-size:10px; font-weight:800; background:${dark ? "rgba(15,118,110,0.2)" : "#f0fdfa"}; color:${dark ? "#5eead4" : "#0f766e"};">${mcEsc(v)}</span>
                  ${qBox ? `<span class="mc-box-highlight mc-box-highlight-sm${qBoxHit ? " mc-box-hit" : ""}">Box #${mcEsc(qBox)}</span>` : ""}
                </span>
                <span style="color:${dark ? "#e2e8f0" : "#0f172a"}; white-space:nowrap;">
                  <span class="mc-cost-sensitive" style="color:#b45309;">B: ${formatVariantPrice(entry.buy)}</span>
                  <span style="opacity:0.4; margin:0 2px;">|</span>
                  <span style="color:#059669;">S: ${formatVariantPrice(entry.sell)}</span>
                </span>
              </div>`;
          }).join("")}
        </div>` : "";

      const isSearchMatch = Boolean(modelHiQ && !boxQuery.isBoxExplicit);
      return `
      <div style="padding:10px 11px; border-radius:11px; background:${dark ? "#111827" : "#ffffff"}; border:${isSearchMatch ? "1.5px solid #f59e0b" : `1px solid ${supCol.border}`}; ${isSearchMatch ? "box-shadow:0 0 0 2px rgba(245,158,11,0.18);" : ""}">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:6px;">
          <div style="display:flex; flex-direction:column; gap:2px; min-width:0;">
            <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
              <strong style="font-size:13.5px; word-break:break-word; color:${dark ? "#f8fafc" : "#0f172a"};">${hi(c.title, modelHiQ)}</strong>
              <span style="padding:1px 6px; border-radius:999px; font-size:9.5px; font-weight:800; background:${supCol.bg}; color:${supCol.fg};">${mcEsc(sup)}</span>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center; font-size:10.5px; color:${dark ? "#94a3b8" : "#64748b"}; font-weight:600;">
              ${c.brand ? `<span>${hi(c.brand, modelHiQ)}</span>` : ""}
              ${c.type ? `<span>· ${mcEsc(c.type)}</span>` : ""}
              ${effectiveBox ? `<span class="mc-box-highlight mc-box-highlight-sm${boxHit ? " mc-box-hit" : ""}">Box #${mcEsc(effectiveBox)}</span>` : ""}
            </div>
          </div>
          <div style="display:flex; gap:3px; align-items:center; flex-shrink:0;">
            <button type="button" onclick="window.mcEditFolderCard('${mcEsc(c.id)}')" title="Edit Folder"
              style="border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#f8fafc"}; color:${dark ? "#e2e8f0" : "#334155"}; padding:3.5px 7px; border-radius:6px; font-size:10.5px; font-weight:700; cursor:pointer; white-space:nowrap;">Edit</button>
            <button type="button" class="delete-btn" onclick="window.mcDeleteFolderCard('${mcEsc(c.id)}')" title="Delete Folder Card"
              style="border:1px solid ${dark ? "rgba(248,113,113,0.35)" : "#fecaca"}; background:${dark ? "rgba(220,38,38,0.18)" : "#fee2e2"}; color:${dark ? "#fca5a5" : "#dc2626"}; padding:3.5px 6px; border-radius:6px; font-size:10.5px; font-weight:700; cursor:pointer;">✕</button>
          </div>
        </div>
        ${showModelsLine ? `<div style="margin-top:4px; font-size:11.5px; font-weight:500; color:${dark ? "#cbd5e1" : "#475569"}; line-height:1.35;">${hi(rawModelsStr, modelHiQ)}</div>` : ""}
        ${variantsBlockHtml}
      </div>`;
    }).join("") + (remainingCount > 0 ? `<button type="button" id="mc-ff-load-more" style="grid-column:1/-1; padding:10px; border-radius:10px; border:1px dashed ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#f8fafc"}; color:${dark ? "#5eead4" : "#0f766e"}; font-weight:800; font-size:12.5px; cursor:pointer;">Show more (${remainingCount} left)</button>` : "") : `<div style="grid-column:1/-1; text-align:center; padding:18px; font-weight:700; color:#64748b;">No matching folder found.</div>`;

    document.getElementById("mc-ff-load-more")?.addEventListener("click", () => {
      renderLimit += 100;
      paint();
    });
  };
  paint();
  document.getElementById("mc-ff-search").addEventListener("input", paint);
  document.getElementById("mc-ff-compare-btn").onclick = () => {
    compareMode = !compareMode;
    container.dataset.mcCompareMode = compareMode ? "1" : "0";
    renderFolderFinderWorkspace();
  };
  document.getElementById("mc-ff-add-delhi-shop").onclick = () => {
    mcPromptAddDelhiShop((newShop) => {
      container.dataset.mcActiveSupplier = newShop;
      renderFolderFinderWorkspace();
    });
  };
  document.getElementById("mc-ff-add-sup-card-btn").onclick = () => {
    const defSup = activeSupplier && activeSupplier !== "All Shops" ? activeSupplier : "Pink Box";
    window.mcAddCustomFolderCard(defSup);
  };
  container.querySelectorAll(".mc-ff-sup-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSupplier = btn.dataset.supplier;
      compareMode = false;
      container.dataset.mcActiveSupplier = activeSupplier;
      container.dataset.mcCompareMode = "0";
      renderFolderFinderWorkspace();
    });
  });
  container.querySelectorAll(".mc-ff-brand-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeBrand = btn.dataset.brand;
      container.querySelectorAll(".mc-ff-brand-btn").forEach((b) => {
        const active = b.dataset.brand === activeBrand;
        b.style.background = active ? "#0f766e" : (dark ? "#1e293b" : "#fff");
        b.style.color = active ? "#fff" : (dark ? "#e2e8f0" : "#334155");
        b.style.borderColor = active ? "#0f766e" : (dark ? "#334155" : "#cbd5e1");
      });
      paint();
    });
  });
}
window.mcQuickAddFolderQuality = function (folderId) {
  const card = getAllMergedFolderCards().find((c) => c.id === folderId);
  if (!card) return;
  const old = document.getElementById("mc-quick-quality-modal");
  if (old) old.remove();

  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const qualities = getAllFolderQualitiesList(card);
  const vMap = getCardDefaultVariantsMap(card);
  const initialQ = qualities.includes("DD") ? "DD" : (qualities[0] || "DD");

  const modal = document.createElement("div");
  modal.id = "mc-quick-quality-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10085; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px;";
  modal.innerHTML = `
    <div style="max-width:420px; width:100%; background:${dark ? "#0f172a" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:24px; padding:18px 20px; border:1px solid ${dark ? "rgba(148,163,184,0.24)" : "rgba(15,23,42,0.08)"}; box-shadow:0 24px 60px rgba(0,0,0,0.35);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <div>
          <h3 style="margin:0; font-size:16px; font-weight:900; color:${dark ? "#34d399" : "#059669"};">💎 Add / Update Quality</h3>
          <div style="font-size:11.5px; font-weight:700; opacity:0.78; margin-top:2px;">${mcEsc(card.title)}</div>
        </div>
        <button type="button" onclick="document.getElementById('mc-quick-quality-modal').remove()" style="border:none; width:30px; height:30px; border-radius:50%; background:${dark ? "#1e293b" : "#f1f5f9"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:900; cursor:pointer;">✕</button>
      </div>

      <div style="font-size:11px; font-weight:800; opacity:0.8; margin-bottom:6px;">Tap Quality or Type New:</div>
      <div id="qq-pills-row" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
        ${qualities.map((q) => {
          const active = q === initialQ;
          return `
            <button type="button" class="qq-pill-btn" data-quality="${mcEsc(q)}"
              style="border:1px solid ${active ? "transparent" : (dark ? "rgba(148,163,184,0.3)" : "#cbd5e1")}; padding:5px 11px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer;
              background:${active ? "#0f766e" : (dark ? "#1e293b" : "#f8fafc")}; color:${active ? "#fff" : (dark ? "#e2e8f0" : "#0f172a")};">
              ${mcEsc(q)}
            </button>`;
        }).join("")}
      </div>

      <label style="display:block; font-size:11px; font-weight:800; opacity:0.8; margin-bottom:4px;">Quality Name</label>
      <input type="text" id="qq-name-input" value="${mcEsc(initialQ)}" placeholder="e.g. DD, GX, OLED, OG, Diamond"
        style="width:100%; padding:9px 12px; border-radius:11px; border:1.5px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:800; font-size:13px; margin-bottom:10px;" />

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:14px;">
        <div>
          <label style="display:block; font-size:11px; font-weight:800; opacity:0.8; margin-bottom:4px;">Buy Price ₹ (Optional)</label>
          <input type="number" min="0" id="qq-buy-input" value="${vMap[initialQ]?.buy !== "" && vMap[initialQ]?.buy !== undefined ? mcEsc(vMap[initialQ].buy) : ""}" placeholder="Buy ₹"
            style="width:100%; padding:9px 11px; border-radius:11px; border:1.5px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:800;" />
        </div>
        <div>
          <label style="display:block; font-size:11px; font-weight:800; opacity:0.8; margin-bottom:4px;">Sell Price ₹ (Optional)</label>
          <input type="number" min="0" id="qq-sell-input" value="${vMap[initialQ]?.sell !== "" && vMap[initialQ]?.sell !== undefined ? mcEsc(vMap[initialQ].sell) : ""}" placeholder="Sell ₹"
            style="width:100%; padding:9px 11px; border-radius:11px; border:1.5px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:800;" />
        </div>
      </div>

      <button type="button" id="qq-save-btn"
        style="width:100%; padding:11px; border-radius:12px; border:none; background:linear-gradient(135deg,#10b981,#059669); color:#fff; font-weight:900; font-size:13.5px; cursor:pointer;">
        💾 Save Quality to Folder
      </button>
    </div>
  `;
  document.body.appendChild(modal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });

  modal.querySelectorAll(".qq-pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = btn.dataset.quality || "";
      document.getElementById("qq-name-input").value = q;
      const prev = vMap[q] || { buy: "", sell: "" };
      document.getElementById("qq-buy-input").value = prev.buy !== "" && prev.buy !== undefined ? prev.buy : "";
      document.getElementById("qq-sell-input").value = prev.sell !== "" && prev.sell !== undefined ? prev.sell : "";
      modal.querySelectorAll(".qq-pill-btn").forEach((b) => {
        const active = b.dataset.quality === q;
        b.style.background = active ? "#0f766e" : (dark ? "#1e293b" : "#f8fafc");
        b.style.color = active ? "#fff" : (dark ? "#e2e8f0" : "#0f172a");
        b.style.borderColor = active ? "transparent" : (dark ? "rgba(148,163,184,0.3)" : "#cbd5e1");
      });
    });
  });

  document.getElementById("qq-save-btn").onclick = () => {
    const qRaw = document.getElementById("qq-name-input").value.trim();
    if (!qRaw) return;
    const qName = saveCustomFolderQuality(qRaw);
    const buyRaw = document.getElementById("qq-buy-input").value.trim();
    const sellRaw = document.getElementById("qq-sell-input").value.trim();
    const buyNum = buyRaw !== "" ? Math.max(0, Number(buyRaw) || 0) : "";
    const sellNum = sellRaw !== "" ? Math.max(0, Number(sellRaw) || 0) : "";

    const updatedVariants = { ...vMap };
    updatedVariants[qName] = { enabled: true, buy: buyNum, sell: sellNum };

    const enabledList = getAllFolderQualitiesList({ variants: updatedVariants })
      .filter((k) => updatedVariants[k]?.enabled)
      .map((k) => k.toUpperCase());
    const newType = enabledList.length > 0 ? enabledList.join("/") : (card.type || "");

    const overrides = getFolderOverrides();
    overrides[folderId] = {
      title: card.title,
      brand: card.brand,
      type: newType,
      exactModels: card.exactModels || [],
      variants: updatedVariants
    };
    saveFolderOverrides(overrides);

    try {
      const custom = JSON.parse(localStorage.getItem(MC_CUSTOM_FOLDER_CARDS_KEY) || "[]");
      const idx = custom.findIndex((x) => x.id === folderId);
      if (idx >= 0) {
        custom[idx] = { ...custom[idx], type: newType, variants: updatedVariants };
        localStorage.setItem(MC_CUSTOM_FOLDER_CARDS_KEY, JSON.stringify(custom));
      }
    } catch (e) {}

    modal.remove();
    renderFolderFinderWorkspace();
  };
};

const MC_FIXED_BRAND_PRESETS = [
  "Samsung",
  "Vivo",
  "Oppo",
  "Realme",
  "Mi/Redmi",
  "OnePlus",
  "iPhone",
  "Poco",
  "Motorola",
  "Infinix/Tecno"
];

function mcDeriveCommaModelsFromFolderName(raw) {
  const txt = String(raw || "").trim();
  if (!txt) return "";
  if (/[\/|,;+]/.test(txt)) {
    return txt
      .split(/[\/|,;+]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(", ");
  }
  return txt.replace(/\b(folder|display|combo|lcd|incell|oled|gx|dd|og)\b/gi, "").replace(/\s+/g, " ").trim();
}

window.mcGetAllFolderFinderCards = function () {
  const all = getAllMergedFolderCards();
  const boxes = getFolderBoxes();
  return all.map((c) => {
    const vMap = getCardDefaultVariantsMap(c);
    const qualities = getAllFolderQualitiesList(c);
    const enabled = qualities.filter((q) => vMap[q] && (vMap[q].enabled || Number(vMap[q].buy) > 0 || Number(vMap[q].sell) > 0));
    const first = enabled.length ? vMap[enabled[0]] : null;
    return {
      ...c,
      box: boxes[c.id] || "",
      defaultBuy: first && Number(first.buy) > 0 ? Number(first.buy) : 0,
      defaultSell: first && Number(first.sell) > 0 ? Number(first.sell) : 0
    };
  });
};

window.mcAddFolderCardToStock = function (folderId) {
  const card = getAllMergedFolderCards().find((c) => c.id === folderId);
  if (!card) return;
  document.getElementById("mc-finder-addstock-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const boxes = getFolderBoxes();
  const vMap = getCardDefaultVariantsMap(card);
  const qualities = getAllFolderQualitiesList(card);
  const enabledQuals = qualities.filter((q) => vMap[q]?.enabled || Number(vMap[q]?.buy) > 0 || Number(vMap[q]?.sell) > 0);
  const opts = enabledQuals.length ? enabledQuals : qualities;
  const firstQ = opts[0] || "Incell";
  const firstEntry = vMap[firstQ] || { buy: "", sell: "", box: "" };

  const modal = document.createElement("div");
  modal.id = "mc-finder-addstock-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10095; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.7); backdrop-filter:blur(5px); padding:14px;";
  modal.innerHTML = `
    <div style="max-width:420px; width:100%; background:${dark ? "#0f172a" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:20px; padding:18px; border:1px solid ${dark ? "#334155" : "#e2e8f0"};">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:12px;">
        <div>
          <h3 style="margin:0; font-size:16px; font-weight:800;">Add to Shop Stock</h3>
          <div style="font-size:12px; color:${dark ? "#94a3b8" : "#64748b"}; margin-top:2px;">${mcEsc(card.title)}</div>
        </div>
        <button type="button" id="mc-fas-close" style="border:1px solid ${dark ? "#334155" : "#e2e8f0"}; width:32px; height:32px; border-radius:9px; background:${dark ? "#1e293b" : "#f8fafc"}; color:inherit; font-weight:800; cursor:pointer;">✕</button>
      </div>

      <form id="mc-fas-form" style="display:flex; flex-direction:column; gap:10px;">
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">Quality</label>
          <select id="mc-fas-qual" style="width:100%; padding:10px; border-radius:10px; border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:inherit; font-weight:700;">
            ${opts.map((q) => `<option value="${mcEsc(q)}">${mcEsc(q)}</option>`).join("")}
          </select>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">Qty *</label>
            <input type="number" id="mc-fas-qty" min="1" value="1" required style="width:100%; padding:10px; border-radius:10px; border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:inherit; font-weight:700;" />
          </div>
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">Box #</label>
            <input type="text" id="mc-fas-box" value="${mcEsc(firstEntry.box || boxes[card.id] || "")}" placeholder="e.g. 4" style="width:100%; padding:10px; border-radius:10px; border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:inherit; font-weight:700;" />
          </div>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">Buy ₹</label>
            <input type="number" id="mc-fas-buy" min="0" value="${firstEntry.buy !== "" && firstEntry.buy !== undefined ? mcEsc(firstEntry.buy) : ""}" placeholder="0" style="width:100%; padding:10px; border-radius:10px; border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:inherit; font-weight:700;" />
          </div>
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">Sell ₹</label>
            <input type="number" id="mc-fas-sell" min="0" value="${firstEntry.sell !== "" && firstEntry.sell !== undefined ? mcEsc(firstEntry.sell) : ""}" placeholder="0" style="width:100%; padding:10px; border-radius:10px; border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:inherit; font-weight:700;" />
          </div>
        </div>
        <button type="submit" style="min-height:44px; border-radius:11px; border:none; background:#0f766e; color:#fff; font-weight:800; font-size:13.5px; cursor:pointer;">Save to Shop Stock</button>
      </form>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
  document.getElementById("mc-fas-close").onclick = () => modal.remove();

  const qualSel = document.getElementById("mc-fas-qual");
  qualSel.onchange = () => {
    const q = qualSel.value;
    const en = vMap[q] || {};
    document.getElementById("mc-fas-buy").value = en.buy !== "" && en.buy !== undefined ? en.buy : "";
    document.getElementById("mc-fas-sell").value = en.sell !== "" && en.sell !== undefined ? en.sell : "";
    document.getElementById("mc-fas-box").value = en.box || boxes[card.id] || "";
  };

  document.getElementById("mc-fas-form").onsubmit = async (e) => {
    e.preventDefault();
    const qual = qualSel.value.trim();
    const qty = Math.max(1, Number(document.getElementById("mc-fas-qty").value) || 1);
    const boxVal = document.getElementById("mc-fas-box").value.trim();
    const buyVal = Math.max(0, Number(document.getElementById("mc-fas-buy").value) || 0);
    const sellVal = Math.max(0, Number(document.getElementById("mc-fas-sell").value) || 0);

    const itemName = `${card.title} (${qual})`.trim();
    const compatStr = (card.exactModels || []).join(", ") || card.title;

    // Save quality price + separate Box # back to Finder card
    const updatedVariants = { ...vMap };
    updatedVariants[qual] = { enabled: true, buy: buyVal || "", sell: sellVal || "", box: boxVal };
    const overrides = getFolderOverrides();
    overrides[folderId] = {
      title: card.title,
      brand: card.brand,
      type: card.type,
      exactModels: card.exactModels || [],
      variants: updatedVariants
    };
    saveFolderOverrides(overrides);

    if (typeof window.db !== "undefined" && window.db) {
      const invList = Array.isArray(window.inventory) ? window.inventory : [];
      const normBox = String(boxVal || "").trim().toLowerCase();
      const existing = invList.find((it) => {
        const sameName = String(it.name || "").trim().toLowerCase() === itemName.toLowerCase();
        const sameBox = String(it.box_serial || "").trim().toLowerCase() === normBox;
        return sameName && sameBox;
      });
      if (existing) {
        const nextStock = Number(existing.stock || 0) + qty;
        const { error: upErr } = await window.db.from("products").update({
          stock: nextStock,
          buy_price: buyVal || Number(existing.buy_price || 0),
          sell_price: sellVal || Number(existing.sell_price || 0),
          box_serial: boxVal || existing.box_serial || null,
          compatible_models: compatStr
        }).eq("id", existing.id);
        if (upErr) throw upErr;
      } else {
        const { error: insErr } = await window.db.from("products").insert([{
          name: itemName,
          category: "Folder",
          box_serial: boxVal || null,
          compatible_models: compatStr,
          stock: qty,
          min_limit: 2,
          buy_price: buyVal,
          sell_price: sellVal
        }]);
        if (insErr) throw insErr;
      }
      if (typeof window.mcSaveItemMeta === "function") {
        window.mcSaveItemMeta(existing?.id || null, itemName, { company: card.brand || "" });
      }
      if (typeof window.loadInventory === "function") await window.loadInventory();
    }

    if (typeof window.mcShowToast === "function") window.mcShowToast(`Added ${qty} pcs to folder stock`);
    modal.remove();
    renderFolderFinderWorkspace();
  };
};

function buildVariantEditRowHtml(v, entry, prefix, dark) {
  const checked = Boolean(entry?.enabled);
  return `
    <div class="${prefix}-var-row" data-variant="${mcEsc(v)}" style="padding:7px 8px; border-radius:10px; border:1px solid ${checked ? "rgba(15,118,110,0.35)" : "transparent"}; background:${checked ? (dark ? "rgba(15,118,110,0.12)" : "#f0fdfa") : "transparent"};">
      <label style="display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:12.5px; font-weight:800; cursor:pointer;">
        <span style="display:flex; align-items:center; gap:7px;">
          <input type="checkbox" class="${prefix}-var-check" data-variant="${mcEsc(v)}" ${checked ? "checked" : ""} style="width:16px; height:16px; accent-color:#0f766e;" />
          <span>${mcEsc(v)}</span>
        </span>
        <span class="${prefix}-var-hint" style="font-size:11px; color:${dark ? "#94a3b8" : "#64748b"}; font-weight:600;">${checked ? "Enter prices & Box #" : "Tap to select"}</span>
      </label>
      <div class="${prefix}-var-fields" style="display:${checked ? "grid" : "none"}; grid-template-columns:1fr 1fr 0.85fr; gap:6px; margin-top:7px;">
        <input type="number" min="0" class="${prefix}-var-buy" data-variant="${mcEsc(v)}" value="${entry?.buy !== "" && entry?.buy !== undefined ? mcEsc(entry.buy) : ""}" placeholder="Buy ₹"
          style="width:100%; padding:7px 8px; border-radius:9px; border:1px solid ${dark ? "#475569" : "#cbd5e1"}; background:${dark ? "#0f172a" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-size:12px; font-weight:700;" />
        <input type="number" min="0" class="${prefix}-var-sell" data-variant="${mcEsc(v)}" value="${entry?.sell !== "" && entry?.sell !== undefined ? mcEsc(entry.sell) : ""}" placeholder="Sell ₹"
          style="width:100%; padding:7px 8px; border-radius:9px; border:1px solid ${dark ? "#475569" : "#cbd5e1"}; background:${dark ? "#0f172a" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-size:12px; font-weight:700;" />
        <input type="text" class="${prefix}-var-box" data-variant="${mcEsc(v)}" value="${mcEsc(entry?.box || "")}" placeholder="Box #"
          style="width:100%; padding:7px 8px; border-radius:9px; border:1px solid ${dark ? "#475569" : "#cbd5e1"}; background:${dark ? "#0f172a" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-size:12px; font-weight:700;" />
      </div>
    </div>`;
}

window.mcEditFolderCard = function (folderId) {
  const card = getAllMergedFolderCards().find((c) => c.id === folderId);
  if (!card) return;
  const old = document.getElementById("mc-edit-folder-modal");
  if (old) old.remove();

  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const boxes = getFolderBoxes();
  const cardQualities = getAllFolderQualitiesList(card);
  const vMap = getCardDefaultVariantsMap(card);

  const modal = document.createElement("div");
  modal.id = "mc-edit-folder-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10082; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px;";
  modal.innerHTML = `
    <div style="max-width:500px; width:100%; max-height:90vh; overflow-y:auto; background:${dark ? "#0f172a" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border-radius:24px; padding:20px; border:1px solid ${dark ? "rgba(148,163,184,0.22)" : "rgba(15,23,42,0.08)"}; box-shadow:0 24px 60px rgba(0,0,0,0.35);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
        <h3 style="margin:0; font-size:17px; font-weight:900; color:${dark ? "#a5b4fc" : "#4f46e5"};">✏️ Edit Folder Card</h3>
        <button type="button" onclick="document.getElementById('mc-edit-folder-modal').remove()" style="border:none; width:30px; height:30px; border-radius:50%; background:${dark ? "#1e293b" : "#f1f5f9"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:900; cursor:pointer;">✕</button>
      </div>

      <label style="display:block; font-size:11.5px; font-weight:800; margin-bottom:4px; opacity:0.85;">Folder Name</label>
      <input type="text" id="ef-title" value="${mcEsc(card.title)}" style="width:100%; padding:10px 12px; border-radius:12px; border:1.5px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; margin-bottom:10px; font-weight:800; font-size:13.5px;" />

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:10px;">
        <div>
          <label style="display:block; font-size:11.5px; font-weight:800; margin-bottom:4px; opacity:0.85;">Brand</label>
          <input type="text" id="ef-brand" list="ef-brand-list" value="${mcEsc(card.brand || "")}" style="width:100%; padding:9px 12px; border-radius:12px; border:1.5px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:700;" />
          <datalist id="ef-brand-list">${MC_FIXED_BRAND_PRESETS.map((b) => `<option value="${mcEsc(b)}"></option>`).join("")}</datalist>
        </div>
        <div>
          <label style="display:block; font-size:11.5px; font-weight:800; margin-bottom:4px; opacity:0.85;">Delhi Shop / Supplier</label>
          <input type="text" id="ef-supplier" list="ef-sup-list" value="${mcEsc(card.supplier || "Pink Box")}" style="width:100%; padding:9px 12px; border-radius:12px; border:1.5px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:700;" />
          <datalist id="ef-sup-list">${getDelhiSuppliers().map((s) => `<option value="${mcEsc(s)}"></option>`).join("")}</datalist>
        </div>
      </div>

      <label style="display:block; font-size:11.5px; font-weight:800; margin-bottom:4px; opacity:0.85;">Box #</label>
      <input type="text" id="ef-box" value="${mcEsc(boxes[card.id] || "")}" placeholder="Optional" style="width:100%; padding:9px 12px; border-radius:12px; border:1.5px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:700; margin-bottom:10px;" />

      <label style="display:block; font-size:11.5px; font-weight:800; margin-bottom:4px; opacity:0.85;">Compatible Phone Names (comma separated)</label>
      <textarea id="ef-models" rows="2" style="width:100%; padding:10px 12px; border-radius:12px; border:1.5px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; margin-bottom:12px; font-weight:700; font-size:13px; resize:vertical;">${mcEsc((card.exactModels || []).join(", "))}</textarea>

      <div style="padding:11px; border-radius:14px; background:${dark ? "#1e293b" : "#f8fafc"}; border:1px solid ${dark ? "rgba(148,163,184,0.22)" : "#e2e8f0"}; margin-bottom:14px;">
        <div style="font-size:12px; font-weight:900; margin-bottom:8px; color:${dark ? "#c7d2fe" : "#4338ca"};">
          💎 Quality Variants — Separate Buy & Sell Price
        </div>
        <div id="ef-variants-list" style="display:flex; flex-direction:column; gap:7px;">
          ${cardQualities.map((v) => buildVariantEditRowHtml(v, vMap[v], "ef", dark)).join("")}
        </div>
        <div style="display:flex; gap:6px; margin-top:9px; padding-top:8px; border-top:1px dashed ${dark ? "rgba(148,163,184,0.2)" : "#cbd5e1"};">
          <input type="text" id="ef-new-qual-name" placeholder="Add new quality (e.g. OG, Diamond)" style="flex:1; padding:7px 10px; border-radius:10px; border:1px solid ${dark ? "#475569" : "#cbd5e1"}; background:${dark ? "#0f172a" : "#fff"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-size:12px; font-weight:700;" />
          <button type="button" id="ef-add-qual-btn" style="border:1.5px dashed #10b981; background:${dark ? "rgba(16,185,129,0.16)" : "#ecfdf5"}; color:${dark ? "#34d399" : "#059669"}; padding:7px 12px; border-radius:10px; font-size:11.5px; font-weight:900; cursor:pointer; white-space:nowrap;">+ Add Quality</button>
        </div>
      </div>

      <button type="button" id="ef-save-btn" style="width:100%; padding:12px; border-radius:13px; border:none; background:#0f766e; color:#fff; font-weight:900; font-size:14px; cursor:pointer;">💾 Save Folder Changes</button>
    </div>
  `;
  document.body.appendChild(modal);

  const wireAutoCheck = (rootEl) => {
    rootEl.querySelectorAll(".ef-var-check").forEach((chk) => {
      if (chk.dataset.mcWired === "1") return;
      chk.dataset.mcWired = "1";
      chk.addEventListener("change", () => {
        const row = chk.closest(".ef-var-row");
        const fields = row?.querySelector(".ef-var-fields");
        const hint = row?.querySelector(".ef-var-hint");
        if (fields) fields.style.display = chk.checked ? "grid" : "none";
        if (hint) hint.textContent = chk.checked ? "Enter prices & Box #" : "Tap to select";
        if (row) {
          row.style.background = chk.checked ? (dark ? "rgba(15,118,110,0.12)" : "#f0fdfa") : "transparent";
          row.style.borderColor = chk.checked ? "rgba(15,118,110,0.35)" : "transparent";
        }
      });
    });
    rootEl.querySelectorAll(".ef-var-buy, .ef-var-sell, .ef-var-box").forEach((inp) => {
      if (inp.dataset.mcWired === "1") return;
      inp.dataset.mcWired = "1";
      inp.addEventListener("input", () => {
        const v = inp.dataset.variant;
        const chk = modal.querySelector(`.ef-var-check[data-variant="${CSS.escape(v)}"]`);
        if (chk && !chk.checked && inp.value.trim() !== "") {
          chk.checked = true;
          chk.dispatchEvent(new Event("change"));
        }
      });
    });
  };
  wireAutoCheck(modal);

  document.getElementById("ef-add-qual-btn").onclick = () => {
    const raw = document.getElementById("ef-new-qual-name").value.trim();
    if (!raw) return;
    const clean = saveCustomFolderQuality(raw);
    const listEl = document.getElementById("ef-variants-list");
    const already = Array.from(listEl.querySelectorAll(".ef-var-row")).some(
      (r) => (r.dataset.variant || "").toLowerCase() === clean.toLowerCase()
    );
    if (!already) {
      listEl.insertAdjacentHTML("beforeend", buildVariantEditRowHtml(clean, { enabled: true, buy: "", sell: "", box: "" }, "ef", dark));
      wireAutoCheck(listEl);
    }
    document.getElementById("ef-new-qual-name").value = "";
  };

  document.getElementById("ef-save-btn").onclick = () => {
    const newTitle = document.getElementById("ef-title").value.trim();
    if (!newTitle) return;
    const newBrand = document.getElementById("ef-brand").value.trim() || card.brand || "Custom";
    const newSupplier = (document.getElementById("ef-supplier")?.value || card.supplier || "Pink Box").trim() || "Pink Box";
    const knownSup = getDelhiSuppliers();
    if (!knownSup.some((s) => s.toLowerCase() === newSupplier.toLowerCase())) {
      knownSup.push(newSupplier);
      saveDelhiSuppliers(knownSup);
    }
    const newBox = document.getElementById("ef-box").value.trim();
    const newModels = document.getElementById("ef-models").value.split(",").map((s) => s.trim()).filter(Boolean);

    const newVariants = {};
    const enabledList = [];
    modal.querySelectorAll(".ef-var-row").forEach((row) => {
      const v = row.dataset.variant;
      if (!v) return;
      const chk = row.querySelector(".ef-var-check")?.checked || false;
      const buyRaw = row.querySelector(".ef-var-buy")?.value.trim() || "";
      const sellRaw = row.querySelector(".ef-var-sell")?.value.trim() || "";
      const boxRaw = row.querySelector(".ef-var-box")?.value.trim() || "";
      const buyNum = buyRaw !== "" ? Math.max(0, Number(buyRaw) || 0) : "";
      const sellNum = sellRaw !== "" ? Math.max(0, Number(sellRaw) || 0) : "";
      const enabled = chk || buyRaw !== "" || sellRaw !== "" || boxRaw !== "";
      newVariants[v] = { enabled, buy: buyNum, sell: sellNum, box: boxRaw };
      if (enabled) enabledList.push(v.toUpperCase());
    });

    const newType = enabledList.length > 0 ? enabledList.join("/") : (card.type || "");

    const boxesNow = getFolderBoxes();
    if (newBox) boxesNow[folderId] = newBox;
    else delete boxesNow[folderId];
    localStorage.setItem(MC_FOLDER_BOXES_KEY, JSON.stringify(boxesNow));
    mcPushShopListMap("folder_boxes", boxesNow);

    const overrides = getFolderOverrides();
    overrides[folderId] = {
      title: newTitle,
      brand: newBrand,
      supplier: newSupplier,
      type: newType,
      exactModels: newModels,
      variants: newVariants
    };
    saveFolderOverrides(overrides);

    try {
      const custom = JSON.parse(localStorage.getItem(MC_CUSTOM_FOLDER_CARDS_KEY) || "[]");
      const idx = custom.findIndex((x) => x.id === folderId);
      if (idx >= 0) {
        custom[idx] = { ...custom[idx], title: newTitle, brand: newBrand, supplier: newSupplier, type: newType, exactModels: newModels, variants: newVariants };
        localStorage.setItem(MC_CUSTOM_FOLDER_CARDS_KEY, JSON.stringify(custom));
        mcPushShopListArr("custom_folder_cards", custom);
      }
    } catch (e) {}

    modal.remove();
    renderFolderFinderWorkspace();
  };
};

window.mcDeleteFolderCard = async function (folderId) {
  if (typeof window.mcCanPerform === "function" && !window.mcCanPerform("canDelete")) {
    if (typeof showBrandAlert === "function") showBrandAlert("Only Admin can delete folder cards.", "Admin Only", "🔒");
    return;
  }
  const card = getAllMergedFolderCards().find((c) => c.id === folderId);
  const label = card ? card.title : folderId;
  const ok = await window.mcConfirmAction(`Delete folder card "${label}"?`);
  if (!ok) return;

  try {
    const custom = JSON.parse(localStorage.getItem(MC_CUSTOM_FOLDER_CARDS_KEY) || "[]");
    const nextCustom = custom.filter((c) => c.id !== folderId);
    if (nextCustom.length !== custom.length) {
      localStorage.setItem(MC_CUSTOM_FOLDER_CARDS_KEY, JSON.stringify(nextCustom));
      mcPushShopListArr("custom_folder_cards", nextCustom);
    }
  } catch (e) {}

  const isBuiltIn = FULL_FOLDER_DATABASE.some((c) => c.id === folderId);
  if (isBuiltIn) {
    const del = getDeletedFolderIds();
    if (!del.includes(folderId)) {
      del.push(folderId);
      localStorage.setItem(MC_DELETED_FOLDERS_KEY, JSON.stringify(del));
    }
  }
  renderFolderFinderWorkspace();
};

window.mcRestoreDeletedFolders = function () {
  localStorage.removeItem(MC_DELETED_FOLDERS_KEY);
  renderFolderFinderWorkspace();
};

// Delhi Supplier Finder: Add reference card ONLY (never touches Shop Stock or Pink Box!)
window.mcAddCustomFolderCard = function (defaultSupplier = "Pink Box") {
  const old = document.getElementById("mc-custom-folder-modal");
  if (old) old.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const allQualities = getAllFolderQualitiesList(null);
  const suppliers = getDelhiSuppliers();
  const borderCol = dark ? "#334155" : "#cbd5e1";
  const fieldBg = dark ? "#1e293b" : "#fff";
  const subBg = dark ? "#1e293b" : "#f8fafc";
  const textCol = dark ? "#f8fafc" : "#0f172a";
  const mutedCol = dark ? "#94a3b8" : "#64748b";
  const micSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;
  const defaultQual = allQualities.find((q) => /^incell$/i.test(q)) || allQualities[0] || "Incell";

  const modal = document.createElement("div");
  modal.id = "mc-custom-folder-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10080; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.68); backdrop-filter:blur(6px); padding:14px;";
  modal.innerHTML = `
    <div style="max-width:460px; width:100%; max-height:90vh; overflow-y:auto; background:${dark ? "#0f172a" : "#fff"}; color:${textCol}; border-radius:20px; padding:18px; border:1px solid ${dark ? "rgba(148,163,184,0.22)" : "rgba(15,23,42,0.08)"};">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <div>
          <h3 style="margin:0; font-size:17px; font-weight:800;">Add Delhi Supplier Card</h3>
          <div style="font-size:11.5px; color:${mutedCol}; margin-top:2px;">Saved to Finder only (for price comparison, not Shop Stock).</div>
        </div>
        <button type="button" onclick="document.getElementById('mc-custom-folder-modal').remove()" style="border:1px solid ${borderCol}; width:32px; height:32px; border-radius:9px; background:${subBg}; color:${textCol}; font-weight:800; cursor:pointer;">✕</button>
      </div>

      <label style="display:block; font-size:11px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Delhi Shop / Supplier *</label>
      <input type="text" id="cf-sup-supplier" list="cf-sup-list" value="${mcEsc(defaultSupplier || "Pink Box")}" placeholder="e.g. Pink Box, Gaffar Star" style="width:100%; padding:9px 11px; border-radius:10px; border:1.5px solid #be185d; background:${fieldBg}; color:${textCol}; margin-bottom:9px; font-weight:800; font-size:13px;" />
      <datalist id="cf-sup-list">${suppliers.map((s) => `<option value="${mcEsc(s)}"></option>`).join("")}</datalist>

      <div style="font-size:11px; font-weight:700; color:${mutedCol}; margin-bottom:4px;">Brand</div>
      <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:7px;">
        ${MC_FIXED_BRAND_PRESETS.map((b) => `<button type="button" class="cf-brand-chip" data-brand="${mcEsc(b)}" style="border:1px solid ${borderCol}; background:${subBg}; color:${dark ? "#e2e8f0" : "#0f172a"}; padding:4px 10px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer;">${mcEsc(b)}</button>`).join("")}
      </div>
      <input type="text" id="cf-brand" list="cf-brand-list" placeholder="Or type brand (e.g. Samsung, Vivo)" style="width:100%; padding:9px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; margin-bottom:8px; font-weight:700; font-size:13px;" />
      <datalist id="cf-brand-list">${MC_FIXED_BRAND_PRESETS.map((b) => `<option value="${mcEsc(b)}"></option>`).join("")}</datalist>

      <div style="display:flex; gap:6px; align-items:stretch; margin-bottom:8px;">
        <input type="text" id="cf-title" placeholder="Folder Name * (e.g. Vivo Y20 / Y12s)" style="flex:1; min-width:0; padding:10px 11px; border-radius:10px; border:1.5px solid #0f766e; background:${fieldBg}; color:${textCol}; font-weight:700; font-size:13.5px;" />
        <button type="button" id="cf-mic-title" title="Speak folder name" aria-label="Speak folder name" style="width:40px; border-radius:10px; border:1px solid ${borderCol}; background:${fieldBg}; color:#0f766e; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;">${micSvg}</button>
      </div>

      <input type="text" id="cf-models" placeholder="Compatible models (auto-fills)" style="width:100%; padding:8px 11px; border-radius:10px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; font-weight:600; font-size:12.5px; margin-bottom:10px;" />

      <div style="padding:10px 11px; border-radius:12px; background:${subBg}; border:1px solid ${borderCol}; margin-bottom:10px;">
        <div style="font-size:11.5px; font-weight:800; color:${dark ? "#5eead4" : "#0f766e"}; margin-bottom:6px;">Quality &amp; Rate</div>
        <div id="cf-qual-chips" style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:7px;">
          ${allQualities.map((q) => {
            const active = q.toLowerCase() === defaultQual.toLowerCase();
            return `<button type="button" class="cf-qual-chip" data-qual="${mcEsc(q)}" style="padding:5px 10px; border-radius:9px; border:1px solid ${active ? "#0f766e" : borderCol}; background:${active ? "#0f766e" : fieldBg}; color:${active ? "#fff" : textCol}; font-size:12px; font-weight:700; cursor:pointer;">${mcEsc(q)}</button>`;
          }).join("")}
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr 0.8fr; gap:6px;">
          <input type="number" id="cf-buy" min="0" placeholder="Buy ₹" inputmode="numeric" style="padding:8px 9px; border-radius:9px; border:1px solid ${borderCol}; background:${dark ? "#0f172a" : "#fff"}; color:${textCol}; font-size:13px; font-weight:700;" />
          <input type="number" id="cf-sell" min="0" placeholder="Sell ₹" inputmode="numeric" style="padding:8px 9px; border-radius:9px; border:1px solid ${borderCol}; background:${dark ? "#0f172a" : "#fff"}; color:${textCol}; font-size:13px; font-weight:700;" />
          <input type="text" id="cf-box" placeholder="Box #" style="padding:8px 9px; border-radius:9px; border:1px solid ${borderCol}; background:${dark ? "#0f172a" : "#fff"}; color:${textCol}; font-size:13px; font-weight:700;" />
        </div>
      </div>

      <button type="button" id="cf-save-btn" style="width:100%; min-height:44px; padding:11px; border-radius:12px; border:none; background:#0f766e; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">Save to Delhi Finder</button>
    </div>`;
  document.body.appendChild(modal);

  const cfSupInp = document.getElementById("cf-sup-supplier");
  const cfBrandInp = document.getElementById("cf-brand");
  const cfTitleInp = document.getElementById("cf-title");
  const cfModelsInp = document.getElementById("cf-models");
  const cfBuyInp = document.getElementById("cf-buy");
  const cfSellInp = document.getElementById("cf-sell");
  const cfBoxInp = document.getElementById("cf-box");

  let selectedQual = defaultQual;
  const setActiveBrandChip = (name) => {
    const low = String(name || "").trim().toLowerCase();
    modal.querySelectorAll(".cf-brand-chip").forEach((c) => {
      const active = c.dataset.brand.toLowerCase() === low;
      c.style.background = active ? "#0f766e" : subBg;
      c.style.color = active ? "#fff" : (dark ? "#e2e8f0" : "#0f172a");
      c.style.borderColor = active ? "#0f766e" : borderCol;
    });
  };
  modal.querySelectorAll(".cf-brand-chip").forEach((chip) => {
    chip.onclick = () => { cfBrandInp.value = chip.dataset.brand; setActiveBrandChip(chip.dataset.brand); };
  });
  modal.querySelectorAll(".cf-qual-chip").forEach((chip) => {
    chip.onclick = () => {
      selectedQual = chip.dataset.qual;
      modal.querySelectorAll(".cf-qual-chip").forEach((c) => {
        const active = c.dataset.qual.toLowerCase() === selectedQual.toLowerCase();
        c.style.background = active ? "#0f766e" : fieldBg;
        c.style.color = active ? "#fff" : textCol;
        c.style.borderColor = active ? "#0f766e" : borderCol;
      });
    };
  });
  let cfModelsManual = false;
  cfModelsInp.addEventListener("input", () => { cfModelsManual = cfModelsInp.value.trim().length > 0; });
  cfTitleInp.addEventListener("input", () => { if (!cfModelsManual) cfModelsInp.value = mcDeriveCommaModelsFromFolderName(cfTitleInp.value); });
  document.getElementById("cf-mic-title").onclick = () => {
    if (typeof window.mcStartVoiceSearch === "function") window.mcStartVoiceSearch("cf-title");
  };

  document.getElementById("cf-save-btn").onclick = () => {
    const title = cfTitleInp.value.trim();
    if (!title) { window.mcShowToast?.("Enter Folder Name first.", true); cfTitleInp.focus(); return; }
    const supplier = cfSupInp.value.trim() || "Pink Box";
    const supList = getDelhiSuppliers();
    if (!supList.some((s) => s.toLowerCase() === supplier.toLowerCase())) {
      supList.push(supplier);
      saveDelhiSuppliers(supList);
    }
    const id = "cf_" + Date.now();
    const brand = cfBrandInp.value.trim() || "Custom";
    const exactModels = (cfModelsInp.value.trim() || mcDeriveCommaModelsFromFolderName(title)).split(",").map((s) => s.trim()).filter(Boolean);
    const buyVal = Math.max(0, Number(cfBuyInp.value) || 0);
    const sellVal = Math.max(0, Number(cfSellInp.value) || 0);
    const boxVal = cfBoxInp.value.trim();
    const activeQual = selectedQual || "Incell";
    const variants = {};
    variants[activeQual] = { enabled: true, buy: buyVal || "", sell: sellVal || "", box: boxVal };
    if (boxVal) {
      const boxes = getFolderBoxes();
      boxes[id] = boxVal;
      localStorage.setItem(MC_FOLDER_BOXES_KEY, JSON.stringify(boxes));
      mcPushShopListMap("folder_boxes", boxes);
    }
    let custom = [];
    try { custom = JSON.parse(localStorage.getItem(MC_CUSTOM_FOLDER_CARDS_KEY) || "[]"); } catch {}
    custom.unshift({ id, supplier, brand, type: activeQual.toUpperCase(), title, exactModels, variants });
    localStorage.setItem(MC_CUSTOM_FOLDER_CARDS_KEY, JSON.stringify(custom));
    mcPushShopListArr("custom_folder_cards", custom);
    modal.remove();
    renderFolderFinderWorkspace();
    window.mcShowToast?.(`Saved "${title}" under ${supplier}`);
  };
};

// Shop Folders Section: Quick Add Folder Card & Stock modal (Screenshot #2 interface — keeps Pink Box Finder untouched!)
window.mcOpenShopFolderQuickAddModal = function (prefillBox = "") {
  const old = document.getElementById("mc-shop-folder-quick-modal");
  if (old) old.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const allQualities = getAllFolderQualitiesList(null);
  const borderCol = dark ? "#334155" : "#cbd5e1";
  const fieldBg = dark ? "#1e293b" : "#fff";
  const subBg = dark ? "#1e293b" : "#f8fafc";
  const textCol = dark ? "#f8fafc" : "#0f172a";
  const mutedCol = dark ? "#94a3b8" : "#64748b";
  const micSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;
  const defaultQual = allQualities.find((q) => /^incell$/i.test(q)) || allQualities[0] || "Incell";

  const folderItems = (Array.isArray(window.inventory) ? window.inventory : []).filter(
    (it) => it && typeof window.mcGetItemSectionBucket === "function" && window.mcGetItemSectionBucket(it) === "folders"
  );
  const boxCounts = new Map();
  const boxItemsMap = new Map();
  folderItems.forEach((it) => {
    const b = String(it.box_serial || "").trim();
    if (!b) return;
    boxCounts.set(b, (boxCounts.get(b) || 0) + 1);
    if (!boxItemsMap.has(b)) boxItemsMap.set(b, []);
    boxItemsMap.get(b).push(String(it.name || "").trim());
  });
  const sortBoxes = (list) => list.sort((a, b) => {
    const na = parseFloat(a), nb = parseFloat(b);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return a.localeCompare(b);
  });
  let existingBoxes = sortBoxes(Array.from(boxCounts.keys()));
  const getNextFreeBox = () => {
    let maxNum = 0;
    existingBoxes.forEach((b) => {
      if (/^\d+$/.test(b)) {
        const n = parseInt(b, 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return maxNum > 0 ? String(maxNum + 1) : "1";
  };
  const findExistingBoxKey = (val) => {
    const low = String(val || "").trim().toLowerCase();
    if (!low) return "";
    return existingBoxes.find((b) => b.toLowerCase() === low) || "";
  };
  const initBox = String(prefillBox || "").trim();
  const initMatchKey = findExistingBoxKey(initBox);
  let boxMode = initMatchKey ? "existing" : "new";
  let selectedExistingBox = initMatchKey || "";
  let isEmptyMode = false;
  let lastPositiveQty = 1;
  let autoEmptyTitle = "";

  const modal = document.createElement("div");
  modal.id = "mc-shop-folder-quick-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10090; display:flex; align-items:flex-end; justify-content:center; background:rgba(15,23,42,0.68); backdrop-filter:blur(6px); padding:8px; overflow:hidden; overscroll-behavior:contain; box-sizing:border-box;";
  modal.innerHTML = `
    <div style="max-width:460px; width:100%; min-width:0; max-height:90dvh; display:flex; flex-direction:column; overflow:hidden; background:${dark ? "#0f172a" : "#fff"}; color:${textCol}; border-radius:20px; border:1px solid ${dark ? "rgba(148,163,184,0.22)" : "rgba(15,23,42,0.08)"}; box-sizing:border-box;">
      <div style="display:flex; justify-content:space-between; align-items:center; padding:13px 14px 10px; gap:8px; border-bottom:1px solid ${borderCol}; flex-shrink:0;">
        <h3 style="margin:0; font-size:16px; font-weight:800;">Add Folder &amp; Stock</h3>
        <div style="display:flex; align-items:center; gap:6px;">
          <button type="button" id="sfq-voice-all-btn" style="min-height:32px; padding:4px 10px; border-radius:999px; border:1px solid rgba(15,118,110,0.4); background:${dark ? "rgba(15,118,110,0.2)" : "#ecfdf5"}; color:${dark ? "#6ee7b7" : "#0f766e"}; font-weight:800; font-size:11.5px; display:inline-flex; align-items:center; gap:4px; cursor:pointer; white-space:nowrap;">
            ${micSvg} <span>Voice Fill</span>
          </button>
          <button type="button" onclick="document.getElementById('mc-shop-folder-quick-modal').remove()" style="border:1px solid ${borderCol}; width:32px; height:32px; border-radius:9px; background:${subBg}; color:${textCol}; font-weight:800; cursor:pointer;">✕</button>
        </div>
      </div>

      <div style="flex:1; min-height:0; overflow-y:auto; overflow-x:hidden; padding:12px 14px; overscroll-behavior:contain; -webkit-overflow-scrolling:touch; box-sizing:border-box;">
      <div style="display:flex; gap:6px; align-items:stretch; margin-bottom:7px;">
        <input type="text" id="sfq-title" placeholder="Folder Name * (e.g. Vivo Y20 / Y12s)" style="flex:1; min-width:0; padding:10px 11px; border-radius:10px; border:1.5px solid #0f766e; background:${fieldBg}; color:${textCol}; font-weight:700; font-size:14px;" />
        <button type="button" id="sfq-mic-title" title="Speak folder name" aria-label="Speak folder name" style="width:40px; border-radius:10px; border:1px solid ${borderCol}; background:${fieldBg}; color:#0f766e; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;">${micSvg}</button>
      </div>

      <div style="display:flex; gap:6px; align-items:stretch; margin-bottom:9px;">
        <input type="text" id="sfq-models" placeholder="Fits models (auto-fills)" style="flex:1; min-width:0; padding:8px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; font-weight:600; font-size:12.5px;" />
        <button type="button" id="sfq-mic-models" title="Speak compatible models" aria-label="Speak compatible models" style="width:40px; border-radius:9px; border:1px solid ${borderCol}; background:${fieldBg}; color:#0f766e; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;">${micSvg}</button>
      </div>

      <div style="margin-bottom:9px;">
        <select id="sfq-brand-select" style="width:100%; box-sizing:border-box; padding:9px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; font-weight:700; font-size:13px;">
          <option value="">Brand (optional)</option>
          ${MC_FIXED_BRAND_PRESETS.map((b) => `<option value="${mcEsc(b)}">${mcEsc(b)}</option>`).join("")}
          <option value="__custom__">Other brand…</option>
        </select>
        <input type="text" id="sfq-brand" placeholder="Type custom brand name" style="display:none; width:100%; box-sizing:border-box; padding:8px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; margin-top:6px; font-weight:700; font-size:13px;" />
      </div>

      <div style="margin-bottom:10px;">
        <div id="sfq-qual-chips" style="display:flex; flex-wrap:wrap; gap:5px; align-items:center;">
          ${allQualities.map((q) => {
            const active = q.toLowerCase() === defaultQual.toLowerCase();
            return `<button type="button" class="sfq-qual-chip" data-qual="${mcEsc(q)}" style="padding:5px 11px; border-radius:999px; border:1px solid ${active ? "#0f766e" : borderCol}; background:${active ? "#0f766e" : fieldBg}; color:${active ? "#fff" : textCol}; font-size:12px; font-weight:700; cursor:pointer;">${mcEsc(q)}</button>`;
          }).join("")}
          <button type="button" id="sfq-toggle-custom-qual" style="padding:5px 10px; border-radius:999px; border:1px dashed ${borderCol}; background:transparent; color:${mutedCol}; font-size:11.5px; font-weight:700; cursor:pointer;">+ Custom</button>
        </div>
        <div id="sfq-custom-qual-row" style="display:none; gap:5px; margin-top:6px;">
          <input type="text" id="sfq-new-qual-name" placeholder="Custom quality (e.g. OG, Crown)" style="flex:1; padding:7px 9px; border-radius:8px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; font-size:12px; font-weight:600;" />
          <button type="button" id="sfq-add-qual-btn" style="border:none; background:#0f766e; color:#fff; padding:7px 12px; border-radius:8px; font-size:11.5px; font-weight:800; cursor:pointer; white-space:nowrap;">Add</button>
        </div>
      </div>

      <div style="padding:10px 11px; border-radius:12px; background:${subBg}; border:1px solid ${borderCol};">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px;">
          <span style="font-size:12.5px; font-weight:800; color:${textCol};">Box &amp; Stock</span>
          <button type="button" id="sfq-empty-card-btn" aria-pressed="false" style="border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; padding:4px 10px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer; white-space:nowrap; display:inline-flex; align-items:center; gap:5px;">
            <span id="sfq-empty-check" style="display:inline-flex; width:13px; height:13px; border-radius:3px; border:1.5px solid ${mutedCol}; align-items:center; justify-content:center; font-size:10px; line-height:1;"></span>
            <span>Empty Box</span>
          </button>
        </div>

        <div id="sfq-box-mode-toggle" style="display:${existingBoxes.length ? "grid" : "none"}; grid-template-columns:1fr 1fr; gap:4px; padding:3px; border-radius:9px; background:${dark ? "#0f172a" : "#e2e8f0"}; margin-bottom:8px;">
          <button type="button" id="sfq-mode-new-btn" style="min-height:32px; border:none; border-radius:7px; font-size:12px; font-weight:800; cursor:pointer;">New Box</button>
          <button type="button" id="sfq-mode-existing-btn" style="min-height:32px; border:none; border-radius:7px; font-size:12px; font-weight:800; cursor:pointer;">Existing Box</button>
        </div>

        <div id="sfq-new-box-panel" style="margin-bottom:8px;">
          <input type="text" id="sfq-box" value="${mcEsc(initMatchKey ? "" : initBox)}" placeholder="Box # (optional, next free: ${mcEsc(getNextFreeBox())})" style="width:100%; box-sizing:border-box; padding:8px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; font-size:13.5px; font-weight:700;" />
          <div id="sfq-box-dup-warn" style="display:none; margin-top:5px; padding:6px 8px; border-radius:8px; background:${dark ? "rgba(245,158,11,0.16)" : "#fffbeb"}; border:1px solid ${dark ? "rgba(245,158,11,0.45)" : "#fcd34d"}; font-size:11px; font-weight:700; color:${dark ? "#fcd34d" : "#92400e"}; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;"></div>
        </div>

        <div id="sfq-existing-box-panel" style="display:none; margin-bottom:8px;">
          <select id="sfq-box-select" style="width:100%; box-sizing:border-box; padding:8px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; font-size:13px; font-weight:700;">
            <option value="">Select existing box…</option>
            ${existingBoxes.map((b) => {
              const cnt = boxCounts.get(b) || 0;
              return `<option value="${mcEsc(b)}"${selectedExistingBox === b ? " selected" : ""}>Box #${mcEsc(b)} (${cnt} card${cnt === 1 ? "" : "s"})</option>`;
            }).join("")}
          </select>
          <div id="sfq-existing-preview" style="display:none; margin-top:5px; font-size:11px; font-weight:600; color:${mutedCol}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div>
        </div>

        <div id="sfq-empty-note" style="display:none; padding:7px 10px; border-radius:9px; background:${dark ? "rgba(245,158,11,0.14)" : "#fffbeb"}; border:1px solid ${dark ? "rgba(245,158,11,0.4)" : "#fcd34d"}; color:${dark ? "#fcd34d" : "#92400e"}; font-size:11.5px; font-weight:700; align-items:center; justify-content:space-between; gap:8px;">
          <span>Saved with 0 pcs (no purchase bill).</span>
          <button type="button" id="sfq-empty-undo-btn" style="border:none; background:transparent; color:${dark ? "#fde68a" : "#b45309"}; font-size:11.5px; font-weight:800; text-decoration:underline; cursor:pointer; padding:0; white-space:nowrap;">Turn off</button>
        </div>

        <div id="sfq-stock-fields">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:6px;">
            <div style="font-size:10.5px; font-weight:700; color:${mutedCol}; display:flex; flex-direction:column; gap:3px;">
              <span>Qty</span>
              <div class="mc-sfq-stepper">
                <button type="button" id="sfq-qty-dec" aria-label="Decrease quantity">−</button>
                <input type="number" id="sfq-qty" min="0" value="1" inputmode="numeric" />
                <button type="button" id="sfq-qty-inc" aria-label="Increase quantity">+</button>
              </div>
            </div>
            <div style="font-size:10.5px; font-weight:700; color:${mutedCol}; display:flex; flex-direction:column; gap:3px;">
              <span>Min Alert</span>
              <div class="mc-sfq-stepper">
                <button type="button" id="sfq-alert-dec" aria-label="Decrease alert limit">−</button>
                <input type="number" id="sfq-alert" min="0" value="2" inputmode="numeric" />
                <button type="button" id="sfq-alert-inc" aria-label="Increase alert limit">+</button>
              </div>
            </div>
          </div>
          <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; margin-bottom:8px;">
            <span style="font-size:10px; font-weight:700; color:${mutedCol};">Alert:</span>
            ${[1, 2, 3, 5, 10].map((n) => `<button type="button" class="sfq-alert-preset" data-val="${n}" style="border:1px solid ${n === 2 ? "#0f766e" : borderCol}; background:${n === 2 ? "#0f766e" : fieldBg}; color:${n === 2 ? "#fff" : textCol}; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; cursor:pointer;">${n}</button>`).join("")}
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <label style="font-size:10.5px; font-weight:700; color:${mutedCol}; display:flex; flex-direction:column; gap:2px;">
              Buy (₹)
              <input type="number" id="sfq-buy" min="0" placeholder="Optional" inputmode="numeric" style="padding:8px 9px; border-radius:8px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; font-size:13.5px; font-weight:700; box-sizing:border-box; width:100%;" />
            </label>
            <label style="font-size:10.5px; font-weight:700; color:${mutedCol}; display:flex; flex-direction:column; gap:2px;">
              Sell (₹)
              <input type="number" id="sfq-sell" min="0" placeholder="Optional" inputmode="numeric" style="padding:8px 9px; border-radius:8px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; font-size:13.5px; font-weight:700; box-sizing:border-box; width:100%;" />
            </label>
          </div>
        </div>
      </div>
      </div>

      <div style="display:flex; gap:7px; padding:10px 14px max(12px, env(safe-area-inset-bottom)); border-top:1px solid ${borderCol}; background:${dark ? "#0f172a" : "#fff"}; flex-shrink:0;">
        <button type="button" id="sfq-save-next-btn" style="flex:1; min-height:42px; padding:10px 8px; border-radius:10px; border:1.5px solid #0f766e; background:${dark ? "rgba(15,118,110,0.16)" : "#f0fdfa"}; color:${dark ? "#5eead4" : "#0f766e"}; font-weight:800; font-size:12.5px; cursor:pointer; white-space:nowrap;">Save &amp; Add Next</button>
        <button type="button" id="sfq-save-btn" style="flex:1.4; min-height:42px; padding:10px; border-radius:10px; border:none; background:#0f766e; color:#fff; font-weight:800; font-size:13.5px; cursor:pointer;">Save Folder</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });

  const sfqBrandSelect = document.getElementById("sfq-brand-select");
  const sfqBrandInp = document.getElementById("sfq-brand");
  const sfqTitleInp = document.getElementById("sfq-title");
  const sfqModelsInp = document.getElementById("sfq-models");
  const sfqQtyInp = document.getElementById("sfq-qty");
  const sfqAlertInp = document.getElementById("sfq-alert");
  const sfqBuyInp = document.getElementById("sfq-buy");
  const sfqSellInp = document.getElementById("sfq-sell");
  const sfqBoxInp = document.getElementById("sfq-box");
  const sfqBoxSelect = document.getElementById("sfq-box-select");
  const sfqModeToggle = document.getElementById("sfq-box-mode-toggle");
  const sfqModeNewBtn = document.getElementById("sfq-mode-new-btn");
  const sfqModeExistingBtn = document.getElementById("sfq-mode-existing-btn");
  const sfqNewBoxPanel = document.getElementById("sfq-new-box-panel");
  const sfqExistingBoxPanel = document.getElementById("sfq-existing-box-panel");
  const sfqBoxDupWarn = document.getElementById("sfq-box-dup-warn");
  const sfqExistingPreview = document.getElementById("sfq-existing-preview");
  const sfqEmptyBtn = document.getElementById("sfq-empty-card-btn");
  const sfqEmptyCheck = document.getElementById("sfq-empty-check");
  const sfqEmptyNote = document.getElementById("sfq-empty-note");
  const sfqEmptyUndoBtn = document.getElementById("sfq-empty-undo-btn");
  const sfqStockFields = document.getElementById("sfq-stock-fields");
  const sfqCustomQualRow = document.getElementById("sfq-custom-qual-row");
  const sfqToggleCustomQualBtn = document.getElementById("sfq-toggle-custom-qual");
  const sfqSaveBtn = document.getElementById("sfq-save-btn");
  const sfqSaveNextBtn = document.getElementById("sfq-save-next-btn");

  const getActiveBoxVal = () => (boxMode === "existing" ? (sfqBoxSelect.value || "").trim() : sfqBoxInp.value.trim());

  const setBrandValue = (name) => {
    const clean = String(name || "").trim();
    if (!clean) {
      sfqBrandSelect.value = "";
      sfqBrandInp.value = "";
      sfqBrandInp.style.display = "none";
      return;
    }
    const match = MC_FIXED_BRAND_PRESETS.find((b) => b.toLowerCase() === clean.toLowerCase());
    if (match) {
      sfqBrandSelect.value = match;
      sfqBrandInp.value = match;
      sfqBrandInp.style.display = "none";
    } else {
      sfqBrandSelect.value = "__custom__";
      sfqBrandInp.value = clean;
      sfqBrandInp.style.display = "block";
    }
  };
  sfqBrandSelect.addEventListener("change", () => {
    const val = sfqBrandSelect.value;
    if (val === "__custom__") {
      sfqBrandInp.value = "";
      sfqBrandInp.style.display = "block";
      sfqBrandInp.focus();
    } else {
      sfqBrandInp.value = val;
      sfqBrandInp.style.display = "none";
    }
  });

  sfqToggleCustomQualBtn.onclick = () => {
    const open = sfqCustomQualRow.style.display === "flex";
    sfqCustomQualRow.style.display = open ? "none" : "flex";
    if (!open) document.getElementById("sfq-new-qual-name")?.focus();
  };

  const rebuildBoxStateFromInventory = () => {
    boxCounts.clear();
    boxItemsMap.clear();
    const freshFolders = (Array.isArray(window.inventory) ? window.inventory : []).filter(
      (it) => it && typeof window.mcGetItemSectionBucket === "function" && window.mcGetItemSectionBucket(it) === "folders"
    );
    freshFolders.forEach((it) => {
      const b = String(it.box_serial || "").trim();
      if (!b) return;
      boxCounts.set(b, (boxCounts.get(b) || 0) + 1);
      if (!boxItemsMap.has(b)) boxItemsMap.set(b, []);
      boxItemsMap.get(b).push(String(it.name || "").trim());
    });
    existingBoxes = sortBoxes(Array.from(boxCounts.keys()));
    if (sfqModeToggle) sfqModeToggle.style.display = existingBoxes.length ? "grid" : "none";
    const curSel = sfqBoxSelect.value || selectedExistingBox;
    sfqBoxSelect.innerHTML = `<option value="">Select existing box…</option>` + existingBoxes.map((b) => {
      const cnt = boxCounts.get(b) || 0;
      return `<option value="${mcEsc(b)}"${curSel === b ? " selected" : ""}>Box #${mcEsc(b)} (${cnt} card${cnt === 1 ? "" : "s"})</option>`;
    }).join("");
    sfqBoxInp.placeholder = `Box # (optional, next free: ${getNextFreeBox()})`;
  };

  const syncAlertPresetChips = () => {
    const val = Number(sfqAlertInp.value);
    modal.querySelectorAll(".sfq-alert-preset").forEach((b) => {
      const act = Number(b.dataset.val) === val;
      b.style.background = act ? "#0f766e" : fieldBg;
      b.style.color = act ? "#fff" : textCol;
      b.style.borderColor = act ? "#0f766e" : borderCol;
    });
  };
  const syncBoxSelectionUI = () => {
    const isExisting = boxMode === "existing" && existingBoxes.length > 0;
    if (sfqModeNewBtn && sfqModeExistingBtn) {
      sfqModeNewBtn.style.background = !isExisting ? (dark ? "#1e293b" : "#fff") : "transparent";
      sfqModeNewBtn.style.color = !isExisting ? textCol : mutedCol;
      sfqModeNewBtn.style.boxShadow = !isExisting ? "0 1px 2px rgba(15,23,42,0.12)" : "none";
      sfqModeExistingBtn.style.background = isExisting ? "#0f766e" : "transparent";
      sfqModeExistingBtn.style.color = isExisting ? "#fff" : mutedCol;
      sfqModeExistingBtn.style.boxShadow = isExisting ? "0 1px 2px rgba(15,118,110,0.28)" : "none";
    }
    sfqNewBoxPanel.style.display = isExisting ? "none" : "block";
    sfqExistingBoxPanel.style.display = isExisting ? "block" : "none";

    if (!isExisting) {
      const typed = sfqBoxInp.value.trim();
      const dupKey = findExistingBoxKey(typed);
      if (dupKey) {
        const cnt = boxCounts.get(dupKey) || 0;
        sfqBoxDupWarn.style.display = "flex";
        sfqBoxDupWarn.innerHTML = `<span>Box #${mcEsc(dupKey)} already exists (${cnt} card${cnt === 1 ? "" : "s"}).</span><button type="button" id="sfq-switch-dup-btn" style="border:none; border-radius:6px; background:#0f766e; color:#fff; padding:4px 8px; font-size:10.5px; font-weight:800; cursor:pointer; white-space:nowrap;">Use Box #${mcEsc(dupKey)}</button>`;
        const swBtn = document.getElementById("sfq-switch-dup-btn");
        if (swBtn) {
          swBtn.onclick = () => {
            boxMode = "existing";
            selectedExistingBox = dupKey;
            sfqBoxSelect.value = dupKey;
            sfqBoxInp.value = "";
            syncBoxSelectionUI();
          };
        }
      } else {
        sfqBoxDupWarn.style.display = "none";
        sfqBoxDupWarn.innerHTML = "";
      }
    } else {
      sfqBoxDupWarn.style.display = "none";
      const sel = (sfqBoxSelect.value || "").trim();
      selectedExistingBox = sel;
      const items = sel ? (boxItemsMap.get(sel) || []).filter(Boolean) : [];
      if (items.length) {
        const preview = items.slice(0, 3).join(", ") + (items.length > 3 ? ` +${items.length - 3} more` : "");
        sfqExistingPreview.textContent = `Inside #${sel}: ${preview}`;
        sfqExistingPreview.title = items.join(", ");
        sfqExistingPreview.style.display = "block";
      } else {
        sfqExistingPreview.style.display = "none";
        sfqExistingPreview.textContent = "";
      }
    }
  };
  const syncEmptyBtnUI = () => {
    if (sfqEmptyBtn) {
      sfqEmptyBtn.setAttribute("aria-pressed", isEmptyMode ? "true" : "false");
      sfqEmptyBtn.style.background = isEmptyMode ? "#f59e0b" : fieldBg;
      sfqEmptyBtn.style.borderColor = isEmptyMode ? "#d97706" : borderCol;
      sfqEmptyBtn.style.color = isEmptyMode ? "#111827" : textCol;
    }
    if (sfqEmptyCheck) {
      sfqEmptyCheck.textContent = isEmptyMode ? "✓" : "";
      sfqEmptyCheck.style.borderColor = isEmptyMode ? "#111827" : mutedCol;
      sfqEmptyCheck.style.background = isEmptyMode ? "rgba(17,24,39,0.12)" : "transparent";
    }
    if (sfqEmptyNote) sfqEmptyNote.style.display = isEmptyMode ? "flex" : "none";
    if (sfqStockFields) sfqStockFields.style.display = isEmptyMode ? "none" : "block";
    sfqSaveBtn.textContent = isEmptyMode ? "Save Empty Card" : "Save Folder";
  };

  const setEmptyMode = (on, opts = {}) => {
    const next = Boolean(on);
    if (next) {
      const curQ = Math.max(0, parseInt(sfqQtyInp.value, 10) || 0);
      if (curQ > 0) lastPositiveQty = curQ;
      isEmptyMode = true;
      if (!opts.fromQtyInput) sfqQtyInp.value = "0";
      const curBox = getActiveBoxVal();
      if (!opts.skipAutoTitle && !sfqTitleInp.value.trim() && curBox) {
        sfqTitleInp.value = `Box #${curBox} Slot`;
        autoEmptyTitle = sfqTitleInp.value;
        if (!sfqModelsManual) sfqModelsInp.value = "";
      }
    } else {
      isEmptyMode = false;
      if (!opts.fromQtyInput) sfqQtyInp.value = String(Math.max(1, lastPositiveQty || 1));
      if (autoEmptyTitle && sfqTitleInp.value === autoEmptyTitle) {
        sfqTitleInp.value = "";
        autoEmptyTitle = "";
      }
    }
    syncEmptyBtnUI();
  };

  if (sfqModeNewBtn) {
    sfqModeNewBtn.onclick = () => {
      boxMode = "new";
      syncBoxSelectionUI();
    };
  }
  if (sfqModeExistingBtn) {
    sfqModeExistingBtn.onclick = () => {
      boxMode = "existing";
      syncBoxSelectionUI();
    };
  }
  sfqBoxSelect.addEventListener("change", syncBoxSelectionUI);

  document.getElementById("sfq-qty-dec").onclick = () => {
    const nextQ = Math.max(0, (parseInt(sfqQtyInp.value, 10) || 0) - 1);
    sfqQtyInp.value = String(nextQ);
    if (nextQ > 0) {
      lastPositiveQty = nextQ;
      if (isEmptyMode) setEmptyMode(false, { fromQtyInput: true });
      else syncEmptyBtnUI();
    } else {
      setEmptyMode(true, { fromQtyInput: true, skipAutoTitle: true });
    }
  };
  document.getElementById("sfq-qty-inc").onclick = () => {
    const nextQ = (parseInt(sfqQtyInp.value, 10) || 0) + 1;
    sfqQtyInp.value = String(nextQ);
    lastPositiveQty = nextQ;
    if (isEmptyMode) setEmptyMode(false, { fromQtyInput: true });
    else syncEmptyBtnUI();
  };
  sfqQtyInp.addEventListener("input", () => {
    const q = Math.max(0, parseInt(sfqQtyInp.value, 10) || 0);
    if (q > 0) {
      lastPositiveQty = q;
      if (isEmptyMode) setEmptyMode(false, { fromQtyInput: true });
    } else if (!isEmptyMode) {
      setEmptyMode(true, { fromQtyInput: true, skipAutoTitle: true });
    }
  });
  sfqEmptyBtn.onclick = () => setEmptyMode(!isEmptyMode);
  if (sfqEmptyUndoBtn) sfqEmptyUndoBtn.onclick = () => setEmptyMode(false);
  document.getElementById("sfq-alert-dec").onclick = () => {
    sfqAlertInp.value = String(Math.max(0, (parseInt(sfqAlertInp.value, 10) || 0) - 1));
    syncAlertPresetChips();
  };
  document.getElementById("sfq-alert-inc").onclick = () => {
    sfqAlertInp.value = String((parseInt(sfqAlertInp.value, 10) || 0) + 1);
    syncAlertPresetChips();
  };
  sfqAlertInp.addEventListener("input", syncAlertPresetChips);
  modal.querySelectorAll(".sfq-alert-preset").forEach((b) => {
    b.onclick = () => { sfqAlertInp.value = b.dataset.val; syncAlertPresetChips(); };
  });
  sfqBoxInp.addEventListener("input", syncBoxSelectionUI);
  syncBoxSelectionUI();
  syncEmptyBtnUI();

  let selectedQual = defaultQual;
  const setActiveQualChip = (qName) => {
    selectedQual = qName;
    const low = String(qName || "").trim().toLowerCase();
    modal.querySelectorAll(".sfq-qual-chip").forEach((c) => {
      const active = c.dataset.qual.toLowerCase() === low;
      c.style.background = active ? "#0f766e" : fieldBg;
      c.style.color = active ? "#fff" : textCol;
      c.style.borderColor = active ? "#0f766e" : borderCol;
    });
  };
  const wireQualChips = () => {
    modal.querySelectorAll(".sfq-qual-chip").forEach((chip) => {
      chip.onclick = () => setActiveQualChip(chip.dataset.qual);
    });
  };
  wireQualChips();

  let sfqModelsManual = false;
  sfqModelsInp.addEventListener("input", () => { sfqModelsManual = sfqModelsInp.value.trim().length > 0; });
  sfqTitleInp.addEventListener("input", () => {
    if (autoEmptyTitle && sfqTitleInp.value !== autoEmptyTitle) autoEmptyTitle = "";
    if (!sfqModelsManual) sfqModelsInp.value = mcDeriveCommaModelsFromFolderName(sfqTitleInp.value);
  });

  document.getElementById("sfq-mic-title").onclick = () => {
    if (typeof window.mcStartVoiceSearch === "function") {
      window.mcStartVoiceSearch("sfq-title");
      setTimeout(() => { if (!sfqModelsManual) sfqModelsInp.value = mcDeriveCommaModelsFromFolderName(sfqTitleInp.value); }, 2200);
    }
  };
  document.getElementById("sfq-mic-models").onclick = () => {
    if (typeof window.mcStartVoiceSearch === "function") window.mcStartVoiceSearch("sfq-models");
  };

  document.getElementById("sfq-voice-all-btn").onclick = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) { window.mcShowToast?.("Voice fill works in Chrome / Android. Use keyboard mic.", true); return; }
    const rec = new SpeechRec();
    rec.lang = localStorage.getItem("mc_voice_lang_v1") || "hi-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    window.mcShowToast?.('Speak Hindi or English: e.g. "Vivo Y20 Incell qty 5 box 12 buy 650 sell 950"');
    rec.onresult = (ev) => {
      const rawSpoken = String(ev.results?.[0]?.[0]?.transcript || "").trim();
      const raw = typeof window.mcNormalizeVoiceText === "function"
        ? window.mcNormalizeVoiceText(rawSpoken, { forSearch: false })
        : rawSpoken;
      if (!raw) return;
      let rem = raw;
      for (const b of MC_FIXED_BRAND_PRESETS) {
        for (const bp of b.split("/")) {
          const rx = new RegExp(`\\b${bp.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
          if (rx.test(rem)) { setBrandValue(b); rem = rem.replace(rx, " "); break; }
        }
      }
      const allQ = Array.from(modal.querySelectorAll(".sfq-qual-chip")).map((c) => c.dataset.qual);
      for (const q of allQ) {
        const rx = new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        if (rx.test(rem)) { setActiveQualChip(q); rem = rem.replace(rx, " "); break; }
      }
      const qtyM = rem.match(/(?:qty|quantity|pcs|piece|pieces|stock)\s*(\d+)/i);
      if (qtyM) {
        const v = Math.max(0, parseInt(qtyM[1], 10) || 0);
        sfqQtyInp.value = String(v);
        if (v > 0) { lastPositiveQty = v; setEmptyMode(false, { fromQtyInput: true }); }
        else setEmptyMode(true, { fromQtyInput: true, skipAutoTitle: true });
        rem = rem.replace(qtyM[0], " ");
      }
      const boxM = rem.match(/(?:box|bin|rack|serial|no\.?|number)\s*([a-z0-9\-]+)/i);
      if (boxM) {
        const spokeBox = boxM[1];
        const matchKey = findExistingBoxKey(spokeBox);
        if (matchKey) {
          boxMode = "existing";
          selectedExistingBox = matchKey;
          sfqBoxSelect.value = matchKey;
          sfqBoxInp.value = "";
        } else {
          boxMode = "new";
          sfqBoxInp.value = spokeBox;
        }
        syncBoxSelectionUI();
        rem = rem.replace(boxM[0], " ");
      }
      const buyM = rem.match(/(?:buy|cost|purchase|rate)\s*(?:rs\.?|₹)?\s*(\d[\d,]*)/i);
      if (buyM) { sfqBuyInp.value = buyM[1].replace(/,/g, ""); rem = rem.replace(buyM[0], " "); }
      const sellM = rem.match(/(?:sell|sale|mrp|price)\s*(?:rs\.?|₹)?\s*(\d[\d,]*)/i);
      if (sellM) { sfqSellInp.value = sellM[1].replace(/,/g, ""); rem = rem.replace(sellM[0], " "); }
      const titleClean = rem.replace(/\b(folder|display|for|and|rs|rupees|with|in|at|of)\b/gi, " ").replace(/\s{2,}/g, " ").trim();
      if (titleClean) {
        autoEmptyTitle = "";
        sfqTitleInp.value = titleClean;
        if (!sfqModelsManual) sfqModelsInp.value = mcDeriveCommaModelsFromFolderName(titleClean);
      }
      window.mcShowToast?.(`Filled from voice: "${raw}"`);
    };
    rec.onerror = () => window.mcShowToast?.("Could not hear clearly. Please try again.", true);
    try { rec.start(); } catch {}
  };

  document.getElementById("sfq-add-qual-btn").onclick = () => {
    const raw = document.getElementById("sfq-new-qual-name").value.trim();
    if (!raw) return;
    const clean = saveCustomFolderQuality(raw);
    const chipsWrap = document.getElementById("sfq-qual-chips");
    const exists = Array.from(chipsWrap.querySelectorAll(".sfq-qual-chip")).some((c) => (c.dataset.qual || "").toLowerCase() === clean.toLowerCase());
    if (!exists) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sfq-qual-chip";
      btn.dataset.qual = clean;
      btn.textContent = clean;
      btn.style.cssText = `padding:5px 11px; border-radius:999px; border:1px solid ${borderCol}; background:${fieldBg}; color:${textCol}; font-size:12px; font-weight:700; cursor:pointer;`;
      chipsWrap.insertBefore(btn, sfqToggleCustomQualBtn);
      wireQualChips();
    }
    setActiveQualChip(clean);
    document.getElementById("sfq-new-qual-name").value = "";
    sfqCustomQualRow.style.display = "none";
  };

  const runSave = async (keepOpen) => {
    const title = sfqTitleInp.value.trim();
    if (!title) { window.mcShowToast?.("Enter Folder Name first.", true); sfqTitleInp.focus(); return; }
    const boxVal = getActiveBoxVal();
    if (boxMode === "new" && boxVal) {
      const dupKey = findExistingBoxKey(boxVal);
      if (dupKey) {
        syncBoxSelectionUI();
        window.mcShowToast?.(`Box #${dupKey} already exists. Switch to Existing Box to add inside it.`, true);
        return;
      }
    }
    if (boxMode === "existing" && existingBoxes.length && !boxVal) {
      window.mcShowToast?.("Select an existing box or switch to New Box.", true);
      sfqBoxSelect.focus();
      return;
    }

    sfqSaveBtn.disabled = true;
    sfqSaveNextBtn.disabled = true;
    sfqSaveBtn.textContent = "Saving...";
    const brand = (sfqBrandSelect.value === "__custom__" ? sfqBrandInp.value : sfqBrandSelect.value).trim() || "Folder";
    const exactModels = (sfqModelsInp.value.trim() || mcDeriveCommaModelsFromFolderName(title)).split(",").map((s) => s.trim()).filter(Boolean);
    const buyVal = isEmptyMode ? 0 : Math.max(0, Number(sfqBuyInp.value) || 0);
    const sellVal = isEmptyMode ? 0 : Math.max(0, Number(sfqSellInp.value) || 0);
    const parsedQty = parseInt(sfqQtyInp.value, 10);
    const qtyVal = isEmptyMode ? 0 : (Number.isFinite(parsedQty) ? Math.max(0, parsedQty) : 0);
    const alertVal = Math.max(0, Math.round(Number(sfqAlertInp.value)));
    const minLimit = Number.isFinite(alertVal) ? alertVal : 2;
    const activeQual = selectedQual || "Incell";
    const itemName = `${title} (${activeQual})`;
    const compatStr = exactModels.join(", ") || title;

    try {
      if (typeof window.db !== "undefined" && window.db) {
        const invList = Array.isArray(window.inventory) ? window.inventory : [];
        const normBox = String(boxVal || "").trim().toLowerCase();
        // Match by BOTH name AND box_serial so empty cards (e.g. Box 12, 15, 17, 18) never overwrite each other
        const existing = invList.find((it) => {
          const sameName = String(it.name || "").trim().toLowerCase() === itemName.toLowerCase();
          const sameBox = String(it.box_serial || "").trim().toLowerCase() === normBox;
          return sameName && sameBox;
        });
        if (existing) {
          const { error: upErr } = await window.db.from("products").update({
            stock: Number(existing.stock || 0) + qtyVal,
            min_limit: minLimit,
            buy_price: buyVal || Number(existing.buy_price || 0),
            sell_price: sellVal || Number(existing.sell_price || 0),
            box_serial: boxVal || existing.box_serial || null,
            compatible_models: compatStr
          }).eq("id", existing.id);
          if (upErr) throw upErr;
        } else {
          const { error: insErr } = await window.db.from("products").insert([{
            name: itemName,
            category: "Folder",
            box_serial: boxVal || null,
            compatible_models: compatStr,
            stock: qtyVal,
            min_limit: minLimit,
            buy_price: buyVal,
            sell_price: sellVal
          }]);
          if (insErr) throw insErr;
        }
        if (typeof window.mcSaveItemMeta === "function") {
          window.mcSaveItemMeta(existing?.id || null, itemName, { company: brand });
        }
        if (typeof window.loadInventory === "function") await window.loadInventory();
      }
      window.mcShowToast?.(
        qtyVal === 0
          ? `Saved empty card "${itemName}"${boxVal ? ` in Box #${boxVal}` : ""}`
          : `Saved "${itemName}" (${qtyVal} pcs${boxVal ? `, Box #${boxVal}` : ""})`
      );
      if (keepOpen) {
        rebuildBoxStateFromInventory();
        if (boxMode === "new" && boxVal) {
          const createdKey = findExistingBoxKey(boxVal);
          if (createdKey) {
            boxMode = "existing";
            selectedExistingBox = createdKey;
            sfqBoxSelect.value = createdKey;
            sfqBoxInp.value = "";
          }
        }
        autoEmptyTitle = "";
        sfqTitleInp.value = "";
        sfqModelsInp.value = "";
        sfqModelsManual = false;
        sfqBuyInp.value = "";
        sfqSellInp.value = "";
        lastPositiveQty = 1;
        setEmptyMode(false);
        sfqSaveBtn.disabled = false;
        sfqSaveNextBtn.disabled = false;
        syncBoxSelectionUI();
        setTimeout(() => sfqTitleInp.focus(), 60);
      } else {
        modal.remove();
      }
    } catch (err) {
      sfqSaveBtn.disabled = false;
      sfqSaveNextBtn.disabled = false;
      syncEmptyBtnUI();
      window.mcShowToast?.(err?.message || "Could not save folder", true);
    }
  };

  sfqSaveBtn.onclick = () => runSave(false);
  sfqSaveNextBtn.onclick = () => runSave(true);
};

// =========================================================
// 7. TOP 5 ROWS LIMIT, MOBILE KHATA TAPS & BIOMETRIC/PIN UNLOCK
// =========================================================
function enforceTop5RowsLimit() {
  document.querySelectorAll("table").forEach((tbl) => {
    // Do not cap modal-internal tables (like Kist ledger schedules inside passbook/receive kist)
    if (tbl.closest("#mc-full-passbook-modal, #mc-kist-modal-overlay, #mc-edit-folder-modal, #mc-custom-folder-modal, #mc-quick-quality-modal, #mc-sh-docs-modal, #mc-wa-share-modal, #mc-day-only-cal-modal, #mc-pay-date-cal-modal, #mc-fallback-passbook-modal")) {
      return;
    }
    const tbody = tbl.querySelector("tbody");
    if (!tbody) return;

    if (!tbl.dataset.mcTblKey) {
      window._mcTblSeq = (window._mcTblSeq || 0) + 1;
      tbl.dataset.mcTblKey = tbl.id || ("mc_tbl_" + window._mcTblSeq);
    }

    const rows = Array.from(tbody.querySelectorAll("tr")).filter(
      (r) => !r.dataset.mcCatHidden && !r.dataset.mcFilterHidden
    );
    const btnId = `mc-show-all-rows-${tbl.dataset.mcTblKey}`;
    let toggleBtn = document.getElementById(btnId);

    const isExpanded = tbl.dataset.mcExpanded === "1" || tbl.dataset.mcSearchActive === "1";
    rows.forEach((tr, i) => {
      if (!isExpanded && i >= 5) tr.style.setProperty("display", "none", "important");
      else if (tr.style.display === "none" && !tr.dataset.mcCatHidden && !tr.dataset.mcFilterHidden) {
        tr.style.removeProperty("display");
      }
    });

    if (rows.length > 5 && tbl.dataset.mcSearchActive !== "1") {
      if (!toggleBtn) {
        toggleBtn = document.createElement("button");
        toggleBtn.id = btnId;
        toggleBtn.type = "button";
        toggleBtn.style.cssText = "display:block; margin:10px auto 4px; border:1px solid #0f766e; background:#f0fdfa; color:#0f766e; padding:6px 16px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer;";
        tbl.parentNode.insertBefore(toggleBtn, tbl.nextSibling);
        toggleBtn.addEventListener("click", () => {
          tbl.dataset.mcExpanded = tbl.dataset.mcExpanded === "1" ? "0" : "1";
          enforceTop5RowsLimit();
        });
      }
      toggleBtn.textContent = isExpanded ? "▲ Show Top 5 Rows" : `▼ Show All (${rows.length} Rows)`;
      toggleBtn.style.display = "block";
    } else if (toggleBtn) {
      toggleBtn.style.display = "none";
    }
  });
}
window.enforceTop5RowsLimit = enforceTop5RowsLimit;

function isAnyModalCurrentlyOpen() {
  const selectors =
    "[role=\"dialog\"], [aria-modal=\"true\"], [class*=\"modal\"], [id*=\"modal\"], [class*=\"popup\"], [id*=\"popup\"], [class*=\"drawer\"], [id*=\"drawer\"], [class*=\"passbook\"], [id*=\"kist\"]";
  return Array.from(document.querySelectorAll(selectors)).some((el) => {
    if (
      el.id === "mc-app-dock" ||
      el.id === "mc-secondhand-view" ||
      el.id === "mc-folder-finder-view" ||
      el.id === "mc-bg-pattern-bar" ||
      el.id === "mc-fallback-passbook-modal" ||
      el.id === "mc-wa-share-modal"
    ) {
      return false;
    }
    const st = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return (
      st.display !== "none" &&
      st.visibility !== "hidden" &&
      Number(st.opacity) > 0.05 &&
      rect.width > 140 &&
      rect.height > 140
    );
  });
}

function findKhataTapTargets() {
  const targets = new Set();

  document.querySelectorAll("table").forEach((tbl) => {
    if (tbl.closest("#mc-folder-finder-view, #mc-secondhand-view")) return;
    const headerText = (tbl.querySelector("thead")?.textContent || tbl.querySelector("thead")?.innerText || "").toUpperCase();
    const isKhataOrKist =
      Boolean(tbl.querySelector("#customer-list") || tbl.closest("#view-customers")) ||
      headerText.includes("KHATA") ||
      headerText.includes("KIST") ||
      headerText.includes("CUSTOMER") ||
      headerText.includes("EMI");
    if (!isKhataOrKist) return;
    tbl.querySelectorAll("tbody tr").forEach((tr) => targets.add(tr));
  });

  const rawCards = Array.from(document.querySelectorAll("main div, main article, main section")).filter((el) => {
    if (
      el.id === "mc-app-dock" ||
      el.id === "mc-secondhand-view" ||
      el.id === "mc-folder-finder-view" ||
      el.id === "mc-bg-pattern-bar" ||
      el.id === "mc-fallback-passbook-modal" ||
      el.closest("#mc-app-dock, #mc-secondhand-view, #mc-folder-finder-view, #mc-fallback-passbook-modal")
    ) {
      return false;
    }

    const txt = (el.innerText || "").trim();
    const hasDueOrKist =
      /\bDue\s*:/i.test(txt) ||
      /\+\s*Receive\s*Kist/i.test(txt) ||
      /\bKists?\s*left\b/i.test(txt);
    const rect = el.getBoundingClientRect();

    return (
      hasDueOrKist &&
      txt.length > 15 &&
      txt.length < 500 &&
      rect.height >= 70 &&
      rect.height <= 360 &&
      rect.width >= 180
    );
  });

  rawCards.forEach((el) => {
    const hasMatchingAncestor = rawCards.some((other) => other !== el && other.contains(el));
    if (!hasMatchingAncestor) {
      el.dataset.mcKhataCard = "1";
      targets.add(el);
    }
  });

  return Array.from(targets);
}

function extractCleanCardLines(cardEl) {
  const rawLines = (cardEl.innerText || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  const noisePatterns = [
    /^call$/i,
    /^\+?\s*receive\s*kist$/i,
    /^delete$/i,
    /^🗑️$/,
    /^📖\s*passbook$/i,
    /^passbook$/i
  ];

  return Array.from(
    new Set(
      rawLines.filter((line) => !noisePatterns.some((rx) => rx.test(line)))
    )
  );
}

function openFallbackKhataPassbookModal(cardEl) {
  const existing = document.getElementById("mc-fallback-passbook-modal");
  if (existing) existing.remove();

  const cleanLines = extractCleanCardLines(cardEl);
  if (!cleanLines.length) return;

  const dateLine = cleanLines.find((l) => /^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$/.test(l)) || "";
  const phoneMatch = cleanLines.join(" ").match(/\b\d{10}\b/);
  const phoneText = phoneMatch ? phoneMatch[0] : "";

  const detailLines = cleanLines.filter((l) => l !== dateLine);
  const customerName =
    detailLines.find((l) => /[A-Za-z]{2,}/.test(l) && !/₹/.test(l) && !/kists?\s*left/i.test(l)) ||
    detailLines[0] ||
    "Customer Passbook";

  const bodyItems = detailLines.filter((l) => l !== customerName);
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : true;

  const modal = document.createElement("div");
  modal.id = "mc-fallback-passbook-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.style.cssText = `
    position:fixed; inset:0; z-index:10120; display:flex; align-items:center; justify-content:center;
    background:rgba(9,12,24,0.78); backdrop-filter:blur(6px); padding:14px;
  `;

  modal.innerHTML = `
    <div style="max-width:460px; width:100%; max-height:85vh; overflow-y:auto; border-radius:22px; padding:18px;
      background:${dark ? "#111629" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"};
      border:1.5px solid rgba(129,140,248,0.4); box-shadow:0 24px 60px rgba(0,0,0,0.55);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:14px;">
        <div>
          <span style="font-size:10px; font-weight:900; padding:3px 9px; border-radius:999px; background:#312e81; color:#c7d2fe;">KHATA / KIST PASSBOOK</span>
          <h3 style="margin:6px 0 2px; font-size:20px; font-weight:900;">${customerName}</h3>
          ${dateLine ? `<div style="font-size:11.5px; opacity:0.75;">${dateLine}</div>` : ""}
          ${phoneText && customerName !== phoneText ? `<div style="font-size:12px; opacity:0.85;">📞 ${phoneText}</div>` : ""}
        </div>
        <button type="button" id="mc-fb-passbook-close" style="border:none; width:34px; height:34px; border-radius:50%; background:#1e293b; color:#f8fafc; font-weight:900; cursor:pointer;">✕</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:14px;">
        ${bodyItems.map((item) => `
          <div style="padding:10px 13px; border-radius:14px; background:${dark ? "rgba(30,41,59,0.75)" : "rgba(99,102,241,0.08)"}; border:1px solid rgba(129,140,248,0.25); font-size:13px; font-weight:700;">${item}</div>
        `).join("")}
      </div>
      <div style="display:flex; gap:8px;">
        <button type="button" id="mc-fb-passbook-wa" style="flex:1; padding:11px 12px; border-radius:12px; border:none; background:#16a34a; color:#fff; font-weight:900; font-size:12.5px; cursor:pointer;">💬 WhatsApp</button>
        <button type="button" id="mc-fb-passbook-done" style="flex:1; padding:11px 12px; border-radius:12px; border:1.5px solid #6366f1; background:transparent; color:${dark ? "#e0e7ff" : "#4f46e5"}; font-weight:900; font-size:12.5px; cursor:pointer;">Close</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const closeModal = () => modal.remove();
  document.getElementById("mc-fb-passbook-close").onclick = closeModal;
  document.getElementById("mc-fb-passbook-done").onclick = closeModal;
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal) closeModal();
  });
  document.getElementById("mc-fb-passbook-wa").onclick = () => {
    const shareText = [
      "*MOBILE CLINIC — CUSTOMER KHATA*",
      `Customer: ${customerName}`,
      phoneText && customerName !== phoneText ? `Mobile: ${phoneText}` : "",
      dateLine ? `Date: ${dateLine}` : "",
      ...bodyItems
    ].filter(Boolean).join("\n");
    window.mcOpenWhatsAppShareModal({
      title: `Share Khata — ${customerName}`,
      text: shareText,
      phoneNumbers: phoneText ? [{ label: customerName, phone: phoneText }] : [],
      filenameBase: `${customerName}_Khata`
    });
  };
}

function tryOpenNativePassbookForCard(cardEl) {
  if (!cardEl) return false;

  if (
    typeof window.openFullKistPassbookModal === "function" &&
    typeof window.mcExtractKhataRowMeta === "function"
  ) {
    const tr = cardEl.tagName === "TR" ? cardEl : cardEl.closest("tbody tr");
    if (tr) {
      const meta = window.mcExtractKhataRowMeta(tr);
      if (meta && meta.custName) {
        window.openFullKistPassbookModal(meta.custName, meta, "passbook");
        return true;
      }
    }
  }

  const nativePill = cardEl.querySelector(".mc-open-pb-pill");
  if (nativePill) {
    try {
      nativePill.click();
    } catch (_) {}
    return isAnyModalCurrentlyOpen();
  }

  const textEls = Array.from(cardEl.querySelectorAll("span, strong, p, h1, h2, h3, h4, div")).filter((el) => {
    if (el.closest("button, [data-mc-passbook-btn='1']")) return false;
    if (el.children.length > 2) return false;
    const t = (el.innerText || "").trim();
    if (!t || t.length > 80) return false;
    if (/^(call|\+?\s*receive\s*kist|delete|passbook)$/i.test(t)) return false;
    return /[A-Za-z]{2,}/.test(t);
  });

  const target = textEls[0] || cardEl;
  try {
    target.click();
  } catch (_) {}

  return isAnyModalCurrentlyOpen();
}

function attachPassbookButtonToMobileCard(cardEl) {
  if (!cardEl) return;

  const existingBtns = Array.from(cardEl.querySelectorAll("button[data-mc-passbook-btn='1']"));
  if (
    cardEl.querySelector(".mc-open-pb-pill") ||
    (cardEl.closest("#view-customers") && typeof window.openFullKistPassbookModal === "function")
  ) {
    existingBtns.forEach((extra) => extra.remove());
    return;
  }

  if (existingBtns.length > 0) {
    existingBtns.slice(1).forEach((extra) => extra.remove());
    return;
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.mcPassbookBtn = "1";
  btn.textContent = "📖 Passbook";
  btn.style.cssText =
    "padding:6px 11px; border-radius:9px; border:1px solid #0f766e; background:rgba(15,118,110,0.12); color:#0f766e; font-size:11.5px; font-weight:800; cursor:pointer; white-space:nowrap; position:relative; z-index:5;";

  const handlePassbookOpen = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const openedNative = tryOpenNativePassbookForCard(cardEl);
    if (openedNative) return;

    setTimeout(() => {
      const nowOpen = typeof isAnyModalCurrentlyOpen === "function" ? isAnyModalCurrentlyOpen() : false;
      if (window.MC_ALLOW_FALLBACK_PASSBOOK && !nowOpen && typeof openFallbackKhataPassbookModal === "function") {
        openFallbackKhataPassbookModal(cardEl);
      }
    }, 150);
  };

  btn.addEventListener("click", handlePassbookOpen);

  const receiveKistBtn = Array.from(cardEl.querySelectorAll("button")).find((b) =>
    /receive\s*kist/i.test(b.textContent || "")
  );
  if (receiveKistBtn && receiveKistBtn.parentElement) {
    receiveKistBtn.parentElement.appendChild(btn);
  } else {
    cardEl.appendChild(btn);
  }
}


function enableMobileKhataRowTaps() {
  const activeTab = sessionStorage.getItem("mc_active_workspace_tab") || "khata";
  if (activeTab !== "khata") return;

  const targets = findKhataTapTargets();
  targets.forEach((cardEl) => {
    cardEl.style.cursor = "pointer";
    cardEl.style.touchAction = "manipulation";
    cardEl.style.pointerEvents = "auto";
    cardEl.style.webkitTapHighlightColor = "rgba(15, 118, 110, 0.2)";
    attachPassbookButtonToMobileCard(cardEl);
  });
}

function injectBiometricUnlockButton() {
  const pwInput = document.querySelector("input[type=\"password\"]");
  if (!pwInput || document.getElementById("mc-biometric-unlock-btn")) return;

  const btn = document.createElement("button");
  btn.id = "mc-biometric-unlock-btn";
  btn.type = "button";
  btn.style.cssText =
    "width:100%; margin-top:10px; padding:11px; border-radius:12px; border:1px solid #0f766e; background:#f0fdfa; color:#0f766e; font-size:13px; font-weight:800; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;";
  btn.innerHTML = "🔒 Unlock with Fingerprint / Phone Pattern";

  const unlockScreen = () => {
    const overlay = pwInput.closest(
      "[id*=\"lock\"], [class*=\"lock\"], div[style*=\"position: fixed\"], div[style*=\"position:fixed\"]"
    );
    if (overlay) overlay.remove();
  };

  btn.addEventListener("click", async () => {
    const isSecure = window.isSecureContext || location.hostname === "localhost" || location.hostname === "127.0.0.1";

    if (isSecure && window.PublicKeyCredential && navigator.credentials?.create) {
      try {
        const challenge = new Uint8Array(32);
        crypto.getRandomValues(challenge);
        await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: "Mobile Clinic" },
            user: {
              id: new Uint8Array([1, 2, 3, 4]),
              name: "owner",
              displayName: "Mobile Clinic Owner"
            },
            pubKeyCredParams: [{ alg: -7, type: "public-key" }],
            authenticatorSelection: {
              authenticatorAttachment: "platform",
              userVerification: "required"
            },
            timeout: 45000
          }
        });
        unlockScreen();
        return;
      } catch (_) {
        // Fall through to local quick-PIN/pattern fallback if WebAuthn is unavailable on this origin/device
      }
    }

    const savedPin = localStorage.getItem("mc_quick_unlock_pin");
    if (!savedPin) {
      const newPin = prompt("Set a 4–6 digit Quick Pattern/PIN for this device:");
      if (!newPin || newPin.trim().length < 4) return;
      localStorage.setItem("mc_quick_unlock_pin", newPin.trim());
      unlockScreen();
      return;
    }

    const entered = prompt("Enter your Quick Pattern/PIN (or type 'reset' to set a new one):");
    if (entered === null) return;
    if (entered.trim().toLowerCase() === "reset") {
      localStorage.removeItem("mc_quick_unlock_pin");
      alert("Quick PIN cleared. Tap the button again to set a new one.");
      return;
    }
    if (entered.trim() === savedPin) {
      unlockScreen();
    } else {
      alert("Incorrect PIN/pattern.");
    }
  });

  pwInput.parentNode.appendChild(btn);
}
// =========================================================
// 8. UNIVERSAL WHATSAPP SHARE SHEET & 2ND HAND PHONES TRACKER
// =========================================================
function mcEscapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function mcNormalizeWaPhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return "91" + digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return "";
}

function mcCompressImageFile(file, maxDim = 900, quality = 0.8) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(ev.target.result);
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function mcDataUrlToFile(dataUrl, filename) {
  const arr = String(dataUrl || "").split(",");
  if (arr.length < 2) return null;
  const mimeMatch = arr[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const ext = mime.includes("jpeg") || mime.includes("jpg") ? "jpg" : "png";
  const finalName = filename.replace(/\.(png|jpg|jpeg)$/i, "") + "." + ext;
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new File([u8arr], finalName, { type: mime });
}

window.mcOpenWhatsAppShareModal = function ({
  title = "Send on WhatsApp",
  text = "",
  phoneNumbers = [],
  files = [],
  dossierBuilder = null,
  filenameBase = "Mobile_Clinic_Details"
} = {}) {
  const old = document.getElementById("mc-wa-share-modal");
  if (old) old.remove();

  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const cleanPhones = (Array.isArray(phoneNumbers) ? phoneNumbers : [])
    .map((p) => ({ label: p.label || "Contact", raw: p.phone || "", wa: mcNormalizeWaPhone(p.phone) }))
    .filter((p) => p.wa);

  let readyFiles = Array.isArray(files) ? files.filter(Boolean) : [];
  let readyDossierUrl = "";

  const modal = document.createElement("div");
  modal.id = "mc-wa-share-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.style.cssText =
    "position:fixed; inset:0; z-index:10160; display:flex; align-items:center; justify-content:center; background:rgba(9,12,24,0.78); backdrop-filter:blur(7px); padding:14px; overflow-y:auto;";

  const buildWaLinks = (currentText) => {
    const enc = encodeURIComponent(currentText);
    const pickerHttps = `https://wa.me/?text=${enc}`;
    const pickerApp = `whatsapp://send?text=${enc}`;
    const pickerBtn = document.getElementById("mc-wa-link-picker");
    const appBtn = document.getElementById("mc-wa-link-app");
    if (pickerBtn) pickerBtn.href = pickerHttps;
    if (appBtn) appBtn.href = pickerApp;
    cleanPhones.forEach((p, idx) => {
      const a = document.getElementById(`mc-wa-link-direct-${idx}`);
      if (a) a.href = `https://wa.me/${p.wa}?text=${enc}`;
    });
  };

  modal.innerHTML = `
    <div style="max-width:480px; width:100%; max-height:92vh; overflow-y:auto; border-radius:22px; padding:18px;
      background:${dark ? "#111629" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"};
      border:1.5px solid rgba(34,197,94,0.45); box-shadow:0 26px 64px rgba(0,0,0,0.55);">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
        <div>
          <span style="font-size:10px; font-weight:900; padding:3px 9px; border-radius:999px; background:#dcfce7; color:#15803d;">WHATSAPP DIRECT SHARE</span>
          <h3 style="margin:5px 0 0; font-size:17px; font-weight:900; display:flex; align-items:center; gap:7px;">
            <span style="width:24px; height:24px; border-radius:50%; background:#25D366; color:#fff; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.88 11.88 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zm-8.46 18.32h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.64-.23-.37a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.43-9.88 9.88-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.89 6.98c0 5.45-4.43 9.88-9.88 9.88zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"/></svg>
            </span>
            ${mcEscapeHtml(title)}
          </h3>
        </div>
        <button type="button" id="mc-wa-modal-close" style="border:none; width:32px; height:32px; border-radius:50%; background:${dark ? "#1e293b" : "#f1f5f9"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:900; cursor:pointer;">✕</button>
      </div>

      <label style="display:block; font-size:11px; font-weight:800; opacity:0.8; margin-bottom:4px;">Message Preview (Editable):</label>
      <textarea id="mc-wa-text-preview" rows="7"
        style="width:100%; padding:10px 12px; border-radius:14px; border:1.5px solid ${dark ? "rgba(129,140,248,0.4)" : "#cbd5e1"};
        background:${dark ? "#0b0f1d" : "#f8fafc"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-size:12.5px; font-weight:600; line-height:1.45; margin-bottom:12px; resize:vertical;">${mcEscapeHtml(text)}</textarea>

      <div style="display:flex; flex-direction:column; gap:8px;">
        ${cleanPhones.map((p, idx) => `
          <a id="mc-wa-link-direct-${idx}" href="#" target="_blank" rel="noopener noreferrer"
            style="display:flex; align-items:center; justify-content:center; gap:8px; text-decoration:none; padding:11px 14px; border-radius:12px; background:#25D366; color:#fff; font-weight:800; font-size:13px; box-shadow:0 6px 16px rgba(37,211,102,0.28);">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.88 11.88 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zm-8.46 18.32h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.64-.23-.37a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.43-9.88 9.88-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.89 6.98c0 5.45-4.43 9.88-9.88 9.88zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"/></svg>
            Send to ${mcEscapeHtml(p.label)} (${mcEscapeHtml(p.raw)})
          </a>`).join("")}

        <a id="mc-wa-link-picker" href="#" target="_blank" rel="noopener noreferrer"
          style="display:flex; align-items:center; justify-content:center; gap:8px; text-decoration:none; padding:11px 14px; border-radius:12px; background:${cleanPhones.length ? "#16a34a" : "#25D366"}; color:#fff; font-weight:800; font-size:13px;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.88 11.88 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zm-8.46 18.32h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.64-.23-.37a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.43-9.88 9.88-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.89 6.98c0 5.45-4.43 9.88-9.88 9.88zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"/></svg>
          Open WhatsApp (Pick Any Contact)
        </a>

        <a id="mc-wa-link-app" href="#"
          style="display:flex; align-items:center; justify-content:center; gap:7px; text-decoration:none; padding:9px 14px; border-radius:12px; border:1.5px solid #25D366; background:${dark ? "rgba(37,211,102,0.14)" : "#f0fdf4"}; color:${dark ? "#86efac" : "#15803d"}; font-weight:800; font-size:12.5px;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
          Launch WhatsApp App
        </a>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:2px;">
          <button type="button" id="mc-wa-copy-btn"
            style="padding:10px; border-radius:11px; border:1px solid #0f766e; background:${dark ? "rgba(15,118,110,0.16)" : "#f0fdfa"}; color:${dark ? "#5eead4" : "#0f766e"}; font-weight:800; font-size:12px; cursor:pointer;">
            📋 Copy Full Text
          </button>
          <button type="button" id="mc-wa-native-btn"
            style="padding:10px; border-radius:11px; border:none; background:#1d4ed8; color:#fff; font-weight:800; font-size:12px; cursor:pointer;">
            📤 Share Text + Photos
          </button>
        </div>

        <button type="button" id="mc-wa-download-dossier" style="display:none; padding:10px; border-radius:11px; border:1.5px dashed #f59e0b; background:${dark ? "rgba(245,158,11,0.14)" : "#fffbeb"}; color:${dark ? "#fde68a" : "#b45309"}; font-weight:900; font-size:12px; cursor:pointer;">
          🖼️ Download Combined Document Dossier Image
        </button>
        <div id="mc-wa-status-msg" style="font-size:11.5px; font-weight:800; text-align:center; color:#059669; min-height:16px;"></div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  const textarea = document.getElementById("mc-wa-text-preview");
  const statusEl = document.getElementById("mc-wa-status-msg");
  buildWaLinks(textarea.value);
  textarea.addEventListener("input", () => buildWaLinks(textarea.value));

  document.getElementById("mc-wa-modal-close").onclick = () => modal.remove();
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal) modal.remove();
  });

  if (readyFiles.length > 0 || typeof dossierBuilder === "function") {
    const dlBtn = document.getElementById("mc-wa-download-dossier");
    if (typeof dossierBuilder === "function") {
      Promise.resolve(dossierBuilder())
        .then((res) => {
          if (res && res.dataUrl) {
            readyDossierUrl = res.dataUrl;
            const dFile = mcDataUrlToFile(res.dataUrl, `${filenameBase}_Dossier.png`);
            if (dFile && !readyFiles.length) readyFiles = [dFile];
            dlBtn.style.display = "block";
          }
        })
        .catch(() => {});
    } else if (readyFiles.length > 0) {
      dlBtn.style.display = "block";
    }

    dlBtn.onclick = () => {
      if (readyDossierUrl) {
        const a = document.createElement("a");
        a.href = readyDossierUrl;
        a.download = `${filenameBase.replace(/[^a-z0-9]/gi, "_")}_Dossier.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        statusEl.textContent = "✅ Dossier PNG downloaded! Attach it in WhatsApp.";
      } else if (readyFiles[0]) {
        const url = URL.createObjectURL(readyFiles[0]);
        const a = document.createElement("a");
        a.href = url;
        a.download = readyFiles[0].name || `${filenameBase}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        statusEl.textContent = "✅ Photo downloaded! Attach it in WhatsApp.";
      }
    };
  }

  document.getElementById("mc-wa-copy-btn").onclick = async () => {
    const val = textarea.value;
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(val);
        ok = true;
      }
    } catch (_) {}
    if (!ok) {
      textarea.select();
      try { ok = document.execCommand("copy"); } catch (_) {}
    }
    statusEl.textContent = ok ? "✅ Details copied! Paste inside any WhatsApp chat." : "Select & copy the text above.";
  };

  document.getElementById("mc-wa-native-btn").onclick = async () => {
    const msg = textarea.value;
    if (!navigator.share) {
      statusEl.textContent = "Use the green WhatsApp buttons above or Copy Full Text.";
      return;
    }
    try {
      if (readyFiles.length && navigator.canShare && navigator.canShare({ files: readyFiles })) {
        try {
          await navigator.share({ title, text: msg, files: readyFiles });
          return;
        } catch (fileErr) {
          if (fileErr && fileErr.name === "AbortError") return;
        }
      }
      await navigator.share({ title, text: msg });
    } catch (err) {
      if (err && err.name !== "AbortError") {
        statusEl.textContent = "Tap the green WhatsApp button above to send directly.";
      }
    }
  };
};

function purgeDemoSecondHandIfPresent() {
  try {
    const raw = JSON.parse(localStorage.getItem(MC_SECONDHAND_KEY) || "[]");
    if (Array.isArray(raw)) {
      const cleaned = raw.filter((it) => !String(it?.id || "").startsWith("demo_sh_"));
      if (cleaned.length !== raw.length) {
        localStorage.setItem(MC_SECONDHAND_KEY, JSON.stringify(cleaned));
      }
    }
    localStorage.setItem(MC_DEMO_SH_SEEDED_KEY, "1");
  } catch (_) {}
}

function getLocalSecondHandRaw() {
  purgeDemoSecondHandIfPresent();
  try {
    const arr = JSON.parse(localStorage.getItem(MC_SECONDHAND_KEY) || "[]");
    return Array.isArray(arr) ? arr.filter((it) => !String(it?.id || "").startsWith("demo_sh_")) : [];
  } catch (e) {
    return [];
  }
}

const MC_SH_DELETED_KEY = "mc_sh_deleted_ids_v1";

function getShDeletedIds() {
  try {
    const arr = JSON.parse(localStorage.getItem(MC_SH_DELETED_KEY) || "[]");
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

function markShDeletedId(id) {
  if (!id) return;
  try {
    const set = getShDeletedIds();
    set.add(String(id));
    localStorage.setItem(MC_SH_DELETED_KEY, JSON.stringify(Array.from(set).slice(-500)));
  } catch {}
}

function shNormText(val) {
  return String(val || "").toLowerCase().replace(/\(2nd\s*hand\)/gi, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function shFormatTxDateDmy(raw) {
  const iso = shDateToIso(raw);
  return iso ? shIsoToDisplay(iso) : String(raw || "").trim();
}

function shCleanImeiList(rec) {
  if (!rec) return [];
  return [String(rec.imei || "").replace(/\D/g, ""), String(rec.imei2 || "").replace(/\D/g, "")]
    .filter((x) => x.length >= 12);
}

function shExtractRefId(notes) {
  const m = String(notes || "").match(/\[REF:(sh_[a-zA-Z0-9_-]+)\]/i);
  return m ? m[1] : "";
}

function shExtractImeiFromNotes(notes) {
  const s = String(notes || "");
  const m1 = s.match(/IMEI:\s*(\d{10,20})/i);
  const m2 = s.match(/IMEI2:\s*(\d{10,20})/i);
  return [m1 ? m1[1] : "", m2 ? m2[1] : ""].filter((x) => x.length >= 12);
}

function shIsRecoveredId(id) {
  return String(id || "").startsWith("sh_tx_");
}

function shExactLegacyMatch(a, b) {
  const nameA = shNormText(a?.mobileName);
  const nameB = shNormText(b?.mobileName);
  if (!nameA || !nameB || nameA !== nameB) return false;
  const isoA = shDateToIso(a?.date);
  const isoB = shDateToIso(b?.date);
  if (!isoA || !isoB || isoA !== isoB) return false;
  const priceA = Math.round(Number(a?.price) || 0);
  const priceB = Math.round(Number(b?.price) || 0);
  if (priceA <= 0 || priceB <= 0 || priceA !== priceB) return false;
  const sellerA = shNormText(a?.sellerName);
  const sellerB = shNormText(b?.sellerName);
  const isWalkInA = !sellerA || sellerA === "walk in seller";
  const isWalkInB = !sellerB || sellerB === "walk in seller";
  if (!isWalkInA && !isWalkInB && sellerA !== sellerB) return false;
  return true;
}

function shPhoneMatchesKey(a, b) {
  if (!a || !b) return false;
  const idA = String(a.id || "").trim();
  const idB = String(b.id || "").trim();
  if (idA && idB && idA === idB) return true;
  if (a._recoveredFromTxId && b._recoveredFromTxId && String(a._recoveredFromTxId) === String(b._recoveredFromTxId)) return true;

  const imeisA = shCleanImeiList(a);
  const imeisB = shCleanImeiList(b);
  if (imeisA.length && imeisB.length) {
    // Both units have IMEIs: match strictly by overlapping IMEI — NEVER merge two distinct physical phones!
    return imeisA.some((x) => imeisB.includes(x));
  }

  // Only allow non-IMEI fallback when matching a legacy recovered bill (sh_tx_*) against a real record
  // with exact same model + exact same purchase date + exact same buy price (and non-conflicting seller).
  const oneIsRecovered = shIsRecoveredId(idA) !== shIsRecoveredId(idB);
  if (oneIsRecovered && shExactLegacyMatch(a, b)) return true;
  return false;
}

function mergeSecondHandRecords(primary, extra) {
  const p = primary || {};
  const e = extra || {};
  const isSold = p.status === "SOLD" || e.status === "SOLD";
  const pickRich = (a, b) => {
    const sa = String(a || "").trim();
    const sb = String(b || "").trim();
    if (sa && !/^walk[\-\s]?in/i.test(sa)) return sa;
    if (sb && !/^walk[\-\s]?in/i.test(sb)) return sb;
    return sa || sb || "";
  };
  const mergeDocs = (d1, d2) => {
    const out = { govtId: [], sign: [], bill: [], face: [], form: [] };
    ["govtId", "sign", "bill", "face", "form"].forEach((k) => {
      const a = Array.isArray(d1?.[k]) ? d1[k] : [];
      const b = Array.isArray(d2?.[k]) ? d2[k] : [];
      out[k] = Array.from(new Set([...a, ...b]));
    });
    return out;
  };
  // Prefer non-recovered real ID (e.g. sh_123 over sh_tx_...)
  const pIsRec = shIsRecoveredId(p.id);
  const eIsRec = shIsRecoveredId(e.id);
  const chosenId = (pIsRec && !eIsRec && e.id) ? e.id : (p.id || e.id);
  const pImei = String(p.imei || "").replace(/\D/g, "");
  const eImei = String(e.imei || "").replace(/\D/g, "");
  const pImei2 = String(p.imei2 || "").replace(/\D/g, "");
  const eImei2 = String(e.imei2 || "").replace(/\D/g, "");
  const mergedImei = pImei || eImei;
  let mergedImei2 = pImei2 || eImei2;
  if (mergedImei2 && mergedImei2 === mergedImei) mergedImei2 = "";
  return {
    ...e,
    ...p,
    id: chosenId,
    status: isSold ? "SOLD" : "IN_STOCK",
    date: p.date || e.date || "",
    soldDate: isSold ? (p.soldDate || e.soldDate || "") : "",
    sellerName: pickRich(p.sellerName, e.sellerName) || "Walk-in Seller",
    sellerMobile: String(p.sellerMobile || e.sellerMobile || "").replace(/\D/g, "").slice(0, 10),
    sellerGovtIdNo: p.sellerGovtIdNo || e.sellerGovtIdNo || "",
    mobileName: (p.mobileName && p.mobileName !== "Phone") ? p.mobileName : (e.mobileName || p.mobileName || "Phone"),
    imei: mergedImei,
    imei2: mergedImei2,
    price: Number(p.price || 0) || Number(e.price || 0),
    buyerName: isSold ? pickRich(p.buyerName, e.buyerName) : "",
    buyerMobile: isSold ? String(p.buyerMobile || e.buyerMobile || "").replace(/\D/g, "").slice(0, 10) : "",
    buyerGovtIdNo: isSold ? (p.buyerGovtIdNo || e.buyerGovtIdNo || "") : "",
    sellPrice: isSold ? (Number(p.sellPrice || 0) || Number(e.sellPrice || 0)) : 0,
    sellerDocs: mergeDocs(p.sellerDocs, e.sellerDocs),
    buyerDocs: mergeDocs(p.buyerDocs, e.buyerDocs),
    billPhoto: p.billPhoto || e.billPhoto || "",
    facePhoto: p.facePhoto || e.facePhoto || "",
    buyerSign: p.buyerSign || e.buyerSign || "",
    _recoveredFromTxId: p._recoveredFromTxId || e._recoveredFromTxId || ""
  };
}

function dedupeSecondHandList(list) {
  const result = [];
  (Array.isArray(list) ? list : []).forEach((item) => {
    if (!item) return;
    const hitIdx = result.findIndex((existing) => shPhoneMatchesKey(existing, item));
    if (hitIdx === -1) {
      result.push(item);
    } else {
      result[hitIdx] = mergeSecondHandRecords(result[hitIdx], item);
    }
  });
  return result;
}

function findMatchingBillForSecondHand(phone, txType = "purchase") {
  const fb = window.mcFirebase?.getState?.();
  const txs = (typeof window.mcGetAllTransactionsForRecovery === "function"
    ? window.mcGetAllTransactionsForRecovery()
    : (fb && Array.isArray(fb.transactions) ? fb.transactions : [])) || [];
  const pId = String(phone?.id || "").trim();
  const pImeis = shCleanImeiList(phone);
  const pName = shNormText(phone?.mobileName);
  const pParty = shNormText(txType === "sale" ? phone?.buyerName : phone?.sellerName);
  const pIso = shDateToIso(txType === "sale" ? phone?.soldDate : phone?.date);
  const pAmt = Math.round(Number(txType === "sale" ? phone?.sellPrice : phone?.price) || 0);
  return txs.find((tx) => {
    if (!tx || tx.type !== txType) return false;
    const notes = String(tx.notes || "");
    const itemName = String((tx.items && tx.items[0] && tx.items[0].name) || "");
    const looks2nd = /2nd\s*hand/i.test(notes) || /2nd\s*hand/i.test(itemName);
    if (!looks2nd) return false;
    const refId = shExtractRefId(notes);
    if (refId && pId) return refId === pId;
    if (phone?._recoveredFromTxId && tx.id === phone._recoveredFromTxId && txType === "purchase") return true;
    const txImeis = shExtractImeiFromNotes(notes);
    if (pImeis.length && txImeis.length) {
      return pImeis.some((x) => txImeis.includes(x));
    }
    const txItemNorm = shNormText(itemName);
    const txPartyNorm = shNormText(tx.partyName);
    const txIso = shDateToIso(tx.txDate);
    const txAmt = Math.round(Number(tx.totalAmount) || 0);
    return Boolean(pName && txItemNorm === pName && pIso && txIso && pIso === txIso && (txPartyNorm === pParty && txAmt === pAmt));
  }) || null;
}

window.mcFindSecondHandByBill = function (tx) {
  if (!tx) return null;
  const notes = String(tx.notes || "");
  const itemName = String((tx.items && tx.items[0] && tx.items[0].name) || "");
  const refId = shExtractRefId(notes);
  const list = getSecondHandPhones();
  if (refId) {
    const exactRef = list.find((p) => String(p.id || "") === refId);
    if (exactRef) return exactRef;
  }
  const txImeis = shExtractImeiFromNotes(notes);
  const txModel = shNormText(itemName);
  const txParty = shNormText(tx.partyName);
  const txIso = shDateToIso(tx.txDate);
  const txAmt = Math.round(Number(tx.totalAmount) || 0);
  return list.find((p) => {
    const pImeis = shCleanImeiList(p);
    if (txImeis.length && pImeis.length) {
      return txImeis.some((x) => pImeis.includes(x));
    }
    const pName = shNormText(p.mobileName);
    const pParty = shNormText(tx.type === "sale" ? p.buyerName : p.sellerName);
    const pIso = shDateToIso(tx.type === "sale" ? p.soldDate : p.date);
    const pAmt = Math.round(Number(tx.type === "sale" ? p.sellPrice : p.price) || 0);
    return Boolean(txModel && pName === txModel && pParty && pParty === txParty && pIso && txIso && pIso === txIso && pAmt === txAmt);
  }) || null;
};

window.mcSyncSecondHandDateFromBill = function (tx, newDmy) {
  const matched = window.mcFindSecondHandByBill(tx);
  if (!matched || !newDmy) return false;
  const list = getSecondHandPhones();
  const idx = list.findIndex((p) => p.id === matched.id);
  if (idx === -1) return false;
  const updated = normalizeSecondHandItem(list[idx]);
  if (tx.type === "sale") updated.soldDate = newDmy;
  else updated.date = newDmy;
  list[idx] = updated;
  saveSecondHandPhones(list, updated);
  const shView = document.getElementById("mc-secondhand-view");
  if (shView && shView.style.display !== "none") renderSecondHandWorkspace();
  return true;
};

const MC_SH_TX_LINKS_KEY = "mc_sh_tx_links_v1";

function getShTxLinks() {
  try {
    const m = JSON.parse(localStorage.getItem(MC_SH_TX_LINKS_KEY) || "{}");
    return m && typeof m === "object" ? m : {};
  } catch {
    return {};
  }
}

function setShTxLink(txId, phoneId) {
  if (!txId || !phoneId) return;
  const map = getShTxLinks();
  map[String(txId)] = String(phoneId);
  try { localStorage.setItem(MC_SH_TX_LINKS_KEY, JSON.stringify(map)); } catch {}
}

function extractSecondHandRecordsFromTransactions(txs, existingList = []) {
  if (!Array.isArray(txs) || !txs.length) return [];
  const deleted = getShDeletedIds();
  const txLinks = getShTxLinks();
  const existingIds = new Set((existingList || []).map((x) => String(x?.id || "")).filter(Boolean));
  const usedSaleTxIds = new Set();
  const recovered = [];

  const saleTxs = txs.filter((tx) => {
    if (!tx || tx.type !== "sale") return false;
    const notes = String(tx.notes || "");
    const firstItem = String((tx.items && tx.items[0] && tx.items[0].name) || "");
    if (!(/2nd\s*hand\s*phone\s*sale/i.test(notes) || /\(2nd\s*hand\)/i.test(firstItem))) return false;
    // Skip sale bills already linked to an existing real record via [REF:id]
    const sRef = shExtractRefId(notes);
    if (sRef && existingIds.has(sRef)) return false;
    return true;
  });

  // Track IMEIs already owned by real SOLD records so a legacy bill never double-claims them
  const existingSoldImeis = new Set();
  (existingList || []).forEach((it) => {
    if (it && it.status === "SOLD") {
      shCleanImeiList(it).forEach((im) => existingSoldImeis.add(im));
    }
  });

  txs.forEach((tx) => {
    if (!tx || tx.type !== "purchase") return;
    if (String(tx.id || "").startsWith("demo_bill_")) return;
    const notes = String(tx.notes || "");
    const firstItemObj = Array.isArray(tx.items) && tx.items[0] ? tx.items[0] : null;
    const rawItemName = String(firstItemObj?.name || "").trim();
    const is2ndHandPurchase =
      /2nd\s*hand\s*phone\s*purchase/i.test(notes) || /\(2nd\s*hand\)/i.test(rawItemName);
    if (!is2ndHandPurchase) return;

    const refId = shExtractRefId(notes);
    if (refId && (existingIds.has(refId) || deleted.has(refId))) return;

    const rawTxId = String(tx.id || "").trim();
    const cleanTxId = String(tx.id || tx.billNumber || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 80);
    if (!cleanTxId) return;
    const recId = `sh_tx_${cleanTxId}`;
    // If already linked to an existing/edited phone record or deleted, never spawn a duplicate card
    if (deleted.has(recId) || deleted.has(rawTxId) || txLinks[rawTxId] || txLinks[cleanTxId]) return;

    const mobileName = rawItemName.replace(/\s*\(2nd\s*hand\)\s*/gi, "").trim() || "2nd Hand Phone";
    const imeiMatch = notes.match(/IMEI:\s*(\d{10,20})/i);
    const imei2Match = notes.match(/IMEI2:\s*(\d{10,20})/i);
    const imei = imeiMatch ? imeiMatch[1] : "";
    const imei2 = imei2Match ? imei2Match[1] : "";
    const pImeis = [imei, imei2].filter((x) => x.length >= 12);
    const buyPrice = Math.max(0, Number(tx.totalAmount || firstItemObj?.rate || 0));
    const buyDateDmy = shFormatTxDateDmy(tx.txDate) || shIsoToDisplay(shTodayIso());
    const buyIso = shDateToIso(buyDateDmy);

    // Never match a sale bill with a DIFFERENT IMEI, and never reuse the same sale bill for two units!
    const matchedSale = saleTxs.find((s) => {
      if (usedSaleTxIds.has(s.id)) return false;
      const sNotes = String(s.notes || "");
      const sRef = shExtractRefId(sNotes);
      if (sRef && refId) return sRef === refId;
      if (sRef && sRef !== recId) return false;
      const sImeis = shExtractImeiFromNotes(sNotes);
      if (pImeis.length && sImeis.length) {
        return pImeis.some((im) => sImeis.includes(im));
      }
      // If one has IMEI and the other doesn't, do NOT guess by model name alone!
      if (pImeis.length || sImeis.length) return false;
      if (pImeis.some((im) => existingSoldImeis.has(im))) return false;
      const sItemRaw = String((s.items && s.items[0] && s.items[0].name) || "");
      const sName = shNormText(sItemRaw);
      const sIso = shDateToIso(s.txDate);
      return Boolean(sName && sName === shNormText(mobileName) && (!buyIso || !sIso || sIso >= buyIso));
    });
    if (matchedSale) usedSaleTxIds.add(matchedSale.id);

    recovered.push({
      id: recId,
      status: matchedSale ? "SOLD" : "IN_STOCK",
      date: buyDateDmy,
      sellerName: String(tx.partyName || "Walk-in Seller").trim(),
      sellerMobile: String(tx.partyPhone || "").replace(/\D/g, "").slice(0, 10),
      sellerGovtIdNo: "",
      sellerDocs: { govtId: [], sign: [], bill: [], face: [], form: [] },
      mobileName,
      imei,
      imei2,
      price: buyPrice,
      buyerName: matchedSale ? String(matchedSale.partyName || "").trim() : "",
      buyerMobile: matchedSale ? String(matchedSale.partyPhone || "").replace(/\D/g, "").slice(0, 10) : "",
      buyerGovtIdNo: "",
      buyerDocs: { govtId: [], sign: [], bill: [], face: [], form: [] },
      sellPrice: matchedSale ? Math.max(0, Number(matchedSale.totalAmount || 0)) : 0,
      soldDate: matchedSale ? (shFormatTxDateDmy(matchedSale.txDate) || "") : "",
      billPhoto: "",
      facePhoto: "",
      buyerSign: "",
      _recoveredFromTxId: tx.id || "",
      _billNumber: tx.billNumber || ""
    });
  });

  return recovered;
}

function getSecondHandPhones() {
  const deleted = getShDeletedIds();
  const localList = getLocalSecondHandRaw().filter((it) => !deleted.has(String(it?.id || "")));
  const fb = window.mcFirebase?.getState?.();
  const localById = new Map(localList.map((it) => [String(it.id), it]));

  let combined = [];
  if (fb && fb.user && Array.isArray(fb.secondHandPhones)) {
    const cloudIds = new Set();
    combined = fb.secondHandPhones
      .filter((it) => !String(it?.id || "").startsWith("demo_sh_") && !deleted.has(String(it?.id || "")))
      .map((c) => {
        const cid = String(c.id);
        cloudIds.add(cid);
        const loc = localById.get(cid);
        // If local copy with the EXACT same ID was marked SOLD while cloud is still IN_STOCK (offline/failed write), show SOLD so it gets re-synced
        const localNewerSale = loc && loc.status === "SOLD" && c.status !== "SOLD";
        return {
          ...c,
          ...(localNewerSale ? {
            status: "SOLD",
            buyerName: loc.buyerName || c.buyerName || "",
            buyerMobile: loc.buyerMobile || c.buyerMobile || "",
            buyerGovtIdNo: loc.buyerGovtIdNo || c.buyerGovtIdNo || "",
            sellPrice: Number(loc.sellPrice || 0) || Number(c.sellPrice || 0),
            soldDate: loc.soldDate || c.soldDate || ""
          } : {}),
          imei2: c.imei2 || loc?.imei2 || "",
          sellerDocs: loc?.sellerDocs || c.sellerDocs || { govtId: [], sign: [], bill: [], face: [], form: [] },
          buyerDocs: loc?.buyerDocs || c.buyerDocs || { govtId: [], sign: [], bill: [], face: [], form: [] },
          billPhoto: loc?.billPhoto || c.billPhoto || "",
          facePhoto: loc?.facePhoto || c.facePhoto || "",
          buyerSign: loc?.buyerSign || c.buyerSign || ""
        };
      });
    localList.forEach((loc) => {
      const lid = String(loc?.id || "");
      if (!lid || cloudIds.has(lid)) return;
      if (!combined.some((c) => shPhoneMatchesKey(c, loc))) {
        combined.push(loc);
      }
    });
  } else {
    combined = [...localList];
  }

  const allTxs = (typeof window.mcGetAllTransactionsForRecovery === "function"
    ? window.mcGetAllTransactionsForRecovery()
    : (fb && Array.isArray(fb.transactions) ? fb.transactions : [])) || [];
  const recovered = extractSecondHandRecordsFromTransactions(allTxs, combined);
  recovered.forEach((rec) => {
    const matchIdx = combined.findIndex((existing) => shPhoneMatchesKey(existing, rec));
    if (matchIdx === -1) {
      const loc = localById.get(String(rec.id));
      combined.push(loc ? mergeSecondHandRecords(loc, rec) : rec);
    } else if (shIsRecoveredId(combined[matchIdx].id)) {
      combined[matchIdx] = mergeSecondHandRecords(combined[matchIdx], rec);
    }
  });

  // Only deduplicate exact same ID, exact same IMEI, or phantom sh_tx_ records
  combined = dedupeSecondHandList(combined);

  combined.sort((a, b) => {
    const isoA = shDateToIso(a.date);
    const isoB = shDateToIso(b.date);
    if (isoA && isoB && isoA !== isoB) return isoB.localeCompare(isoA);
    const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : Number(String(a.id || "").replace(/\D/g, "")) || 0;
    const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : Number(String(b.id || "").replace(/\D/g, "")) || 0;
    return tb - ta;
  });
  return combined;
}

window.mcGetSecondHandPhonesForShare = function () {
  return getSecondHandPhones().map(normalizeSecondHandItem);
};

window.mcAttachExternalPhotoToSecondHand = function (id, party, docKey, dataUrl) {
  if (!id || !dataUrl) return false;
  const list = getSecondHandPhones();
  const idx = list.findIndex((x) => x.id === id);
  if (idx === -1) return false;
  const norm = normalizeSecondHandItem(list[idx]);
  const isSeller = party === "seller";
  const safeKey = SH_DOC_BUCKETS.some((b) => b.key === docKey) ? docKey : "bill";
  norm[isSeller ? "sellerDocs" : "buyerDocs"][safeKey].push(dataUrl);
  if (!isSeller && safeKey === "bill") norm.billPhoto = dataUrl;
  if (!isSeller && safeKey === "face") norm.facePhoto = dataUrl;
  list[idx] = norm;
  saveSecondHandPhones(list, norm);
  renderSecondHandWorkspace();
  return true;
};

function saveSecondHandPhones(list, changedItem = null) {
  const safeList = Array.isArray(list) ? list.filter((it) => !String(it?.id || "").startsWith("demo_sh_")) : [];
  try {
    localStorage.setItem(MC_SECONDHAND_KEY, JSON.stringify(safeList));
  } catch (_) {}
  if (changedItem && window.mcFirebase && typeof window.mcFirebase.saveSecondHandPhone === "function" && window.mcFirebase.getState?.()?.user) {
    void window.mcFirebase.saveSecondHandPhone(changedItem).catch((err) => {
      if (typeof window.mcShowToast === "function") window.mcShowToast(err?.message || "Cloud sync failed", true);
    });
  }
}

function normalizeSecondHandItem(raw) {
  const it = { ...(raw || {}) };
  const sDocs = it.sellerDocs || {};
  const bDocs = it.buyerDocs || {};

  const sellerDocs = {
    govtId: Array.isArray(sDocs.govtId) ? [...sDocs.govtId] : [],
    sign: Array.isArray(sDocs.sign) ? [...sDocs.sign] : [],
    bill: Array.isArray(sDocs.bill) ? [...sDocs.bill] : [],
    face: Array.isArray(sDocs.face) ? [...sDocs.face] : [],
    form: Array.isArray(sDocs.form) ? [...sDocs.form] : []
  };
  const buyerDocs = {
    govtId: Array.isArray(bDocs.govtId) ? [...bDocs.govtId] : [],
    sign: Array.isArray(bDocs.sign) ? [...bDocs.sign] : [],
    bill: Array.isArray(bDocs.bill) ? [...bDocs.bill] : (it.billPhoto ? [it.billPhoto] : []),
    face: Array.isArray(bDocs.face) ? [...bDocs.face] : (it.facePhoto ? [it.facePhoto] : []),
    form: Array.isArray(bDocs.form) ? [...bDocs.form] : []
  };
  if (it.buyerSign && !buyerDocs.sign.includes(it.buyerSign)) {
    buyerDocs.sign.push(it.buyerSign);
  }

  return {
    ...it,
    sellerGovtIdNo: it.sellerGovtIdNo || "",
    buyerGovtIdNo: it.buyerGovtIdNo || "",
    sellerDocs,
    buyerDocs
  };
}

const SH_DOC_BUCKETS = [
  { key: "govtId", shortLabel: "ID", label: "🪪 Govt ID (Scan/ID#)", capture: "environment" },
  { key: "sign", shortLabel: "Sign", label: "✍️ Signature", capture: "environment" },
  { key: "bill", shortLabel: "Bill", label: "🧾 Bill (Optional)", capture: "environment" },
  { key: "face", shortLabel: "Face", label: "🧑 Face Photo", capture: "user" },
  { key: "form", shortLabel: "Form", label: "📖 Hardbook Form", capture: "environment" }
];

function buildSecondHandWhatsAppText(item) {
  const it = normalizeSecondHandItem(item);
  const isSold = it.status === "SOLD";
  const profit = Number(it.sellPrice || 0) - Number(it.price || 0);
  const sDocsCount = SH_DOC_BUCKETS.map((b) => `${b.shortLabel}: ${it.sellerDocs[b.key].length}`).join(", ");
  const bDocsCount = SH_DOC_BUCKETS.map((b) => `${b.shortLabel}: ${it.buyerDocs[b.key].length}`).join(", ");

  return [
    "*MOBILE CLINIC — 2ND HAND PHONE RECORD*",
    `📌 *Status:* ${isSold ? "SOLD" : "IN STOCK"}`,
    `📱 *Mobile Model:* ${it.mobileName || "N/A"}`,
    it.imei ? `🔢 *IMEI 1:* ${it.imei}` : "",
    it.imei2 ? `🔢 *IMEI 2:* ${it.imei2}` : "",
    "",
    `👤 *SELLER DETAILS:*`,
    `• Name: ${it.sellerName || "N/A"}`,
    it.sellerMobile ? `• Mobile: ${it.sellerMobile}` : "",
    it.sellerGovtIdNo ? `• Govt ID #: ${it.sellerGovtIdNo}` : "",
    `• Buy Price: Rs. ${Number(it.price || 0).toLocaleString("en-IN")}`,
    `• Seller Docs: ${sDocsCount}`,
    isSold ? "" : "",
    isSold ? `🛒 *BUYER DETAILS:*` : "",
    isSold ? `• Name: ${it.buyerName || "N/A"}` : "",
    isSold && it.buyerMobile ? `• Mobile: ${it.buyerMobile}` : "",
    isSold && it.buyerGovtIdNo ? `• Govt ID #: ${it.buyerGovtIdNo}` : "",
    isSold ? `• Sell Price: Rs. ${Number(it.sellPrice || 0).toLocaleString("en-IN")}` : "",
    isSold ? `• Sold Date: ${it.soldDate || "-"}` : "",
    isSold ? `• Net Profit: ${profit >= 0 ? "+" : ""}Rs. ${profit.toLocaleString("en-IN")}` : "",
    isSold ? `• Buyer Docs: ${bDocsCount}` : "",
    "\n_Shared from Mobile Clinic Shop Manager_"
  ].filter((x) => x !== "").join("\n");
}

async function buildSecondHandCombinedDossierPng(item) {
  const it = normalizeSecondHandItem(item);
  const allShots = [];
  ["seller", "buyer"].forEach((party) => {
    const docs = party === "seller" ? it.sellerDocs : it.buyerDocs;
    const prefix = party === "seller" ? "Seller" : "Buyer";
    SH_DOC_BUCKETS.forEach((b) => {
      (docs[b.key] || []).forEach((src, idx) => {
        if (src && src.startsWith("data:image")) {
          allShots.push({ src, label: `${prefix} ${b.shortLabel} #${idx + 1}` });
        }
      });
    });
  });
  if (!allShots.length) return null;

  const cols = 2;
  const rows = Math.max(1, Math.ceil(allShots.length / cols));
  const cellW = 430;
  const cellH = 300;
  const headerH = 215;
  const canvas = document.createElement("canvas");
  canvas.width = 920;
  canvas.height = headerH + rows * (cellH + 42) + 25;
  const c = canvas.getContext("2d");

  c.fillStyle = "#fbf7ec";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.strokeStyle = "#7c2d12";
  c.lineWidth = 4;
  c.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  c.fillStyle = "#451a03";
  c.font = "bold 25px Georgia, serif";
  c.fillText("MOBILE CLINIC — 2ND HAND PHONE & KYC DOSSIER", 32, 52);

  c.font = "bold 16px sans-serif";
  c.fillStyle = "#1c1917";
  c.fillText(`Model: ${it.mobileName || "-"}   |   IMEI: ${it.imei || "-"}   |   Status: ${it.status}`, 32, 88);
  c.fillText(`Seller: ${it.sellerName || "-"} (${it.sellerMobile || "-"})${it.sellerGovtIdNo ? ` | ID: ${it.sellerGovtIdNo}` : ""} | Buy: Rs. ${it.price || 0}`, 32, 120);
  c.fillText(`Buyer: ${it.buyerName || "Pending"} (${it.buyerMobile || "-"})${it.buyerGovtIdNo ? ` | ID: ${it.buyerGovtIdNo}` : ""}${it.status === "SOLD" ? ` | Sell: Rs. ${it.sellPrice || 0}` : ""}`, 32, 152);
  c.fillStyle = "#64748b";
  c.fillText(`Date: ${it.soldDate || it.date || formatIndianDateNow()}`, 32, 184);

  for (let i = 0; i < allShots.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 28 + col * (cellW + 12);
    const y = headerH + row * (cellH + 42);

    c.fillStyle = "#7c2d12";
    c.font = "bold 14px sans-serif";
    c.fillText(allShots[i].label, x, y + 16);
    c.strokeStyle = "#78716c";
    c.strokeRect(x, y + 22, cellW, cellH);

    await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min((cellW - 8) / img.width, (cellH - 8) / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        c.drawImage(img, x + (cellW - w) / 2, y + 22 + (cellH - h) / 2, w, h);
        resolve();
      };
      img.onerror = resolve;
      img.src = allShots[i].src;
    });
  }
  return { dataUrl: canvas.toDataURL("image/png") };
}

window.mcShare2ndHandWhatsApp = function (id) {
  const list = getSecondHandPhones();
  const raw = list.find((x) => x.id === id);
  if (!raw) return;
  const it = normalizeSecondHandItem(raw);
  const text = buildSecondHandWhatsAppText(it);
  const phones = [];
  if (it.buyerMobile) phones.push({ label: `Buyer (${it.buyerName || "Buyer"})`, phone: it.buyerMobile });
  if (it.sellerMobile) phones.push({ label: `Seller (${it.sellerName || "Seller"})`, phone: it.sellerMobile });

  const files = [];
  ["seller", "buyer"].forEach((party) => {
    const docs = party === "seller" ? it.sellerDocs : it.buyerDocs;
    SH_DOC_BUCKETS.forEach((b) => {
      (docs[b.key] || []).forEach((src, idx) => {
        const f = mcDataUrlToFile(src, `${it.mobileName || "Phone"}_${party}_${b.shortLabel}_${idx + 1}.png`);
        if (f) files.push(f);
      });
    });
  });

  window.mcOpenWhatsAppShareModal({
    title: `Share 2nd Hand: ${it.mobileName}`,
    text,
    phoneNumbers: phones,
    files,
    dossierBuilder: () => buildSecondHandCombinedDossierPng(it),
    filenameBase: `${it.mobileName || "2ndHand"}_${it.buyerName || it.sellerName || "Record"}`
  });
};

window.mcSave2ndHandPhoto = async function (id, field, inputEl) {
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;
  const compressed = await mcCompressImageFile(file, 900, 0.8);
  const list = getSecondHandPhones();
  const idx = list.findIndex((x) => x.id === id);
  if (idx === -1) return;
  const it = normalizeSecondHandItem(list[idx]);
  if (field === "billPhoto") {
    it.buyerDocs.bill.push(compressed);
    it.billPhoto = compressed;
  } else if (field === "facePhoto") {
    it.buyerDocs.face.push(compressed);
    it.facePhoto = compressed;
  } else {
    it[field] = compressed;
  }
  list[idx] = it;
  saveSecondHandPhones(list, it);
  renderSecondHandWorkspace();
  enforceTop5RowsLimit();
};

window.mcOpen2ndHandDocsModal = function (id, party = "seller", docKey = "govtId") {
  const old = document.getElementById("mc-sh-docs-modal");
  if (old) old.remove();

  const list = getSecondHandPhones();
  const rawIdx = list.findIndex((x) => x.id === id);
  if (rawIdx === -1) return;
  const it = normalizeSecondHandItem(list[rawIdx]);
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;

  const isSeller = party === "seller";
  const docsObj = isSeller ? it.sellerDocs : it.buyerDocs;
  const photos = docsObj[docKey] || [];
  const partyLabel = isSeller ? `Seller: ${it.sellerName || "Unknown"}` : `Buyer: ${it.buyerName || "Pending"}`;
  const idNoField = isSeller ? "sellerGovtIdNo" : "buyerGovtIdNo";
  const activeBucketCfg = SH_DOC_BUCKETS.find((b) => b.key === docKey) || SH_DOC_BUCKETS[0];

  const sellerTotal = SH_DOC_BUCKETS.reduce((s, b) => s + it.sellerDocs[b.key].length, 0);
  const buyerTotal = SH_DOC_BUCKETS.reduce((s, b) => s + it.buyerDocs[b.key].length, 0);

  const modal = document.createElement("div");
  modal.id = "mc-sh-docs-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.style.cssText =
    "position:fixed; inset:0; z-index:10095; display:flex; align-items:center; justify-content:center; background:rgba(9,12,24,0.78); backdrop-filter:blur(7px); padding:12px; overflow-y:auto;";

  modal.innerHTML = `
    <div style="max-width:540px; width:100%; max-height:92vh; overflow-y:auto; border-radius:22px; padding:18px;
      background:${dark ? "#111629" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"};
      border:1.5px solid rgba(99,102,241,0.4); box-shadow:0 26px 64px rgba(0,0,0,0.55);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:12px;">
        <div>
          <h3 style="margin:0 0 2px; font-size:17px; font-weight:800;">${mcEscapeHtml(it.mobileName)}</h3>
          <div style="font-size:12px; color:${dark ? "#94a3b8" : "#64748b"};">${it.imei ? `IMEI: ${mcEscapeHtml(it.imei)} · ` : ""}${mcEscapeHtml(partyLabel)}</div>
        </div>
        <button type="button" id="mc-sh-docs-close" style="border:1px solid ${dark ? "#334155" : "#e2e8f0"}; width:34px; height:34px; border-radius:10px; background:${dark ? "#1e293b" : "#f8fafc"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:800; cursor:pointer;">✕</button>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; padding:4px; border-radius:12px; background:${dark ? "#0f172a" : "#f1f5f9"}; margin-bottom:12px;">
        <button type="button" onclick="window.mcOpen2ndHandDocsModal('${id}', 'seller', '${docKey}')"
          style="padding:9px 10px; border-radius:9px; border:none; cursor:pointer; font-weight:800; font-size:12.5px;
          background:${isSeller ? "#0f766e" : "transparent"}; color:${isSeller ? "#fff" : (dark ? "#cbd5e1" : "#475569")};">
          Seller (${sellerTotal})
        </button>
        <button type="button" onclick="window.mcOpen2ndHandDocsModal('${id}', 'buyer', '${docKey}')"
          style="padding:9px 10px; border-radius:9px; border:none; cursor:pointer; font-weight:800; font-size:12.5px;
          background:${!isSeller ? "#0f766e" : "transparent"}; color:${!isSeller ? "#fff" : (dark ? "#cbd5e1" : "#475569")};">
          Buyer (${buyerTotal})
        </button>
      </div>

      <div style="display:flex; gap:6px; overflow-x:auto; padding-bottom:8px; margin-bottom:10px; border-bottom:1px solid ${dark ? "rgba(148,163,184,0.2)" : "#e2e8f0"};">
        ${SH_DOC_BUCKETS.map((b) => {
          const cnt = docsObj[b.key].length;
          const active = docKey === b.key;
          return `
            <button type="button" onclick="window.mcOpen2ndHandDocsModal('${id}', '${party}', '${b.key}')"
              style="flex:0 0 auto; border:none; padding:7px 11px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer;
              background:${active ? "#0f766e" : (dark ? "#1e293b" : "#f1f5f9")}; color:${active ? "#fff" : (dark ? "#e2e8f0" : "#0f172a")};">
              ${b.label} (${cnt})
            </button>`;
        }).join("")}
      </div>

      ${docKey === "govtId" ? `
        <div style="display:flex; gap:6px; margin-bottom:12px; align-items:center;">
          <input type="text" id="mc-sh-doc-idno-input" value="${mcEscapeHtml(it[idNoField] || "")}"
            placeholder="${isSeller ? "Seller" : "Buyer"} Govt ID Number (Aadhaar / PAN / DL)..."
            style="flex:1; padding:9px 11px; border-radius:11px; border:1.5px solid #6366f1; font-weight:800; font-size:12.5px;" />
          <button type="button" id="mc-sh-save-idno-btn"
            style="border:none; padding:9px 14px; border-radius:11px; background:#4f46e5; color:#fff; font-weight:900; font-size:12px; cursor:pointer; white-space:nowrap;">
            💾 Save ID #
          </button>
        </div>
      ` : ""}

      ${docKey === "sign" ? `
        <div style="margin-bottom:12px; padding:10px; border-radius:14px; background:${dark ? "rgba(30,41,59,0.7)" : "#fffbeb"}; border:1px solid rgba(217,119,6,0.35);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="font-size:11.5px;">✍️ Draw ${isSeller ? "Seller" : "Buyer"} Signature Here:</strong>
            <div style="display:flex; gap:6px;">
              <button type="button" id="mc-sh-sign-clear" style="border:1px solid #dc2626; background:#fef2f2; color:#dc2626; padding:4px 9px; border-radius:7px; font-size:11px; font-weight:800; cursor:pointer;">Clear</button>
              <button type="button" id="mc-sh-sign-save" style="border:none; background:#16a34a; color:#fff; padding:4px 10px; border-radius:7px; font-size:11px; font-weight:900; cursor:pointer;">✅ Save Sign</button>
            </div>
          </div>
          <canvas id="mc-sh-sign-canvas" width="460" height="120" style="width:100%; height:120px; background:#fff; border:1.5px solid #94a3b8; border-radius:10px; touch-action:none; cursor:crosshair; display:block;"></canvas>
        </div>
      ` : ""}

      <div style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
        <label style="flex:1; min-width:130px; text-align:center; padding:10px 12px; border-radius:11px; background:#0f766e; color:#fff; font-weight:800; font-size:12.5px; cursor:pointer;">
          Take Photo
          <input type="file" id="mc-sh-doc-capture" accept="image/*" capture="${activeBucketCfg.capture}" style="display:none;" />
        </label>
        <label style="flex:1; min-width:130px; text-align:center; padding:10px 12px; border-radius:11px; border:1px solid ${dark ? "#334155" : "#cbd5e1"}; background:${dark ? "#1e293b" : "#f8fafc"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:700; font-size:12.5px; cursor:pointer;">
          Upload Photo
          <input type="file" id="mc-sh-doc-upload" accept="image/*" multiple style="display:none;" />
        </label>
      </div>

      <div style="display:grid; grid-template-columns:1fr; gap:10px; margin-bottom:12px;">
        ${photos.length ? photos.map((src, pIdx) => `
          <div style="border:1px solid ${dark ? "rgba(148,163,184,0.25)" : "#e2e8f0"}; border-radius:12px; overflow:hidden; background:${dark ? "#0b0f1d" : "#f8fafc"};">
            <img src="${src}" style="width:100%; max-height:240px; object-fit:contain; display:block;" />
            <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:${dark ? "#1e293b" : "#fff"};">
              <button type="button" id="mc-sh-photo-wa-${pIdx}" data-pidx="${pIdx}" style="border:none; padding:5px 10px; border-radius:8px; background:#16a34a; color:#fff; font-size:11.5px; font-weight:700; cursor:pointer;">WhatsApp</button>
              <div style="display:flex; gap:12px; align-items:center;">
                <a href="${src}" download="${mcEscapeHtml(it.mobileName || "Phone")}_${party}_${docKey}_${pIdx + 1}.png" style="font-size:11.5px; font-weight:700; color:#0f766e; text-decoration:none;">Save</a>
                <button type="button" onclick="window.mcDelete2ndHandDocPhoto('${id}', '${party}', '${docKey}', ${pIdx})" style="border:none; background:none; color:#ef4444; font-size:11.5px; font-weight:700; cursor:pointer;">Delete</button>
              </div>
            </div>
          </div>
        `).join("") : `<div style="padding:18px; text-align:center; font-size:12.5px; color:${dark ? "#94a3b8" : "#64748b"}; border:1px dashed ${dark ? "rgba(148,163,184,0.3)" : "#cbd5e1"}; border-radius:12px;">No ${activeBucketCfg.shortLabel} added yet.</div>`}
      </div>

      <button type="button" onclick="window.mcShare2ndHandWhatsApp('${id}')"
        style="width:100%; padding:11px; border-radius:11px; border:none; background:#16a34a; color:#fff; font-weight:800; font-size:13px; cursor:pointer;">
        Share on WhatsApp
      </button>
    </div>
  `;

  document.body.appendChild(modal);
  let removeSignListener = null;
  const closeDocsModal = () => {
    if (typeof removeSignListener === "function") removeSignListener();
    modal.remove();
  };
  document.getElementById("mc-sh-docs-close").onclick = closeDocsModal;
  modal.addEventListener("click", (ev) => { if (ev.target === modal) closeDocsModal(); });

  const saveIdBtn = document.getElementById("mc-sh-save-idno-btn");
  if (saveIdBtn) {
    saveIdBtn.onclick = () => {
      const val = (document.getElementById("mc-sh-doc-idno-input").value || "").trim();
      const fresh = getSecondHandPhones();
      const fIdx = fresh.findIndex((x) => x.id === id);
      if (fIdx !== -1) {
        const norm = normalizeSecondHandItem(fresh[fIdx]);
        norm[idNoField] = val;
        fresh[fIdx] = norm;
        saveSecondHandPhones(fresh, norm);
        renderSecondHandWorkspace();
        window.mcOpen2ndHandDocsModal(id, party, docKey);
      }
    };
  }

  if (docKey === "sign") {
    const canvas = document.getElementById("mc-sh-sign-canvas");
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1e3a8a";
    let drawing = false;
    let hasSig = false;
    const getPos = (e) => {
      const r = canvas.getBoundingClientRect();
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      const cy = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: ((cx - r.left) / r.width) * canvas.width, y: ((cy - r.top) / r.height) * canvas.height };
    };
    const start = (e) => { e.preventDefault(); drawing = true; hasSig = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
    const move = (e) => { if (!drawing) return; e.preventDefault(); const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
    const end = () => { drawing = false; };
    canvas.addEventListener("mousedown", start);
    canvas.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    removeSignListener = () => window.removeEventListener("mouseup", end);
    canvas.addEventListener("touchstart", start, { passive: false });
    canvas.addEventListener("touchmove", move, { passive: false });
    canvas.addEventListener("touchend", end);

    document.getElementById("mc-sh-sign-clear").onclick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasSig = false;
    };
    document.getElementById("mc-sh-sign-save").onclick = () => {
      if (!hasSig) return;
      const sigData = canvas.toDataURL("image/png");
      const fresh = getSecondHandPhones();
      const fIdx = fresh.findIndex((x) => x.id === id);
      if (fIdx !== -1) {
        const norm = normalizeSecondHandItem(fresh[fIdx]);
        norm[isSeller ? "sellerDocs" : "buyerDocs"].sign.push(sigData);
        if (!isSeller) norm.buyerSign = sigData;
        fresh[fIdx] = norm;
        saveSecondHandPhones(fresh, norm);
        renderSecondHandWorkspace();
        if (typeof removeSignListener === "function") removeSignListener();
        window.mcOpen2ndHandDocsModal(id, party, "sign");
      }
    };
  }

  const handleFiles = async (ev) => {
    const files = Array.from(ev.target.files || []);
    if (!files.length) return;
    const added = [];
    for (const f of files) {
      added.push(await mcCompressImageFile(f, 900, 0.8));
    }
    const fresh = getSecondHandPhones();
    const fIdx = fresh.findIndex((x) => x.id === id);
    if (fIdx !== -1) {
      const norm = normalizeSecondHandItem(fresh[fIdx]);
      const bucketArr = norm[isSeller ? "sellerDocs" : "buyerDocs"][docKey];
      bucketArr.push(...added);
      if (!isSeller && docKey === "bill") norm.billPhoto = added[added.length - 1];
      if (!isSeller && docKey === "face") norm.facePhoto = added[added.length - 1];
      fresh[fIdx] = norm;
      saveSecondHandPhones(fresh, norm);
      renderSecondHandWorkspace();
      window.mcOpen2ndHandDocsModal(id, party, docKey);
    }
  };

  document.getElementById("mc-sh-doc-capture").addEventListener("change", handleFiles);
  document.getElementById("mc-sh-doc-upload").addEventListener("change", handleFiles);

  photos.forEach((src, pIdx) => {
    const btn = document.getElementById(`mc-sh-photo-wa-${pIdx}`);
    if (btn) {
      btn.onclick = () => {
        const f = mcDataUrlToFile(src, `${it.mobileName || "Phone"}_${party}_${docKey}_${pIdx + 1}.png`);
        const phones = [];
        const targetPhone = isSeller ? it.sellerMobile : it.buyerMobile;
        if (targetPhone) phones.push({ label: isSeller ? (it.sellerName || "Seller") : (it.buyerName || "Buyer"), phone: targetPhone });
        window.mcOpenWhatsAppShareModal({
          title: `${isSeller ? "Seller" : "Buyer"} ${activeBucketCfg.shortLabel} — ${it.mobileName}`,
          text: buildSecondHandWhatsAppText(it),
          phoneNumbers: phones,
          files: f ? [f] : [],
          filenameBase: `${it.mobileName || "2ndHand"}_${party}_${docKey}`
        });
      };
    }
  });
};

window.mcDelete2ndHandDocPhoto = function (id, party, docKey, photoIdx) {
  if (typeof window.mcCanPerform === "function" && !window.mcCanPerform("canDelete")) {
    if (typeof showBrandAlert === "function") showBrandAlert("Only Admin can delete saved document photos.", "Admin Only", "🔒");
    return;
  }
  if (!confirm("Delete this document photo?")) return;
  const fresh = getSecondHandPhones();
  const fIdx = fresh.findIndex((x) => x.id === id);
  if (fIdx === -1) return;
  const norm = normalizeSecondHandItem(fresh[fIdx]);
  const arr = norm[party === "seller" ? "sellerDocs" : "buyerDocs"][docKey];
  arr.splice(photoIdx, 1);
  if (party === "buyer" && docKey === "bill") norm.billPhoto = arr[arr.length - 1] || "";
  if (party === "buyer" && docKey === "face") norm.facePhoto = arr[arr.length - 1] || "";
  if (party === "buyer" && docKey === "sign") norm.buyerSign = arr[arr.length - 1] || "";
  fresh[fIdx] = norm;
  saveSecondHandPhones(fresh, norm);
  renderSecondHandWorkspace();
  window.mcOpen2ndHandDocsModal(id, party, docKey);
};

function renderSecondHandWorkspace() {
  const view = document.getElementById("mc-secondhand-view");
  if (!view) return;
  const items = getSecondHandPhones().map(normalizeSecondHandItem);
  const todayIso = shTodayIso();
  const yesterdayIso = shYesterdayIso();
  const activeIso = mcShDateFilterIso || "";
  const profitTargetIso = activeIso || todayIso;
  const activeProfit = items.reduce(
    (acc, it) =>
      it.status === "SOLD" && shDateToIso(it.soldDate) === profitTargetIso
        ? acc + (Number(it.sellPrice || 0) - Number(it.price || 0))
        : acc,
    0
  );
  const profitLabel = !activeIso
    ? "Today"
    : activeIso === todayIso
    ? "Today"
    : activeIso === yesterdayIso
    ? "Yesterday"
    : shIsoToDisplay(activeIso);
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const borderCol = dark ? "#1f2937" : "#e2e8f0";
  const subBg = dark ? "#0f172a" : "#f8fafc";
  const activePillBg = "var(--primary, #0f766e)";
  const pillStyle = (isActive) =>
    `border:1px solid ${isActive ? activePillBg : borderCol}; background:${isActive ? activePillBg : subBg}; color:${isActive ? "#fff" : (dark ? "#e2e8f0" : "#334155")}; padding:6px 11px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer; white-space:nowrap;`;

  const boughtCountOnDate = activeIso ? items.filter((it) => shDateToIso(it.date) === activeIso).length : 0;
  const soldCountOnDate = activeIso ? items.filter((it) => it.status === "SOLD" && shDateToIso(it.soldDate) === activeIso).length : 0;

  const inStockItems = items.filter((it) => it.status !== "SOLD");
  const soldItems = items.filter((it) => it.status === "SOLD");
  const inStockValue = inStockItems.reduce((acc, it) => acc + (Number(it.price) || 0), 0);
  const micSvgSm = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="17" x2="12" y2="21"/><line x1="8" y1="21" x2="16" y2="21"/></svg>`;

  view.innerHTML = `
    <div style="background:${dark ? "#111827" : "#fff"}; border:1px solid ${borderCol}; border-radius:18px; padding:14px; padding-bottom:28px; margin-bottom:88px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px;">
        <div style="min-width:0;">
          <h2 style="margin:0; font-size:18px; font-weight:800;">2nd Hand Phones</h2>
          <div id="mc-sh-count-sub" style="font-size:12px; color:${dark ? "#94a3b8" : "#64748b"}; margin-top:1px;">${items.length} phone${items.length === 1 ? "" : "s"} · Tap row to sell</div>
        </div>
        <button type="button" id="mc-sh-profit-earnings-btn" class="mc-sh-profit-box" title="View past days earnings"
          style="padding:6px 11px; border-radius:12px; background:${dark ? "rgba(5,150,105,0.16)" : "#f0fdf4"}; border:1px solid ${dark ? "rgba(16,185,129,0.35)" : "#bbf7d0"}; text-align:right; flex-shrink:0; font-variant-numeric:tabular-nums; cursor:pointer; color:inherit;">
          <div style="font-size:9.5px; font-weight:800; color:${dark ? "#6ee7b7" : "#065f46"}; text-transform:uppercase;">${profitLabel} ↗</div>
          <div style="font-size:15px; font-weight:800; color:${activeProfit >= 0 ? "#059669" : "#dc2626"};">${activeProfit >= 0 ? "+" : ""}₹${activeProfit.toLocaleString("en-IN")}</div>
        </button>
      </div>
      <!-- Total Stock Summary Strip -->
      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:7px; margin-bottom:12px; font-variant-numeric:tabular-nums;">
        <div style="padding:8px 9px; border-radius:11px; background:${subBg}; border:1px solid ${borderCol}; text-align:center;">
          <div style="font-size:10px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"}; text-transform:uppercase;">In Stock</div>
          <div style="font-size:14.5px; font-weight:800; color:#059669; margin-top:1px;">${inStockItems.length} pcs</div>
        </div>
        <div class="mc-cost-sensitive" style="padding:8px 9px; border-radius:11px; background:${subBg}; border:1px solid ${borderCol}; text-align:center;">
          <div style="font-size:10px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"}; text-transform:uppercase;">Stock Value</div>
          <div style="font-size:14.5px; font-weight:800; color:${dark ? "#f8fafc" : "#0f172a"}; margin-top:1px;">₹${inStockValue.toLocaleString("en-IN")}</div>
        </div>
        <button type="button" id="mc-sh-open-sold-modal-btn" title="View all sold 2nd hand phones & dates"
          style="padding:8px 9px; border-radius:11px; background:${dark ? "rgba(217,119,6,0.16)" : "#fffbeb"}; border:1.5px solid ${dark ? "rgba(245,158,11,0.5)" : "#fcd34d"}; text-align:center; cursor:pointer; color:inherit;">
          <div style="font-size:10px; font-weight:800; color:${dark ? "#fcd34d" : "#92400e"}; text-transform:uppercase;">Sold ↗</div>
          <div style="font-size:14.5px; font-weight:800; color:#d97706; margin-top:1px;">${soldItems.length} pcs</div>
        </button>
      </div>
      <div style="display:flex; gap:8px; margin-bottom:10px; align-items:center;">
        <input type="search" id="mc-sh-search" placeholder="Search model, IMEI, name, or phone #"
          style="flex:1; min-width:0; padding:10px 14px; border-radius:999px; border:1px solid ${borderCol}; background:${dark ? "#0f172a" : "#f1f5f9"}; font-weight:500; font-size:13.5px;" />
        <button type="button" onclick="window.mcShScanImeiPrompt('search')" title="Scan IMEI number or barcode" aria-label="Scan IMEI"
          style="border:1px solid ${borderCol}; cursor:pointer; width:42px; height:42px; border-radius:50%; background:${dark ? "#1e293b" : "#f8fafc"}; color:var(--primary, #0f766e); display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        </button>
        <button type="button" id="mc-sh-toggle-form-btn" title="${mcShFormOpen ? "Close form" : "Add 2nd hand phone"}" aria-label="${mcShFormOpen ? "Close form" : "Add 2nd hand phone"}"
          style="border:none; cursor:pointer; width:42px; height:42px; border-radius:50%; background:var(--primary, #0f766e); color:#fff; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; font-size:20px; font-weight:700; box-shadow:0 4px 12px color-mix(in srgb, var(--primary, #0f766e) 35%, transparent);">
          ${mcShFormOpen ? "✕" : "+"}
        </button>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:${activeIso || mcShDatePickerOpen ? "8px" : "12px"};">
        <button type="button" class="mc-sh-date-pill" data-iso="" style="${pillStyle(!activeIso)}">All Dates</button>
        <button type="button" class="mc-sh-date-pill" data-iso="${todayIso}" style="${pillStyle(activeIso === todayIso)}">Today</button>
        <button type="button" class="mc-sh-date-pill" data-iso="${yesterdayIso}" style="${pillStyle(activeIso === yesterdayIso)}">Yesterday</button>
        <button type="button" id="mc-sh-other-date-btn" style="${pillStyle(mcShDatePickerOpen || (activeIso && activeIso !== todayIso && activeIso !== yesterdayIso))}">
          ${activeIso && activeIso !== todayIso && activeIso !== yesterdayIso ? `📅 ${shIsoToDisplay(activeIso)}` : "📅 Pick Date"}
        </button>
        ${mcShDatePickerOpen ? `<input type="date" id="mc-sh-date-picker" value="${activeIso || todayIso}" style="padding:5px 10px; border-radius:999px; border:1px solid ${activePillBg}; background:${dark ? "#0f172a" : "#fff"}; color:inherit; font-size:12px; font-weight:700;" />` : ""}
      </div>
      ${activeIso ? `
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:12px; padding:7px 10px; border-radius:11px; background:${subBg}; border:1px solid ${borderCol};">
          <span style="font-size:11px; font-weight:800; color:${dark ? "#94a3b8" : "#64748b"}; margin-right:2px;">${shIsoToDisplay(activeIso)}:</span>
          <button type="button" class="mc-sh-mode-pill" data-mode="all" style="${pillStyle(mcShDateFilterMode === "all")} padding:4px 9px; font-size:11px;">Both (${new Set([...items.filter((i) => shDateToIso(i.date) === activeIso).map((i) => i.id), ...items.filter((i) => i.status === "SOLD" && shDateToIso(i.soldDate) === activeIso).map((i) => i.id)]).size})</button>
          <button type="button" class="mc-sh-mode-pill" data-mode="bought" style="${pillStyle(mcShDateFilterMode === "bought")} padding:4px 9px; font-size:11px;">Bought (${boughtCountOnDate})</button>
          <button type="button" class="mc-sh-mode-pill" data-mode="sold" style="${pillStyle(mcShDateFilterMode === "sold")} padding:4px 9px; font-size:11px;">Sold (${soldCountOnDate})</button>
        </div>
      ` : ""}
      <form id="mc-sh-form" style="display:${mcShFormOpen ? "grid" : "none"}; padding:14px; border-radius:12px; background:${subBg}; border:1px solid ${borderCol}; margin-bottom:14px; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:10px;">
        <button type="button" onclick="window.mcShVoiceFillForm()"
          style="grid-column:1/-1; min-height:42px; padding:9px 14px; border-radius:10px; border:1px solid rgba(15,118,110,0.35); background:${dark ? "rgba(15,118,110,0.18)" : "#ecfdf5"}; color:${dark ? "#6ee7b7" : "#0f766e"}; font-weight:800; font-size:13px; display:flex; align-items:center; justify-content:center; gap:7px; cursor:pointer;">
          ${micSvgSm} <span>Voice Fill (Model · IMEI · Price)</span>
        </button>
        <div style="display:flex; gap:6px; align-items:stretch;">
          <input type="text" id="sh-mobile-name" required placeholder="Mobile Model Name *" style="flex:1; min-width:0;" />
          <button type="button" onclick="window.mcStartVoiceSearch && window.mcStartVoiceSearch('sh-mobile-name')" title="Speak model name" aria-label="Speak model name"
            style="border:1px solid ${borderCol}; cursor:pointer; width:40px; border-radius:10px; background:${dark ? "#1e293b" : "#fff"}; color:var(--primary, #0f766e); display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">${micSvgSm}</button>
        </div>
        <div style="display:flex; gap:6px; align-items:stretch;">
          <input type="text" id="sh-imei" maxlength="15" inputmode="numeric" placeholder="IMEI 1 (15 digits)" style="flex:1; min-width:0; font-variant-numeric:tabular-nums;" />
          <button type="button" onclick="window.mcStartVoiceSearch && window.mcStartVoiceSearch('sh-imei', { digitsOnly: true })" title="Speak IMEI 1 digits" aria-label="Speak IMEI 1 digits"
            style="border:1px solid ${borderCol}; cursor:pointer; width:38px; border-radius:10px; background:${dark ? "#1e293b" : "#fff"}; color:var(--primary, #0f766e); display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">${micSvgSm}</button>
          <button type="button" onclick="window.mcShScanImeiPrompt('form')" title="Scan IMEI 1 & 2"
            style="border:none; cursor:pointer; padding:0 11px; border-radius:10px; background:#1d4ed8; color:#fff; font-weight:700; font-size:12px; white-space:nowrap;">📷 Scan</button>
        </div>
        <div style="display:flex; gap:6px; align-items:stretch;">
          <input type="text" id="sh-imei-2" maxlength="15" inputmode="numeric" placeholder="IMEI 2 (auto-fills / optional)" style="flex:1; min-width:0; font-variant-numeric:tabular-nums;" />
          <button type="button" onclick="window.mcStartVoiceSearch && window.mcStartVoiceSearch('sh-imei-2', { digitsOnly: true })" title="Speak IMEI 2 digits" aria-label="Speak IMEI 2 digits"
            style="border:1px solid ${borderCol}; cursor:pointer; width:38px; border-radius:10px; background:${dark ? "#1e293b" : "#fff"}; color:var(--primary, #0f766e); display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">${micSvgSm}</button>
        </div>
        <div style="display:flex; gap:6px; align-items:stretch;">
          <input type="number" id="sh-buy-price" required placeholder="Buy Price ₹ *" style="flex:1; min-width:0;" />
          <button type="button" onclick="window.mcStartVoiceSearch && window.mcStartVoiceSearch('sh-buy-price', { digitsOnly: true })" title="Speak buy price" aria-label="Speak buy price"
            style="border:1px solid ${borderCol}; cursor:pointer; width:40px; border-radius:10px; background:${dark ? "#1e293b" : "#fff"}; color:var(--primary, #0f766e); display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">${micSvgSm}</button>
        </div>
        <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
          Bought Date (when seller sold to you · dd/mm/yyyy)
          <input type="date" id="sh-buy-date" value="${todayIso}" required style="font-size:13px; font-weight:700;" />
        </label>
        <details style="grid-column:1/-1; border:1px dashed ${borderCol}; border-radius:10px; padding:8px 10px;">
          <summary style="font-size:12px; font-weight:700; color:${dark ? "#94a3b8" : "#475569"}; cursor:pointer;">+ Seller Details (Optional — for KYC / Bill)</summary>
          <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:8px; margin-top:8px;">
            <div style="display:flex; gap:6px; align-items:stretch;">
              <input type="text" id="sh-seller-name" placeholder="Seller Name (Optional)" style="flex:1; min-width:0;" />
              <button type="button" onclick="window.mcStartVoiceSearch && window.mcStartVoiceSearch('sh-seller-name')" title="Speak seller name"
                style="border:1px solid ${borderCol}; cursor:pointer; width:38px; border-radius:10px; background:${dark ? "#1e293b" : "#fff"}; color:var(--primary, #0f766e); display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">${micSvgSm}</button>
            </div>
            <input type="tel" id="sh-seller-mobile" maxlength="10" placeholder="Seller Mobile (10 digits)" />
            <input type="text" id="sh-seller-govt-id" placeholder="Seller Govt ID # (Optional)" />
          </div>
        </details>
        <button type="submit" style="grid-column:1/-1; min-height:44px; padding:10px; border-radius:10px; border:none; background:#0f766e; color:#fff; font-weight:700; cursor:pointer;">➕ Save Purchased Phone</button>
      </form>
      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; font-size:12.5px;">
          <thead>
            <tr style="border-bottom:1px solid ${borderCol}; text-align:left; font-size:11px;">
              <th style="padding:8px;">STATUS</th>
              <th style="padding:8px;">SELLER</th>
              <th style="padding:8px;">BUYER</th>
              <th style="padding:8px;">MODEL & IMEI</th>
              <th style="padding:8px;">PRICE / PROFIT</th>
              <th style="padding:8px;">KYC DOCS & FORM</th>
              <th style="padding:8px;">ACTION</th>
            </tr>
          </thead>
          <tbody id="mc-sh-tbody"></tbody>
        </table>
      </div>
    </div>
  `;

  const soldModalBtn = document.getElementById("mc-sh-open-sold-modal-btn");
  if (soldModalBtn) {
    soldModalBtn.onclick = () => window.mcOpen2ndHandSoldHistoryModal();
  }

  const shEarningsBtn = document.getElementById("mc-sh-profit-earnings-btn");
  if (shEarningsBtn) {
    shEarningsBtn.onclick = () => window.mcOpenDailyEarningsModal?.("secondhand");
  }

  const toggleShBtn = document.getElementById("mc-sh-toggle-form-btn");
  if (toggleShBtn) {
    toggleShBtn.onclick = () => {
      mcShFormOpen = !mcShFormOpen;
      renderSecondHandWorkspace();
    };
  }

  const renderDocPills = (it, party) => {
    const docs = party === "seller" ? it.sellerDocs : it.buyerDocs;
    return SH_DOC_BUCKETS.map((b) => {
      const cnt = (docs[b.key] || []).length;
      const bg = cnt ? "#dcfce7" : (party === "seller" ? "#e0f2fe" : "#f1f5f9");
      const fg = cnt ? "#166534" : (party === "seller" ? "#0369a1" : "#334155");
      const icon =
        b.key === "govtId"
          ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2"/><line x1="13" y1="10" x2="18" y2="10"/><line x1="13" y1="14" x2="17" y2="14"/></svg>`
          : b.key === "sign"
          ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`
          : b.key === "bill"
          ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`
          : b.key === "face"
          ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`
          : `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`;
      const clickHandler = b.key === "form"
        ? `event.stopPropagation(); window.mcOpen2ndHandBuyerForm('${it.id}','${party}')`
        : `event.stopPropagation(); window.mcOpen2ndHandDocsModal('${it.id}','${party}','${b.key}')`;
      return `<button type="button" onclick="${clickHandler}"
        style="border:none; cursor:pointer; font-size:11px; padding:5px 8px; border-radius:7px; background:${bg}; color:${fg}; font-weight:700; white-space:nowrap; display:inline-flex; align-items:center; gap:4px;">
        ${icon} <span>${b.shortLabel}${cnt ? ` (${cnt})` : ""}</span>
      </button>`;
    }).join("");
  };

  view.querySelectorAll(".mc-sh-date-pill").forEach((btn) => {
    btn.onclick = () => {
      mcShDateFilterIso = btn.dataset.iso || "";
      if (!mcShDateFilterIso) mcShDateFilterMode = "all";
      mcShDatePickerOpen = false;
      renderSecondHandWorkspace();
    };
  });
  const otherDateBtn = document.getElementById("mc-sh-other-date-btn");
  if (otherDateBtn) {
    otherDateBtn.onclick = () => {
      if (typeof window.mcOpenCalendarPicker === "function") {
        window.mcOpenCalendarPicker({
          value: mcShDateFilterIso || shTodayIso(),
          required: false,
          title: "Filter 2nd Hand by Date",
          onSelect: (iso) => {
            mcShDateFilterIso = iso || "";
            mcShDatePickerOpen = false;
            renderSecondHandWorkspace();
          }
        });
      } else {
        mcShDatePickerOpen = !mcShDatePickerOpen;
        renderSecondHandWorkspace();
      }
    };
  }
  const datePickerEl = document.getElementById("mc-sh-date-picker");
  if (datePickerEl) {
    datePickerEl.onchange = (e) => {
      mcShDateFilterIso = e.target.value || "";
      renderSecondHandWorkspace();
    };
  }
  view.querySelectorAll(".mc-sh-mode-pill").forEach((btn) => {
    btn.onclick = () => {
      mcShDateFilterMode = btn.dataset.mode || "all";
      renderSecondHandWorkspace();
    };
  });

  const paintRows = (query = "") => {
    const q = query.trim().toLowerCase();
    const filtered = items.filter((it) => {
      const isSold = it.status === "SOLD";
      if (activeIso) {
        const boughtMatch = shDateToIso(it.date) === activeIso;
        const soldMatch = isSold && shDateToIso(it.soldDate) === activeIso;
        if (mcShDateFilterMode === "bought" && !boughtMatch) return false;
        if (mcShDateFilterMode === "sold" && !soldMatch) return false;
        if (mcShDateFilterMode === "all" && !boughtMatch && !soldMatch) return false;
      }
      if (!q) return true;
      const hay = `${it.imei || ""} ${it.imei2 || ""} ${it.sellerName || ""} ${it.buyerName || ""} ${it.sellerMobile || ""} ${it.buyerMobile || ""} ${it.sellerGovtIdNo || ""} ${it.buyerGovtIdNo || ""} ${it.mobileName || ""} ${it.date || ""} ${it.soldDate || ""}`;
      return typeof window.mcSearchMatchesQuery === "function"
        ? window.mcSearchMatchesQuery(hay, query)
        : hay.toLowerCase().includes(q);
    });
    const subEl = document.getElementById("mc-sh-count-sub");
    if (subEl) {
      subEl.textContent = activeIso
        ? `${filtered.length} phone${filtered.length === 1 ? "" : "s"} on ${shIsoToDisplay(activeIso)}`
        : `${filtered.length} phone${filtered.length === 1 ? "" : "s"} · Tap row to sell`;
    }
    document.getElementById("mc-sh-tbody").innerHTML = filtered.length ? filtered.map((it) => {
      const isSold = it.status === "SOLD";
      const profit = Number(it.sellPrice || 0) - Number(it.price || 0);
      return `
        <tr ${!isSold ? `onclick="if(!event.target.closest('button,label,input')) window.mcOpen2ndHandSellModal('${it.id}')"` : ""} style="border-bottom:1px solid ${borderCol}; cursor:${!isSold ? "pointer" : "default"};">
          <td style="padding:8px;"><span style="font-size:10.5px; font-weight:800; color:${isSold ? "#dc2626" : "#059669"};">${isSold ? "● SOLD" : "● IN STOCK"}</span></td>
          <td style="padding:8px;">
            <span style="font-size:9.5px; font-weight:800; opacity:0.65; margin-right:4px;">SELLER:</span>
            <strong>${mcEscapeHtml(it.sellerName || "")}</strong>
            ${it.sellerMobile ? `<div style="font-size:11px;">${mcEscapeHtml(it.sellerMobile)}</div>` : ""}
            ${it.sellerGovtIdNo ? `<div style="font-size:10px; color:#1d4ed8; font-weight:700;">🪪 ${mcEscapeHtml(it.sellerGovtIdNo)}</div>` : ""}
            ${it.date ? `<div style="font-size:10.5px; font-weight:700; color:${dark ? "#94a3b8" : "#475569"}; margin-top:2px;">📅 Bought: ${mcEscapeHtml(it.date)}</div>` : ""}
          </td>
          <td style="padding:8px;">
            <span style="font-size:9.5px; font-weight:800; opacity:0.65; margin-right:4px;">BUYER:</span>
            <strong style="color:#059669;">${mcEscapeHtml(it.buyerName || "Tap row to sell")}</strong>
            ${it.buyerMobile ? `<div style="font-size:11px;">${mcEscapeHtml(it.buyerMobile)}</div>` : ""}
            ${it.buyerGovtIdNo ? `<div style="font-size:10px; color:#059669; font-weight:700;">🪪 ${mcEscapeHtml(it.buyerGovtIdNo)}</div>` : ""}
            ${isSold && it.soldDate ? `<div style="font-size:10.5px; font-weight:700; color:#dc2626; margin-top:2px;">📅 Sold: ${mcEscapeHtml(it.soldDate)}</div>` : ""}
          </td>
          <td style="padding:8px; font-variant-numeric:tabular-nums;"><strong>${mcEscapeHtml(it.mobileName)}</strong><div style="font-size:11px;">IMEI 1: ${mcEscapeHtml(it.imei || "—")}</div>${it.imei2 ? `<div style="font-size:11px; color:${dark ? "#94a3b8" : "#475569"};">IMEI 2: ${mcEscapeHtml(it.imei2)}</div>` : ""}</td>
          <td style="padding:8px; font-variant-numeric:tabular-nums;">
            <span class="mc-cost-sensitive">Buy: ₹${Number(it.price || 0).toLocaleString("en-IN")}</span>
            ${isSold ? `<br/>Sell: ₹${Number(it.sellPrice || 0).toLocaleString("en-IN")}<br/><strong class="mc-cost-sensitive" style="color:${profit >= 0 ? "#059669" : "#dc2626"};">Profit: ${profit >= 0 ? "+" : ""}₹${profit.toLocaleString("en-IN")}</strong>` : ""}
          </td>
          <td style="padding:8px; min-width:155px;">
            <div style="display:flex; flex-direction:column; gap:5px;">
              <button type="button" onclick="event.stopPropagation(); window.mcOpen2ndHandDocsModal('${it.id}','seller','govtId')"
                style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; padding:6px 10px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer; text-align:left;">
                Seller Docs (${SH_DOC_BUCKETS.reduce((s, b) => s + (it.sellerDocs[b.key] || []).length, 0)})
              </button>
              <button type="button" onclick="event.stopPropagation(); window.mcOpen2ndHandDocsModal('${it.id}','buyer','govtId')"
                style="border:1px solid ${borderCol}; background:${subBg}; color:inherit; padding:6px 10px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer; text-align:left;">
                Buyer Docs (${SH_DOC_BUCKETS.reduce((s, b) => s + (it.buyerDocs[b.key] || []).length, 0)})
              </button>
            </div>
          </td>
          <td style="padding:8px;">
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:nowrap;">
              <button type="button" title="Share on WhatsApp" aria-label="Share on WhatsApp" onclick="event.stopPropagation(); window.mcShare2ndHandWhatsApp('${it.id}')" style="border:none; cursor:pointer; width:36px; height:36px; border-radius:10px; background:#25D366; color:#fff; display:inline-flex; align-items:center; justify-content:center; box-shadow:0 2px 6px rgba(37,211,102,0.28);">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.88 11.88 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zm-8.46 18.32h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.64-.23-.37a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.43-9.88 9.88-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.89 6.98c0 5.45-4.43 9.88-9.88 9.88zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"/></svg>
              </button>
              <button type="button" title="Edit date & details" aria-label="Edit date & details" onclick="event.stopPropagation(); window.mcEditSecondHandRecord('${it.id}')" style="border:1px solid ${borderCol}; cursor:pointer; width:36px; height:36px; border-radius:10px; background:${subBg}; color:inherit; display:inline-flex; align-items:center; justify-content:center;">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
              </button>
              <button type="button" title="Hardbook Agreement" aria-label="Hardbook Agreement" onclick="event.stopPropagation(); window.mcOpen2ndHandBuyerForm('${it.id}', '${isSold ? "buyer" : "seller"}')" style="border:1px solid #f59e0b; cursor:pointer; width:36px; height:36px; border-radius:10px; background:#fef3c7; color:#b45309; display:inline-flex; align-items:center; justify-content:center;">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
              </button>
              ${!isSold ? `<button type="button" onclick="event.stopPropagation(); window.mcOpen2ndHandSellModal('${it.id}')" style="border:none; height:36px; padding:0 13px; border-radius:10px; background:var(--primary, #0f766e); color:#fff; font-size:12px; font-weight:800; cursor:pointer;">Sell</button>` : ""}
              <button type="button" class="delete-btn" title="Delete" aria-label="Delete" onclick="event.stopPropagation(); deleteSecondHandRecord('${it.id}')" style="border:1px solid #fecaca; width:36px; height:36px; border-radius:10px; background:#fef2f2; color:#dc2626; display:inline-flex; align-items:center; justify-content:center; cursor:pointer;">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
              </button>
            </div>
          </td>
        </tr>`;
    }).join("") : `<tr><td colspan="7" style="padding:18px; text-align:center; color:#64748b; font-weight:700;">${activeIso ? `No 2nd hand phones ${mcShDateFilterMode === "bought" ? "bought" : mcShDateFilterMode === "sold" ? "sold" : "bought or sold"} on ${shIsoToDisplay(activeIso)}.` : "No matching phones found."}</td></tr>`;
    if (!activeIso) enforceTop5RowsLimit();
  };
  paintRows();
  document.getElementById("mc-sh-search").addEventListener("input", (e) => paintRows(e.target.value));
  document.getElementById("mc-sh-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const submitBtn = formEl.querySelector('button[type="submit"]');
    if (formEl.dataset.mcSaving === "1") return;
    formEl.dataset.mcSaving = "1";
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Saving..."; }

    try {
      const list = getSecondHandPhones();
      const newId = `sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const sellerName = (document.getElementById("sh-seller-name")?.value || "").trim() || "Walk-in Seller";
      const sellerMobile = (document.getElementById("sh-seller-mobile")?.value || "").replace(/\D/g, "").slice(0, 10);
      const mobileName = document.getElementById("sh-mobile-name").value.trim();
      const imeiVal = document.getElementById("sh-imei").value.replace(/\D/g, "").slice(0, 15);
      const imei2Val = (document.getElementById("sh-imei-2")?.value || "").replace(/\D/g, "").slice(0, 15);
      const buyPrice = Number(document.getElementById("sh-buy-price").value || 0);
      const buyDateVal = document.getElementById("sh-buy-date")?.value || todayIso;
      const newRecord = {
        id: newId, status: "IN_STOCK", date: shIsoToDisplay(buyDateVal),
        sellerName,
        sellerMobile,
        sellerGovtIdNo: (document.getElementById("sh-seller-govt-id")?.value || "").trim(),
        sellerDocs: { govtId: [], sign: [], bill: [], face: [], form: [] },
        mobileName,
        imei: imeiVal,
        imei2: imei2Val && imei2Val !== imeiVal ? imei2Val : "",
        price: buyPrice,
        buyerName: "", buyerMobile: "", buyerGovtIdNo: "",
        buyerDocs: { govtId: [], sign: [], bill: [], face: [], form: [] },
        sellPrice: 0, soldDate: "", billPhoto: "", facePhoto: "", buyerSign: ""
      };

      // Only block when the EXACT SAME physical IMEI (12+ digits) already exists — allow buying multiple units of the same model!
      const newImeis = shCleanImeiList(newRecord);
      const dupRecord = newImeis.length
        ? list.find((ex) => {
            const exImeis = shCleanImeiList(ex);
            return exImeis.length && exImeis.some((im) => newImeis.includes(im));
          })
        : null;
      if (dupRecord) {
        const okEdit = typeof window.mcConfirmAction === "function"
          ? await window.mcConfirmAction(
              `This exact IMEI (${dupRecord.imei}${dupRecord.imei2 ? " / " + dupRecord.imei2 : ""}) is already in 2nd Hand (${dupRecord.mobileName})!\n\nOpen the existing record to edit instead of adding a duplicate?`,
              "Yes, Edit",
              { title: "Duplicate IMEI", cancelLabel: "Cancel", tone: "primary" }
            )
          : confirm(`This IMEI already exists (${dupRecord.mobileName}). Edit it instead?`);
        if (okEdit && typeof window.mcEditSecondHandRecord === "function") {
          mcShFormOpen = false;
          window.mcEditSecondHandRecord(dupRecord.id);
        } else {
          window.mcShowToast?.("Duplicate IMEI blocked.", true);
        }
        return;
      }

      list.unshift(newRecord);
      saveSecondHandPhones(list, newRecord);
      if (typeof window.mcAutoCreateBillFromExternal === "function") {
        try {
          const imeiNote = [imeiVal ? `IMEI: ${imeiVal}` : "", newRecord.imei2 ? `IMEI2: ${newRecord.imei2}` : ""].filter(Boolean).join(" · ");
          const savedTx = await window.mcAutoCreateBillFromExternal({
            type: "purchase",
            partyName: sellerName,
            partyPhone: sellerMobile,
            items: [{ name: `${mobileName} (2nd Hand)`, qty: 1, rate: buyPrice }],
            totalAmount: buyPrice,
            paymentMethod: "Cash",
            txDate: shIsoToDisplay(buyDateVal),
            notes: `2nd Hand Phone Purchase${imeiNote ? ` · ${imeiNote}` : ""} [REF:${newId}]`
          });
          if (savedTx?.id) setShTxLink(savedTx.id, newId);
          if (savedTx?.billNumber && typeof window.mcShowToast === "function") {
            window.mcShowToast(`Saved & Purchase Bill ${savedTx.billNumber} (${savedTx.txDate}) created`);
          }
        } catch {}
      }
      mcShFormOpen = false;
      renderSecondHandWorkspace();
    } finally {
      formEl.dataset.mcSaving = "0";
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "➕ Save Purchased Phone"; }
    }
  });
}

window.mcShVoiceFillForm = function () {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast("Voice fill works in Chrome / Android. Tap field mic or use keyboard mic.", true);
    }
    return;
  }
  const rec = new SpeechRec();
  rec.lang = localStorage.getItem("mc_voice_lang_v1") || "hi-IN";
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  if (typeof window.mcShowToast === "function") {
    window.mcShowToast("🎤 Speak Hindi or English: e.g. \"Samsung A54 price 16500\"");
  }
  rec.onresult = (event) => {
    const rawSpoken = String(event.results?.[0]?.[0]?.transcript || "").trim();
    const raw = typeof window.mcNormalizeVoiceText === "function"
      ? window.mcNormalizeVoiceText(rawSpoken, { forSearch: false })
      : rawSpoken;
    if (!raw) return;
    let remaining = raw;
    const imeiFound = shExtractBestImei15(raw);
    if (imeiFound) {
      const imeiEl = document.getElementById("sh-imei");
      if (imeiEl) imeiEl.value = imeiFound;
      remaining = remaining.replace(/\d[\d\s\-]{12,22}\d/g, " ");
    }
    const priceMatch = remaining.match(/(?:price|rate|buy|rupees|rs|₹|for)\s*(\d[\d,]*)/i) || remaining.match(/\b(\d{3,6})\b/);
    if (priceMatch) {
      const pVal = priceMatch[1].replace(/,/g, "");
      const pEl = document.getElementById("sh-buy-price");
      if (pEl && Number(pVal) > 0) {
        pEl.value = pVal;
        remaining = remaining.replace(priceMatch[0], " ");
      }
    }
    const modelClean = remaining
      .replace(/\b(imei|number|no|price|rate|buy|bought|rupees|rs|for|model|mobile|phone|कीमत|नंबर|आईएमईआई)\b/gi, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (modelClean) {
      const mEl = document.getElementById("sh-mobile-name");
      if (mEl) mEl.value = modelClean;
    }
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast(`✅ Filled from voice: "${raw}"`);
    }
  };
  rec.onerror = (err) => {
    const msg =
      err?.error === "not-allowed" || err?.error === "service-not-allowed"
        ? "Allow microphone permission in Chrome to use Voice Fill."
        : "Could not hear clearly. Please try again.";
    if (typeof window.mcShowToast === "function") window.mcShowToast(msg, true);
  };
  try {
    rec.start();
  } catch (_) {}
};
function shIsValidImeiLuhn(digits) {
  if (!/^\d{15}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let d = Number(digits[i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

function shExtractLabeledImeis(rawText) {
  const txt = String(rawText || "");
  const ocrFix = (s) =>
    s
      .replace(/[OoDdQ]/g, "0")
      .replace(/[Il|!\]\[]/g, "1")
      .replace(/[Zz]/g, "2")
      .replace(/[Ss]/g, "5")
      .replace(/G/g, "6")
      .replace(/T/g, "7")
      .replace(/B/g, "8")
      .replace(/[qg]/g, "9");

  let labeled1 = "";
  let labeled2 = "";
  const ordered = [];
  const pushUnique = (arr, val) => {
    const clean = String(val || "").replace(/\D/g, "");
    if (clean.length === 15 && !arr.includes(clean)) arr.push(clean);
  };

  // Pass 1: Look for explicit IMEI 1 / SIM 1 and IMEI 2 / SIM 2 labels line-by-line
  const lines = txt.split(/[\r\n]+/);
  for (const rawLine of lines) {
    const lineNorm = rawLine.replace(/([0-9OoDdQIl|!ZzSsGTBqg])[ \-./:]+(?=[0-9OoDdQIl|!ZzSsGTBqg])/g, "$1");
    const isSlot1 = /\b(?:imei|sim)\s*[\(\[]?\s*1\b/i.test(rawLine) && !/\b(?:imei|sim)\s*[\(\[]?\s*2\b/i.test(rawLine);
    const isSlot2 = /\b(?:imei|sim)\s*[\(\[]?\s*2\b/i.test(rawLine) && !/\b(?:imei|sim)\s*[\(\[]?\s*1\b/i.test(rawLine);
    const hits = [];
    (rawLine.match(/\b\d{15}\b/g) || []).forEach((x) => pushUnique(hits, x));
    (lineNorm.match(/[0-9OoDdQIl|!ZzSsGTBqg]{15,18}/g) || []).forEach((tok) => {
      const fixed = ocrFix(tok).replace(/\D/g, "");
      for (let i = 0; i <= fixed.length - 15; i++) pushUnique(hits, fixed.slice(i, i + 15));
    });
    const bestHit = hits.find(shIsValidImeiLuhn) || hits[0] || "";
    if (isSlot1 && bestHit && !labeled1) labeled1 = bestHit;
    if (isSlot2 && bestHit && !labeled2) labeled2 = bestHit;
    hits.forEach((h) => pushUnique(ordered, h));
  }

  // Filter ordered list while preserving top-to-bottom order (never reorder IMEI 2 ahead of IMEI 1!)
  const validLuhn = ordered.filter(shIsValidImeiLuhn);
  let finalOrdered = ordered.slice(0, 2);
  if (validLuhn.length > 0) {
    const prefixes = new Set(validLuhn.map((v) => v.slice(0, 6)));
    // Keep top-to-bottom order among candidates that are either Luhn-valid or match the same TAC prefix
    finalOrdered = ordered
      .filter((v) => validLuhn.includes(v) || prefixes.has(v.slice(0, 6)))
      .slice(0, 2);
  } else if (finalOrdered.length === 0) {
    const digits = ocrFix(txt).replace(/\D/g, "");
    const win = [];
    for (let i = 0; i <= digits.length - 15; i++) {
      const sub = digits.slice(i, i + 15);
      if (shIsValidImeiLuhn(sub) && !win.includes(sub)) win.push(sub);
    }
    finalOrdered = win.length > 0 ? win.slice(0, 2) : (digits.length >= 15 ? [digits.slice(0, 15)] : []);
  }

  if (labeled1 && labeled2 && labeled1 === labeled2) labeled2 = "";
  return {
    imei1: labeled1 || (!labeled2 ? finalOrdered[0] || "" : finalOrdered.find((x) => x !== labeled2) || ""),
    imei2: labeled2 || (labeled1 ? finalOrdered.find((x) => x !== labeled1) || "" : (finalOrdered[1] || "")),
    hasExplicitLabels: Boolean(labeled1 || labeled2),
    labeled1,
    labeled2,
    ordered: finalOrdered
  };
}

function shExtractAllImeis(rawText) {
  const res = shExtractLabeledImeis(rawText);
  return [res.imei1, res.imei2].filter(Boolean);
}

function shExtractBestImei15(rawText) {
  return shExtractAllImeis(rawText)[0] || "";
}

function shBuildOcrCanvases(sourceEl) {
  const vw = sourceEl.videoWidth || sourceEl.naturalWidth || sourceEl.width || 640;
  const vh = sourceEl.videoHeight || sourceEl.naturalHeight || sourceEl.height || 480;
  const isVideo = typeof HTMLVideoElement !== "undefined" && sourceEl instanceof HTMLVideoElement;
  // Use a taller center box so BOTH IMEI 1 and IMEI 2 fit inside the frame at once
  const cw = isVideo ? Math.floor(vw * 0.90) : vw;
  const ch = isVideo ? Math.floor(vh * 0.62) : vh;
  const sx = isVideo ? Math.floor((vw - cw) / 2) : 0;
  const sy = isVideo ? Math.floor((vh - ch) / 2) : 0;
  const scale = Math.min(2.2, Math.max(1, 1000 / Math.max(cw, 1)));
  const w = Math.round(cw * scale);
  const h = Math.round(ch * scale);

  const makeCanvas = (mode) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.drawImage(sourceEl, sx, sy, cw, ch, 0, 0, w, h);
    try {
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      let lumSum = 0;
      for (let i = 0; i < d.length; i += 4) {
        lumSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      }
      const avgLum = lumSum / Math.max(1, d.length / 4);
      const thresh = Math.max(70, Math.min(185, avgLum - 12));
      for (let i = 0; i < d.length; i += 4) {
        let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (mode === "contrast") {
          g = Math.max(0, Math.min(255, (g - 128) * 1.65 + 128));
        } else if (mode === "invert") {
          // Dark-mode phone screens (*#06# white digits on black background)
          g = 255 - g;
          g = Math.max(0, Math.min(255, (g - 128) * 1.75 + 128));
        } else if (mode === "threshold") {
          // Sharp black-on-white for handwritten digits on paper
          g = g < thresh ? 0 : 255;
        }
        d[i] = d[i + 1] = d[i + 2] = g;
      }
      ctx.putImageData(img, 0, 0);
    } catch (_) {}
    return c;
  };

  return {
    standard: makeCanvas("contrast"),
    inverted: makeCanvas("invert"),
    handwriting: makeCanvas("threshold")
  };
}

window.mcShScanImeiPrompt = async function (targetMode = "form") {
  const old = document.getElementById("mc-live-imei-scanner");
  if (old) old.remove();
  const isSearchTarget = targetMode === "search";
  const isEditTarget = targetMode === "edit";

  const modal = document.createElement("div");
  modal.id = "mc-live-imei-scanner";
  modal.style.cssText = "position:fixed; inset:0; z-index:10260; background:rgba(9,13,22,0.92); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px; color:#fff;";
  modal.innerHTML = `
    <div style="width:100%; max-width:420px; background:#111827; border:1px solid #334155; border-radius:16px; padding:16px; text-align:center;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <strong style="font-size:15px;">📷 Scan IMEI ${isSearchTarget ? "(Search)" : "1 & 2 (Auto-Fill)"}</strong>
        <button type="button" id="mc-close-scanner" style="border:none; background:#1e293b; color:#fff; width:32px; height:32px; border-radius:8px; font-weight:800; cursor:pointer;">✕</button>
      </div>
      <div id="mc-sh-reader-wrap" style="position:relative; width:100%; min-height:240px; border-radius:12px; overflow:hidden; background:#000; margin-bottom:10px;">
        <video id="mc-scanner-video" autoplay playsinline muted style="width:100%; height:240px; object-fit:cover; display:block;"></video>
        <div style="position:absolute; inset:19% 5%; border:2px dashed #10b981; border-radius:10px; pointer-events:none; box-shadow:0 0 0 9999px rgba(0,0,0,0.32);"></div>
      </div>
      <div id="mc-detected-imeis-bar" style="display:none; gap:6px; flex-direction:column; margin-bottom:10px; padding:8px 10px; border-radius:10px; background:#0f172a; border:1px solid #10b981; text-align:left;">
        <div id="mc-det-1" style="font-size:12px; font-weight:800; color:#34d399; font-variant-numeric:tabular-nums;"></div>
        <div id="mc-det-2" style="font-size:12px; font-weight:800; color:#38bdf8; font-variant-numeric:tabular-nums;"></div>
        <button type="button" id="mc-use-detected-btn" style="margin-top:4px; min-height:36px; border:none; border-radius:8px; background:#059669; color:#fff; font-weight:800; font-size:12.5px; cursor:pointer;">✅ Use Detected IMEI(s)</button>
      </div>
      <div id="mc-scanner-status" style="font-size:12px; color:#cbd5e1; margin-bottom:10px;">Point camera at box label, *#06# screen (light/dark), or neat handwritten digits...</div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:10px;">
        <button type="button" id="mc-sh-ocr-now-btn" style="min-height:40px; border:none; border-radius:10px; background:#1d4ed8; color:#fff; font-size:12.5px; font-weight:800; cursor:pointer;">🔢 Read Now</button>
        <label style="display:flex; align-items:center; justify-content:center; gap:5px; min-height:40px; border-radius:10px; background:#0f766e; color:#fff; font-size:12.5px; font-weight:700; cursor:pointer;">
          🖼️ From Photo
          <input type="file" id="mc-sh-scan-photo" accept="image/*" style="display:none;" />
        </label>
      </div>
      <div style="display:flex; gap:6px;">
        <input type="text" id="mc-scanner-manual" maxlength="15" inputmode="numeric" placeholder="Or type 15-digit IMEI" style="flex:1; padding:9px 10px; border-radius:10px; border:1px solid #334155; background:#0f172a; color:#fff; font-weight:700; font-variant-numeric:tabular-nums;" />
        <button type="button" id="mc-scanner-apply" style="border:none; padding:9px 14px; border-radius:10px; background:#059669; color:#fff; font-weight:700; cursor:pointer;">Use</button>
      </div>
    </div>`;
  document.body.appendChild(modal);

  let stream = null;
  let scanning = true;
  let ocrBusy = false;
  let detectTimer = null;
  let ocrTimer = null;
  const detectedSlots = { slot1: "", slot2: "" };

  const stopAll = async () => {
    scanning = false;
    if (detectTimer) { clearTimeout(detectTimer); detectTimer = null; }
    if (ocrTimer) { clearTimeout(ocrTimer); ocrTimer = null; }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
  };

  const highlightInput = (el) => {
    if (!el) return;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.style.borderColor = "#059669";
    el.style.boxShadow = "0 0 0 3px rgba(5,150,105,0.22)";
    setTimeout(() => { el.style.borderColor = ""; el.style.boxShadow = ""; }, 1800);
  };

  const applyImeisList = async (slot1Val, slot2Val = "") => {
    const clean1 = String(slot1Val || "").replace(/\D/g, "").slice(0, 15);
    const clean2Raw = String(slot2Val || "").replace(/\D/g, "").slice(0, 15);
    const im1 = clean1.length >= 12 ? clean1 : "";
    const im2 = clean2Raw.length >= 12 && clean2Raw !== im1 ? clean2Raw : "";
    if (!im1 && !im2) return;
    await stopAll();
    modal.remove();

    if (isSearchTarget) {
      const targetVal = im1 || im2;
      const sInp = document.getElementById("mc-sh-search");
      if (sInp) { sInp.value = targetVal; highlightInput(sInp); }
      window.mcShowToast?.(`✅ Searching IMEI ${targetVal}`);
      return;
    }

    const id1 =
      targetMode === "mobile_form"
        ? "barcode"
        : targetMode === "mobile_edit"
        ? "mc-ei-barcode"
        : isEditTarget
        ? "msh-ed-imei"
        : "sh-imei";
    const id2 =
      targetMode === "mobile_form"
        ? "barcode-2"
        : targetMode === "mobile_edit"
        ? "mc-ei-barcode-2"
        : isEditTarget
        ? "msh-ed-imei-2"
        : "sh-imei-2";
    const inp1 = document.getElementById(id1);
    const inp2 = document.getElementById(id2);
    if (im1 && inp1) { inp1.value = im1; highlightInput(inp1); }
    if (im2 && inp2) { inp2.value = im2; highlightInput(inp2); }
    const msg = im1 && im2
      ? `✅ Filled IMEI 1 (${im1}) & IMEI 2 (${im2})`
      : im1
      ? `✅ Filled IMEI 1 (${im1})`
      : `✅ Filled IMEI 2 (${im2})`;
    window.mcShowToast?.(msg);
  };

  const registerFoundParsed = async (parsed) => {
    if (!parsed) return;
    let changed = false;
    if (parsed.hasExplicitLabels) {
      if (parsed.labeled1 && !detectedSlots.slot1 && parsed.labeled1 !== detectedSlots.slot2) {
        detectedSlots.slot1 = parsed.labeled1;
        changed = true;
      }
      if (parsed.labeled2 && !detectedSlots.slot2 && parsed.labeled2 !== detectedSlots.slot1) {
        detectedSlots.slot2 = parsed.labeled2;
        changed = true;
      }
    } else {
      const list = Array.isArray(parsed.ordered) ? parsed.ordered : [];
      if (list.length >= 2) {
        // Both seen together in top-to-bottom order — strictly map top to IMEI 1, bottom to IMEI 2!
        if (!detectedSlots.slot1) { detectedSlots.slot1 = list[0]; changed = true; }
        if (!detectedSlots.slot2 && list[1] !== detectedSlots.slot1) { detectedSlots.slot2 = list[1]; changed = true; }
      } else if (list.length === 1) {
        const one = list[0];
        if (!detectedSlots.slot1 && one !== detectedSlots.slot2) {
          detectedSlots.slot1 = one;
          changed = true;
        } else if (!detectedSlots.slot2 && one !== detectedSlots.slot1) {
          detectedSlots.slot2 = one;
          changed = true;
        }
      }
    }
    if (!changed) return;

    if (isSearchTarget) {
      await applyImeisList(detectedSlots.slot1, detectedSlots.slot2);
      return;
    }
    const bar = document.getElementById("mc-detected-imeis-bar");
    const d1 = document.getElementById("mc-det-1");
    const d2 = document.getElementById("mc-det-2");
    if (bar) bar.style.display = "flex";
    if (d1) d1.textContent = detectedSlots.slot1 ? `IMEI 1: ${detectedSlots.slot1}${shIsValidImeiLuhn(detectedSlots.slot1) ? " ✓" : " (verify)"}` : "IMEI 1: scanning...";
    if (d2) d2.textContent = detectedSlots.slot2 ? `IMEI 2: ${detectedSlots.slot2}${shIsValidImeiLuhn(detectedSlots.slot2) ? " ✓" : " (verify)"}` : "IMEI 2: scanning... (or tap Use Detected if only 1)";
    if (detectedSlots.slot1 && detectedSlots.slot2) {
      await applyImeisList(detectedSlots.slot1, detectedSlots.slot2);
    }
  };

  const readNumbersFromSource = async (sourceEl, isManual = false) => {
    const statusEl = document.getElementById("mc-scanner-status");
    if (!sourceEl || !scanning || ocrBusy) return;
    if (!window.Tesseract) {
      if (isManual && statusEl) statusEl.textContent = "Text reader loading — try photo upload or type below.";
      return;
    }
    ocrBusy = true;
    try {
      if (isManual && statusEl) statusEl.textContent = "Scanning standard, dark-mode & handwriting modes...";
      const canvases = shBuildOcrCanvases(sourceEl);
      const passes = isManual ? [canvases.standard, canvases.inverted, canvases.handwriting] : [canvases.standard, canvases.inverted];
      for (const cv of passes) {
        if (!scanning) break;
        const { data } = await window.Tesseract.recognize(cv, "eng", {
          tessedit_char_whitelist: "0123456789IMEIS :-/()"
        });
        const parsed = shExtractLabeledImeis(data?.text || "");
        if (parsed.imei1 || parsed.imei2) {
          await registerFoundParsed(parsed);
          if ((detectedSlots.slot1 && detectedSlots.slot2) || !scanning) return;
        }
      }
      if (isManual && statusEl && scanning) {
        statusEl.textContent = (detectedSlots.slot1 || detectedSlots.slot2)
          ? "Found 1 IMEI! Tap 'Use Detected IMEI(s)' or show both clearly."
          : "Hold steady close to the 15-digit IMEI(s) and tap Read Now again.";
      }
    } catch (_) {
      if (isManual && statusEl) statusEl.textContent = "Could not read digits yet. Hold steady or upload a clear photo.";
    } finally {
      ocrBusy = false;
    }
  };

  document.getElementById("mc-close-scanner").onclick = async () => { await stopAll(); modal.remove(); };
  document.getElementById("mc-scanner-apply").onclick = () => {
    const v = document.getElementById("mc-scanner-manual").value;
    const p = shExtractLabeledImeis(v);
    applyImeisList(p.imei1 || v, p.imei2 || "");
  };
  document.getElementById("mc-use-detected-btn").onclick = () => applyImeisList(detectedSlots.slot1, detectedSlots.slot2);
  document.getElementById("mc-sh-ocr-now-btn").onclick = () => {
    const video = document.getElementById("mc-scanner-video");
    if (video && video.readyState >= 2) void readNumbersFromSource(video, true);
  };

  document.getElementById("mc-sh-scan-photo").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const statusEl = document.getElementById("mc-scanner-status");
    statusEl.textContent = "Reading IMEI 1 & 2 from photo...";
    let slot1 = "";
    let slot2 = "";
    const absorbParsed = (parsed) => {
      if (!parsed) return;
      if (parsed.hasExplicitLabels) {
        if (parsed.labeled1 && !slot1 && parsed.labeled1 !== slot2) slot1 = parsed.labeled1;
        if (parsed.labeled2 && !slot2 && parsed.labeled2 !== slot1) slot2 = parsed.labeled2;
      } else {
        const list = parsed.ordered || [];
        if (list.length >= 2) {
          if (!slot1) slot1 = list[0];
          if (!slot2 && list[1] !== slot1) slot2 = list[1];
        } else if (list.length === 1) {
          if (!slot1 && list[0] !== slot2) slot1 = list[0];
          else if (!slot2 && list[0] !== slot1) slot2 = list[0];
        }
      }
    };

    const safeDetector = typeof window.mcGetSafeBarcodeDetector === "function"
      ? await window.mcGetSafeBarcodeDetector()
      : null;
    if (safeDetector) {
      try {
        const bmp = await createImageBitmap(file);
        const codes = await safeDetector.detect(bmp);
        const sortedCodes = Array.from(codes || []).sort((a, b) => ((a?.boundingBox?.y || 0) - (b?.boundingBox?.y || 0)));
        const barImeis = [];
        for (const c of sortedCodes) {
          shExtractAllImeis(c.rawValue).forEach((im) => { if (im && !barImeis.includes(im)) barImeis.push(im); });
        }
        if (barImeis.length >= 2) { slot1 = barImeis[0]; slot2 = barImeis[1]; }
        else if (barImeis.length === 1) slot1 = barImeis[0];
      } catch (_) {}
    }
    if ((!slot1 || !slot2) && typeof window.mcDecodeFileWithHtml5Qrcode === "function") {
      const decoded = await window.mcDecodeFileWithHtml5Qrcode(file);
      if (decoded) absorbParsed(shExtractLabeledImeis(decoded));
    }
    if ((!slot1 || !slot2) && window.Tesseract) {
      try {
        statusEl.textContent = "Reading screen / printed / handwritten digits...";
        const bmp = await createImageBitmap(file);
        const canvases = shBuildOcrCanvases(bmp);
        for (const cv of [canvases.standard, canvases.inverted, canvases.handwriting]) {
          const { data } = await window.Tesseract.recognize(cv, "eng");
          absorbParsed(shExtractLabeledImeis(data?.text || ""));
          if (slot1 && slot2) break;
        }
        if (!slot1 && !slot2) {
          const { data } = await window.Tesseract.recognize(file, "eng");
          absorbParsed(shExtractLabeledImeis(data?.text || ""));
        }
      } catch (_) {}
    }
    if (slot1 || slot2) {
      await applyImeisList(slot1, slot2);
      return;
    }
    statusEl.textContent = "Could not detect a 15-digit IMEI in that photo. Crop tightly to the number or type below.";
    e.target.value = "";
  };

  try {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      const video = document.getElementById("mc-scanner-video");
      video.srcObject = stream;
      await video.play();

      const safeLiveDetector = typeof window.mcGetSafeBarcodeDetector === "function"
        ? await window.mcGetSafeBarcodeDetector()
        : null;
      if (safeLiveDetector) {
        const tickBarcode = async () => {
          if (!scanning) return;
          try {
            if (video.readyState >= 2) {
              const codes = await safeLiveDetector.detect(video);
              const sortedCodes = Array.from(codes || []).sort((a, b) => ((a?.boundingBox?.y || 0) - (b?.boundingBox?.y || 0)));
              const found = [];
              for (const c of sortedCodes) {
                shExtractAllImeis(c.rawValue).forEach((x) => { if (!found.includes(x)) found.push(x); });
              }
              if (found.length) {
                await registerFoundParsed({
                  hasExplicitLabels: false,
                  ordered: found.slice(0, 2),
                  imei1: found[0] || "",
                  imei2: found[1] || ""
                });
              }
            }
          } catch (_) {}
          if (scanning) detectTimer = setTimeout(tickBarcode, 220);
        };
        detectTimer = setTimeout(tickBarcode, 240);
      }

      const tickOcr = async () => {
        if (!scanning) return;
        if (video.readyState >= 2) await readNumbersFromSource(video, false);
        if (scanning) ocrTimer = setTimeout(tickOcr, 1800);
      };
      ocrTimer = setTimeout(tickOcr, 1200);
    } else {
      document.getElementById("mc-scanner-status").textContent = "Camera unavailable — upload a photo or type 15-digit IMEI below.";
    }
  } catch (err) {
    document.getElementById("mc-scanner-status").textContent = "Camera blocked. Upload a photo or type the 15-digit IMEI below.";
  }
};

window.mcOpen2ndHandSoldHistoryModal = function () {
  document.getElementById("mc-sh-sold-history-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const borderCol = dark ? "#1f2937" : "#e2e8f0";
  const subBg = dark ? "#0f172a" : "#f8fafc";
  const mutedCol = dark ? "#94a3b8" : "#64748b";
  const allSold = getSecondHandPhones()
    .map(normalizeSecondHandItem)
    .filter((it) => it.status === "SOLD")
    .sort((a, b) => {
      const ia = shDateToIso(a.soldDate) || shDateToIso(a.date) || "";
      const ib = shDateToIso(b.soldDate) || shDateToIso(b.date) || "";
      return ib.localeCompare(ia);
    });

  const modal = document.createElement("div");
  modal.id = "mc-sh-sold-history-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10110; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:12px;";
  modal.innerHTML = `
    <div style="max-width:560px; width:100%; max-height:88vh; display:flex; flex-direction:column; background:${dark ? "#111827" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border:1px solid ${borderCol}; border-radius:20px; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.38);">
      <div style="padding:16px 16px 12px; border-bottom:1px solid ${borderCol}; flex-shrink:0;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
          <div>
            <h3 style="margin:0; font-size:17px; font-weight:800;">Sold 2nd Hand Phones</h3>
            <div id="mc-sh-sold-summary" style="font-size:12px; color:${mutedCol}; margin-top:2px; font-variant-numeric:tabular-nums;"></div>
          </div>
          <button type="button" id="mc-sh-sold-close" style="border:1px solid ${borderCol}; width:34px; height:34px; border-radius:10px; background:${subBg}; color:inherit; font-weight:800; cursor:pointer;">✕</button>
        </div>
        <input type="search" id="mc-sh-sold-search" placeholder="Search model, IMEI, buyer/seller name or phone #, date..."
          style="width:100%; padding:10px 14px; border-radius:999px; border:1.5px solid #d97706; background:${subBg}; color:inherit; font-size:13.5px; font-weight:600;" />
      </div>
      <div id="mc-sh-sold-list" style="padding:12px 16px 18px; overflow-y:auto; flex:1; display:flex; flex-direction:column; gap:10px;"></div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
  document.getElementById("mc-sh-sold-close").onclick = () => modal.remove();

  const renderList = (rawQuery = "") => {
    const q = rawQuery.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    const filtered = allSold.filter((it) => {
      if (!q) return true;
      const sMob = String(it.sellerMobile || "").replace(/\D/g, "");
      const bMob = String(it.buyerMobile || "").replace(/\D/g, "");
      return (
        (it.mobileName || "").toLowerCase().includes(q) ||
        (it.imei || "").toLowerCase().includes(q) ||
        (it.imei2 || "").toLowerCase().includes(q) ||
        (it.buyerName || "").toLowerCase().includes(q) ||
        (it.sellerName || "").toLowerCase().includes(q) ||
        (it.buyerMobile || "").toLowerCase().includes(q) ||
        (it.sellerMobile || "").toLowerCase().includes(q) ||
        (qDigits.length >= 2 && (bMob.includes(qDigits) || sMob.includes(qDigits))) ||
        (it.soldDate || "").toLowerCase().includes(q) ||
        (it.date || "").toLowerCase().includes(q)
      );
    });

    const totalSell = filtered.reduce((acc, it) => acc + (Number(it.sellPrice) || 0), 0);
    const totalProfit = filtered.reduce((acc, it) => acc + ((Number(it.sellPrice) || 0) - (Number(it.price) || 0)), 0);
    const summaryEl = document.getElementById("mc-sh-sold-summary");
    if (summaryEl) {
      summaryEl.innerHTML = `${filtered.length} sold · Sale: <strong>₹${totalSell.toLocaleString("en-IN")}</strong><span class="mc-cost-sensitive"> · Profit: <strong style="color:${totalProfit >= 0 ? "#059669" : "#dc2626"};">${totalProfit >= 0 ? "+" : ""}₹${totalProfit.toLocaleString("en-IN")}</strong></span>`;
    }

    const listEl = document.getElementById("mc-sh-sold-list");
    if (!filtered.length) {
      listEl.innerHTML = `<div style="text-align:center; padding:32px 12px; color:${mutedCol}; font-size:13.5px; font-weight:700;">${allSold.length ? "No sold phones match your search." : "No 2nd hand phones sold yet."}</div>`;
      return;
    }

    // Group sold phones by Sold Date (dd/mm/yyyy)
    const groups = new Map();
    filtered.forEach((it) => {
      const label = it.soldDate || "Date Not Recorded";
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(it);
    });

    let html = "";
    groups.forEach((rows, dateLabel) => {
      const daySale = rows.reduce((a, r) => a + (Number(r.sellPrice) || 0), 0);
      html += `
        <div style="display:flex; flex-direction:column; gap:7px;">
          <div style="display:flex; justify-content:space-between; align-items:center; padding:4px 8px; border-radius:8px; background:${dark ? "rgba(217,119,6,0.16)" : "#fffbeb"}; border:1px solid ${dark ? "rgba(245,158,11,0.35)" : "#fde68a"}; font-size:11.5px; font-weight:800; color:${dark ? "#fcd34d" : "#92400e"}; font-variant-numeric:tabular-nums;">
            <span>Sold Date: ${mcEscapeHtml(dateLabel)} (${rows.length})</span>
            <span>₹${daySale.toLocaleString("en-IN")}</span>
          </div>
          ${rows.map((it) => {
            const profit = (Number(it.sellPrice) || 0) - (Number(it.price) || 0);
            return `
              <div style="padding:11px 12px; border-radius:12px; border:1px solid ${borderCol}; background:${subBg}; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                  <div style="min-width:0;">
                    <div style="font-size:14px; font-weight:800; word-break:break-word;">${mcEscapeHtml(it.mobileName)}</div>
                    ${it.imei || it.imei2 ? `<div style="font-size:11px; color:${mutedCol}; font-variant-numeric:tabular-nums;">IMEI: ${mcEscapeHtml(it.imei || "—")}${it.imei2 ? ` / ${mcEscapeHtml(it.imei2)}` : ""}</div>` : ""}
                  </div>
                  <div style="text-align:right; flex-shrink:0; font-variant-numeric:tabular-nums;">
                    <div style="font-size:14px; font-weight:800; color:#059669;">₹${Number(it.sellPrice || 0).toLocaleString("en-IN")}</div>
                    <div class="mc-cost-sensitive" style="font-size:10.5px; font-weight:700; color:${profit >= 0 ? "#059669" : "#dc2626"};">Buy ₹${Number(it.price || 0).toLocaleString("en-IN")} · ${profit >= 0 ? "+" : ""}₹${profit.toLocaleString("en-IN")}</div>
                  </div>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; font-size:11.5px; padding-top:5px; border-top:1px dashed ${borderCol};">
                  <div>
                    <span style="font-size:10px; font-weight:800; color:#059669; text-transform:uppercase;">Buyer</span>
                    <div style="font-weight:700;">${mcEscapeHtml(it.buyerName || "—")}</div>
                    ${it.buyerMobile ? `<div style="color:${mutedCol}; font-variant-numeric:tabular-nums;">📞 ${mcEscapeHtml(it.buyerMobile)}</div>` : ""}
                  </div>
                  <div>
                    <span style="font-size:10px; font-weight:800; color:${mutedCol}; text-transform:uppercase;">Seller (Bought: ${mcEscapeHtml(it.date || "—")})</span>
                    <div style="font-weight:700;">${mcEscapeHtml(it.sellerName || "—")}</div>
                    ${it.sellerMobile ? `<div style="color:${mutedCol}; font-variant-numeric:tabular-nums;">📞 ${mcEscapeHtml(it.sellerMobile)}</div>` : ""}
                  </div>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:6px;">
                  <button type="button" onclick="window.mcEditSecondHandRecord('${mcEscapeHtml(it.id)}')" style="border:1px solid ${borderCol}; background:${dark ? "#1e293b" : "#fff"}; color:inherit; padding:4px 10px; border-radius:7px; font-size:11px; font-weight:700; cursor:pointer;">Edit</button>
                </div>
              </div>`;
          }).join("")}
        </div>`;
    });
    listEl.innerHTML = html;
  };

  renderList("");
  const searchInp = document.getElementById("mc-sh-sold-search");
  searchInp.addEventListener("input", () => renderList(searchInp.value));
  setTimeout(() => searchInp?.focus(), 60);
};

window.mcOpen2ndHandSellModal = function (id) {
  const list = getSecondHandPhones(); const item = list.find((x) => x.id === id); if (!item) return;
  const old = document.getElementById("mc-sh-sell-modal"); if (old) old.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const borderCol = dark ? "#334155" : "#cbd5e1";
  const subBg = dark ? "#0f172a" : "#f8fafc";
  const mutedCol = dark ? "#94a3b8" : "#64748b";
  const isAdminUser = typeof window.mcIsShopAdmin === "function" && window.mcIsShopAdmin();
  const defaultSellPrice = Number(item.price || 0) + 2500;
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const defaultFirstMonth = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}`;

  let payMode = "cash"; // "cash" | "kist"

  const modal = document.createElement("div"); modal.id = "mc-sh-sell-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10090; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px; overflow-y:auto;";
  modal.innerHTML = `
    <div style="max-width:440px; width:100%; max-height:92vh; overflow-y:auto; background:${dark ? "#111827" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border:1px solid ${dark ? "#1f2937" : "#e2e8f0"}; border-radius:16px; padding:18px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <h3 style="margin:0; font-size:17px; font-weight:800;">💰 Sell ${mcEscapeHtml(item.mobileName)}</h3>
        <button type="button" onclick="document.getElementById('mc-sh-sell-modal').remove()" style="border:none; width:30px; height:30px; border-radius:8px; background:${dark ? "#1e293b" : "#f1f5f9"}; color:${dark ? "#f8fafc" : "#0f172a"}; font-weight:800; cursor:pointer;">✕</button>
      </div>
      <div style="font-size:12px; color:${mutedCol}; margin-bottom:10px; padding:8px 10px; background:${subBg}; border-radius:10px;">
        <strong>Bought From:</strong> ${mcEscapeHtml(item.sellerName)} <span class="mc-cost-sensitive">| <strong>Buy:</strong> ₹${Number(item.price || 0).toLocaleString("en-IN")}</span>
      </div>

      ${isAdminUser ? `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; padding:4px; border-radius:11px; background:${subBg}; margin-bottom:10px;">
        <button type="button" id="ms-mode-cash" style="border:none; border-radius:8px; padding:8px; font-size:12.5px; font-weight:800; cursor:pointer; background:#059669; color:#fff;">Cash / Full</button>
        <button type="button" id="ms-mode-kist" style="border:none; border-radius:8px; padding:8px; font-size:12.5px; font-weight:800; cursor:pointer; background:transparent; color:${mutedCol};">Kist (EMI)</button>
      </div>` : ""}

      <input type="text" id="ms-buyer-name" required placeholder="Buyer Name *" style="width:100%; padding:10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; margin-bottom:8px; font-weight:600;" />
      <input type="tel" id="ms-buyer-mobile" maxlength="10" placeholder="Buyer Mobile (10 digits)" style="width:100%; padding:10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; margin-bottom:8px; font-weight:600;" />
      <input type="text" id="ms-buyer-govt-id" placeholder="Buyer Govt ID # (Aadhaar / PAN / DL - Optional)" style="width:100%; padding:10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; margin-bottom:8px; font-weight:600;" />
      <input type="number" id="ms-sell-price" value="${defaultSellPrice}" placeholder="Selling Price ₹ *" style="width:100%; padding:10px; border-radius:10px; border:1.5px solid #0f766e; background:${subBg}; color:inherit; margin-bottom:8px; font-weight:700;" />

      <div id="ms-kist-fields" style="display:none; padding:10px; border-radius:12px; background:${dark ? "rgba(15,118,110,0.12)" : "#f0fdfa"}; border:1px solid ${dark ? "rgba(20,184,166,0.35)" : "#99f6e4"}; margin-bottom:10px;">
        <div style="font-size:11.5px; font-weight:800; color:#0f766e; margin-bottom:7px;">Kist Plan (Same as New Mobile Phones)</div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${mutedCol};">
            Down Payment ₹
            <input type="number" id="ms-down-payment" value="0" min="0" inputmode="numeric" style="padding:8px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${dark ? "#0f172a" : "#fff"}; color:inherit; font-weight:700;" />
          </label>
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${mutedCol};">
            Interest Rate (%)
            <input type="number" id="ms-interest-rate" value="0" min="0" step="0.1" inputmode="decimal" style="padding:8px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${dark ? "#0f172a" : "#fff"}; color:inherit; font-weight:700;" />
          </label>
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${mutedCol};">
            Total Kists (0 = No Kist)
            <input type="number" id="ms-total-kists" value="3" min="0" max="60" inputmode="numeric" style="padding:8px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${dark ? "#0f172a" : "#fff"}; color:inherit; font-weight:700;" />
          </label>
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${mutedCol};">
            First Kist Month
            <input type="month" id="ms-start-month" value="${defaultFirstMonth}" style="padding:8px 10px; border-radius:9px; border:1px solid ${borderCol}; background:${dark ? "#0f172a" : "#fff"}; color:inherit; font-weight:700;" />
          </label>
        </div>
        <div id="ms-kist-preview" style="font-size:12px; font-weight:700; line-height:1.45; color:${dark ? "#ccfbf1" : "#115e59"}; padding:8px 9px; border-radius:9px; background:${dark ? "rgba(15,23,42,0.55)" : "#ffffff"}; font-variant-numeric:tabular-nums;"></div>
      </div>

      <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${mutedCol}; margin-bottom:10px;">
        Sell Date
        <input type="date" id="ms-sell-date" value="${shTodayIso()}" style="width:100%; padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700;" />
      </label>
      <button type="button" id="ms-confirm-sell-btn" style="width:100%; min-height:44px; padding:11px; border-radius:10px; border:none; background:#059669; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">✅ Confirm Sale & Attach Buyer Docs</button>
    </div>`;
  document.body.appendChild(modal);

  const calcKist = () => {
    const cashPrice = Math.max(0, Number(document.getElementById("ms-sell-price")?.value) || 0);
    const downPayment = Math.max(0, Number(document.getElementById("ms-down-payment")?.value) || 0);
    const interestRate = Math.max(0, Number(document.getElementById("ms-interest-rate")?.value) || 0);
    const rawKistVal = document.getElementById("ms-total-kists")?.value;
    const totalKists = rawKistVal === "" ? 0 : Math.max(0, Math.round(Number(rawKistVal) || 0));
    const principal = Math.max(0, cashPrice - downPayment);
    const interestAmount = totalKists > 0 ? Math.round((principal * interestRate) / 100) : 0;
    const totalPayable = cashPrice + interestAmount;
    const remainingKist = principal + interestAmount;
    const monthlyKist = remainingKist > 0 && totalKists > 0 ? Math.ceil(remainingKist / totalKists) : 0;
    return { cashPrice, downPayment, interestRate, totalKists, principal, interestAmount, totalPayable, remainingKist, monthlyKist };
  };

  const updateKistPreviewBox = () => {
    const box = document.getElementById("ms-kist-preview");
    if (!box) return;
    const k = calcKist();
    if (k.totalKists === 0) {
      box.innerHTML = k.remainingKist > 0
        ? `Total Payable: <strong>₹${k.totalPayable.toLocaleString("en-IN")}</strong><br/>No Kist (0 installments) · Balance Due: <strong>₹${k.remainingKist.toLocaleString("en-IN")}</strong>`
        : `Total Payable: <strong>₹${k.totalPayable.toLocaleString("en-IN")}</strong> · Full Cash (0 Kists)`;
      return;
    }
    box.innerHTML = `Total Payable: <strong>₹${k.totalPayable.toLocaleString("en-IN")}</strong>${k.interestAmount > 0 ? ` (incl. ₹${k.interestAmount.toLocaleString("en-IN")} interest)` : ""}<br/>Balance on Kist: <strong>₹${k.remainingKist.toLocaleString("en-IN")}</strong> · Monthly: <strong>₹${k.monthlyKist.toLocaleString("en-IN")}/mo</strong> × ${k.totalKists}`;
  };

  const setMode = (nextMode) => {
    payMode = nextMode === "kist" && isAdminUser ? "kist" : "cash";
    const cashBtn = document.getElementById("ms-mode-cash");
    const kistBtn = document.getElementById("ms-mode-kist");
    const kistWrap = document.getElementById("ms-kist-fields");
    const okBtn = document.getElementById("ms-confirm-sell-btn");
    if (cashBtn) {
      cashBtn.style.background = payMode === "cash" ? "#059669" : "transparent";
      cashBtn.style.color = payMode === "cash" ? "#fff" : mutedCol;
    }
    if (kistBtn) {
      kistBtn.style.background = payMode === "kist" ? "#0f766e" : "transparent";
      kistBtn.style.color = payMode === "kist" ? "#fff" : mutedCol;
    }
    if (kistWrap) kistWrap.style.display = payMode === "kist" ? "block" : "none";
    if (okBtn) {
      okBtn.textContent = payMode === "kist"
        ? "✅ Sell on Kist & Save to Khata"
        : "✅ Confirm Sale & Attach Buyer Docs";
    }
    updateKistPreviewBox();
  };

  document.getElementById("ms-mode-cash")?.addEventListener("click", () => setMode("cash"));
  document.getElementById("ms-mode-kist")?.addEventListener("click", () => setMode("kist"));
  ["ms-sell-price", "ms-down-payment", "ms-interest-rate", "ms-total-kists"].forEach((elId) => {
    document.getElementById(elId)?.addEventListener("input", updateKistPreviewBox);
  });
  updateKistPreviewBox();

  const confirmSellBtn = document.getElementById("ms-confirm-sell-btn");
  confirmSellBtn.onclick = async () => {
    if (confirmSellBtn.dataset.mcSaving === "1") return;
    const buyerName = document.getElementById("ms-buyer-name").value.trim();
    if (!buyerName) {
      if (typeof window.mcShowToast === "function") window.mcShowToast("Please enter Buyer Name.", true);
      return;
    }
    confirmSellBtn.dataset.mcSaving = "1";
    confirmSellBtn.disabled = true;
    const origBtnText = confirmSellBtn.textContent;
    confirmSellBtn.textContent = "Saving...";

    try {
      const buyerMobile = document.getElementById("ms-buyer-mobile").value.replace(/\D/g, "").slice(0, 10);
      const sellDateVal = document.getElementById("ms-sell-date")?.value || shTodayIso();
      const k = calcKist();
      const useKist = payMode === "kist" && isAdminUser;
      const finalSellPrice = useKist ? k.totalPayable : k.cashPrice;
      const startMonth = document.getElementById("ms-start-month")?.value || null;

      // Re-read fresh list and update ONLY this exact unit by ID
      const freshList = getSecondHandPhones();
      const idx = freshList.findIndex((x) => String(x.id) === String(id));
      let savedNorm = null;
      if (idx !== -1) {
        const norm = normalizeSecondHandItem(freshList[idx]);
        norm.id = String(id);
        norm.status = "SOLD";
        norm.buyerName = buyerName;
        norm.buyerMobile = buyerMobile;
        norm.buyerGovtIdNo = (document.getElementById("ms-buyer-govt-id")?.value || "").trim();
        norm.sellPrice = finalSellPrice;
        norm.soldDate = shIsoToDisplay(sellDateVal);
        freshList[idx] = norm;
        savedNorm = norm;
        saveSecondHandPhones(freshList, norm);
      }

      if (useKist && typeof window.mcCreateMobileKhataFrom2ndHand === "function") {
        try {
          await window.mcCreateMobileKhataFrom2ndHand({
            customerName: buyerName,
            customerPhone: buyerMobile,
            itemName: `${item.mobileName} (2nd Hand)`,
            imei: [item.imei, item.imei2].filter(Boolean).join(" / "),
            cashPrice: k.cashPrice,
            downPayment: k.downPayment,
            interestRate: k.interestRate,
            totalKists: k.totalKists,
            startMonth
          });
        } catch {}
      }

      if (typeof window.mcAutoCreateBillFromExternal === "function") {
        try {
          const noteParts = [
            "2nd Hand Phone Sale",
            item.imei ? `IMEI: ${item.imei}` : "",
            item.imei2 ? `IMEI2: ${item.imei2}` : "",
            useKist
              ? (k.remainingKist > 0 ? `Down: ₹${k.downPayment} · Kist Due: ₹${k.remainingKist} (${k.totalKists} mo)` : "Paid Full")
              : ""
          ].filter(Boolean);
          const savedTx = await window.mcAutoCreateBillFromExternal({
            type: "sale",
            partyName: buyerName,
            partyPhone: buyerMobile,
            items: [{ name: `${item.mobileName} (2nd Hand)`, qty: 1, rate: finalSellPrice }],
            totalAmount: finalSellPrice,
            paymentMethod: useKist && k.remainingKist > 0 ? "Kist / Khata" : "Cash",
            txDate: shIsoToDisplay(sellDateVal),
            notes: `${noteParts.join(" · ")} [REF:${id}]`
          });
          if (savedTx?.id) setShTxLink(savedTx.id, id);
          if (savedTx?.billNumber && typeof window.mcShowToast === "function") {
            window.mcShowToast(
              useKist
                ? `Sold on Kist! Khata saved & Bill ${savedTx.billNumber} created`
                : `Sold & Bill ${savedTx.billNumber} (${savedTx.txDate}) created`
            );
          }
        } catch {}
      }
      modal.remove();
      renderSecondHandWorkspace();
      if (savedNorm) window.mcOpen2ndHandDocsModal(id, "buyer", "govtId");
    } finally {
      confirmSellBtn.dataset.mcSaving = "0";
      confirmSellBtn.disabled = false;
      confirmSellBtn.textContent = origBtnText;
    }
  };
};

window.mcEditSecondHandRecord = function (id) {
  const list = getSecondHandPhones();
  const idx = list.findIndex((x) => x.id === id);
  if (idx === -1) return;
  const item = normalizeSecondHandItem(list[idx]);
  document.getElementById("mc-sh-edit-modal")?.remove();
  const dark = typeof isDarkModeActive === "function" ? isDarkModeActive() : false;
  const borderCol = dark ? "#1f2937" : "#e2e8f0";
  const subBg = dark ? "#0f172a" : "#f8fafc";
  const isSold = item.status === "SOLD";
  const buyIso = shDateToIso(item.date) || shTodayIso();
  const sellIso = shDateToIso(item.soldDate) || shTodayIso();

  const modal = document.createElement("div");
  modal.id = "mc-sh-edit-modal";
  modal.style.cssText = "position:fixed; inset:0; z-index:10120; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.72); backdrop-filter:blur(6px); padding:14px; overflow-y:auto;";
  modal.innerHTML = `
    <form id="mc-sh-edit-form" style="max-width:440px; width:100%; background:${dark ? "#111827" : "#ffffff"}; color:${dark ? "#f8fafc" : "#0f172a"}; border:1px solid ${borderCol}; border-radius:16px; padding:18px; display:flex; flex-direction:column; gap:9px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
        <h3 style="margin:0; font-size:17px; font-weight:800;">Edit 2nd Hand Phone</h3>
        <button type="button" onclick="document.getElementById('mc-sh-edit-modal').remove()" style="border:none; width:30px; height:30px; border-radius:8px; background:${subBg}; color:inherit; font-weight:800; cursor:pointer;">✕</button>
      </div>
      <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
        Purchase Date (when seller sold to you · dd/mm/yyyy)
        <input type="date" id="msh-ed-buy-date" value="${mcEscapeHtml(buyIso)}" required style="padding:9px 10px; border-radius:10px; border:1.5px solid #0f766e; background:${subBg}; color:inherit; font-weight:700;" />
      </label>
      <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
        Mobile Model Name *
        <input type="text" id="msh-ed-model" value="${mcEscapeHtml(item.mobileName)}" required style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600;" />
      </label>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
          IMEI 1 (15 digits)
          <input type="text" id="msh-ed-imei" maxlength="15" inputmode="numeric" value="${mcEscapeHtml(item.imei || "")}" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600; font-variant-numeric:tabular-nums;" />
        </label>
        <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
          IMEI 2 (Optional)
          <input type="text" id="msh-ed-imei-2" maxlength="15" inputmode="numeric" value="${mcEscapeHtml(item.imei2 || "")}" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600; font-variant-numeric:tabular-nums;" />
        </label>
      </div>
      <div style="display:flex; gap:8px; align-items:flex-end;">
        <label style="flex:1; display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
          Buy Price (₹)
          <input type="number" id="msh-ed-price" value="${Number(item.price || 0)}" min="0" required style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700;" />
        </label>
        <button type="button" onclick="window.mcShScanImeiPrompt('edit')" style="height:38px; padding:0 12px; border:none; border-radius:10px; background:#1d4ed8; color:#fff; font-weight:700; font-size:12px; cursor:pointer; white-space:nowrap;">📷 Scan IMEIs</button>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
          Seller Name
          <input type="text" id="msh-ed-seller" value="${mcEscapeHtml(item.sellerName || "")}" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600;" />
        </label>
        <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
          Seller Mobile
          <input type="tel" id="msh-ed-seller-mob" maxlength="10" value="${mcEscapeHtml(item.sellerMobile || "")}" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:600;" />
        </label>
      </div>
      ${isSold ? `
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; padding-top:6px; border-top:1px dashed ${borderCol};">
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
            Sell Date (dd/mm/yyyy)
            <input type="date" id="msh-ed-sell-date" value="${mcEscapeHtml(sellIso)}" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700;" />
          </label>
          <label style="display:flex; flex-direction:column; gap:3px; font-size:11px; font-weight:700; color:${dark ? "#94a3b8" : "#64748b"};">
            Sell Price (₹)
            <input type="number" id="msh-ed-sell-price" value="${Number(item.sellPrice || 0)}" min="0" style="padding:9px 10px; border-radius:10px; border:1px solid ${borderCol}; background:${subBg}; color:inherit; font-weight:700;" />
          </label>
        </div>` : ""}
      <button type="submit" style="min-height:44px; margin-top:4px; border-radius:10px; border:none; background:#0f766e; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">Save Changes &amp; Sync Bill Date</button>
    </form>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
  document.getElementById("mc-sh-edit-form").onsubmit = async (e) => {
    e.preventDefault();
    const newBuyDmy = shIsoToDisplay(document.getElementById("msh-ed-buy-date").value);
    const edImei1 = document.getElementById("msh-ed-imei").value.replace(/\D/g, "").slice(0, 15);
    const edImei2Raw = (document.getElementById("msh-ed-imei-2")?.value || "").replace(/\D/g, "").slice(0, 15);
    const updated = {
      ...item,
      date: newBuyDmy,
      mobileName: document.getElementById("msh-ed-model").value.trim() || item.mobileName,
      imei: edImei1,
      imei2: edImei2Raw && edImei2Raw !== edImei1 ? edImei2Raw : "",
      price: Math.max(0, Number(document.getElementById("msh-ed-price").value) || 0),
      sellerName: document.getElementById("msh-ed-seller").value.trim() || "Walk-in Seller",
      sellerMobile: document.getElementById("msh-ed-seller-mob").value.replace(/\D/g, "").slice(0, 10)
    };
    const oldBuyBill = findMatchingBillForSecondHand(item, "purchase");
    const oldSellBill = isSold ? findMatchingBillForSecondHand(item, "sale") : null;
    // Always preserve exact existing ID and link its bills so editing NEVER spawns a duplicate card
    updated.id = item.id;
    updated._recoveredFromTxId = item._recoveredFromTxId || oldBuyBill?.id || "";
    if (oldBuyBill?.id) setShTxLink(oldBuyBill.id, item.id);
    if (item._recoveredFromTxId) setShTxLink(item._recoveredFromTxId, item.id);
    if (oldSellBill?.id) setShTxLink(oldSellBill.id, item.id);
    if (isSold) {
      const sdIso = document.getElementById("msh-ed-sell-date")?.value;
      if (sdIso) updated.soldDate = shIsoToDisplay(sdIso);
      updated.sellPrice = Math.max(0, Number(document.getElementById("msh-ed-sell-price")?.value) || 0);
    }
    const freshRaw = getLocalSecondHandRaw().filter((x) => String(x?.id || "") !== String(item.id));
    freshRaw.unshift(updated);
    saveSecondHandPhones(freshRaw, updated);

    let syncedBill = false;
    if (oldBuyBill && typeof window.mcUpdateTransactionDate === "function" && window.mcIsShopAdmin?.()) {
      try {
        await window.mcUpdateTransactionDate(oldBuyBill.id, newBuyDmy);
        syncedBill = true;
      } catch {}
    }
    if (oldSellBill && isSold && updated.soldDate && typeof window.mcUpdateTransactionDate === "function" && window.mcIsShopAdmin?.()) {
      try {
        await window.mcUpdateTransactionDate(oldSellBill.id, updated.soldDate);
      } catch {}
    }
    modal.remove();
    renderSecondHandWorkspace();
    if (typeof window.mcShowToast === "function") {
      window.mcShowToast(syncedBill ? `Updated phone & bill date (${newBuyDmy})` : "2nd hand phone updated");
    }
  };
};

// DUAL SELLER & BUYER HARDBOOK REGISTER FORM (WITH FACE PICTURE + SIGNATURE)
window.mcOpen2ndHandBuyerForm = function (id, party = "buyer") {
  const list = getSecondHandPhones();
  const raw = list.find((x) => x.id === id);
  if (!raw) return;
  const item = normalizeSecondHandItem(raw);
  const old = document.getElementById("mc-2nd-form-modal");
  if (old) old.remove();

  const isSeller = party === "seller";
  const partyTitleHi = isSeller ? "पुराना मोबाइल खरीद (विक्रेता) अनुबंध पत्र" : "सेकंड हैंड मोबाइल बिक्री (क्रेता) अनुबंध पत्र";
  const partyTitleEn = isSeller ? "2ND HAND PHONE PURCHASE AGREEMENT (SELLER)" : "2ND HAND PHONE SALE AGREEMENT (BUYER)";
  const dateStr = isSeller ? (item.date || formatIndianDateNow()) : (item.soldDate || formatIndianDateNow());
  const initialName = isSeller ? (item.sellerName || "Seller") : (item.buyerName || "Buyer");
  const initialPhone = isSeller ? (item.sellerMobile || "") : (item.buyerMobile || "");
  const initialGovtId = isSeller ? (item.sellerGovtIdNo || "") : (item.buyerGovtIdNo || "");
  const initialPrice = isSeller ? (item.price || 0) : (item.sellPrice || item.price || 0);
  const docsBucket = isSeller ? item.sellerDocs : item.buyerDocs;
  let activeFaceUrl = (docsBucket.face && docsBucket.face[docsBucket.face.length - 1]) || "";
  const existingSignUrl = (docsBucket.sign && docsBucket.sign[docsBucket.sign.length - 1]) || "";
  const existingForms = docsBucket.form || [];
  const regSerial = `MC-2H-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

  const modal = document.createElement("div");
  modal.id = "mc-2nd-form-modal";
  modal.style.cssText =
    "position:fixed; inset:0; z-index:10085; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.78); backdrop-filter:blur(7px); padding:10px; overflow-y:auto;";

  const getHiText = (name, dt, mod, imeiVal, pr) =>
    isSeller
      ? `मैं ${name} आज दिनांक ${dt} को Mobile Clinic को अपना पुराना मोबाइल (${mod}${imeiVal ? `, IMEI: ${imeiVal}` : ""}) ₹${pr}/- में बेच रहा/रही हूँ। यह मोबाइल मेरा स्वयं का है तथा चोरी या किसी फाइनेंस/EMI विवाद से मुक्त है।`
      : `मैं ${name} आज दिनांक ${dt} को Mobile Clinic से यह सेकंड हैंड मोबाइल (${mod}${imeiVal ? `, IMEI: ${imeiVal}` : ""}) ₹${pr}/- में खरीद रहा/रही हूँ। मैंने मोबाइल को पूरी तरह जांच व परख कर प्राप्त किया है।`;

  const getEnText = (name, dt, mod, imeiVal, pr) =>
    isSeller
      ? `I, ${name}, am selling my pre-owned phone ${mod}${imeiVal ? ` (IMEI: ${imeiVal})` : ""} to Mobile Clinic on ${dt} for Rs. ${pr}/-. I confirm rightful ownership free of theft or unpaid finance.`
      : `I, ${name}, am buying pre-owned phone ${mod}${imeiVal ? ` (IMEI: ${imeiVal})` : ""} from Mobile Clinic on ${dt} for Rs. ${pr}/- after full physical inspection and verification.`;

  modal.innerHTML = `
    <div style="max-width:580px; width:100%; max-height:95vh; overflow-y:auto; background:#fbf7ec; color:#1c1917; border-radius:8px; padding:18px; box-shadow:0 28px 65px rgba(0,0,0,0.48); border:3px double #7c2d12; font-family:Georgia, 'Times New Roman', serif;">
      <!-- Switch Seller / Buyer Hardbook Form -->
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:10px; font-family:sans-serif;">
        <button type="button" onclick="window.mcOpen2ndHandBuyerForm('${id}','seller')"
          style="padding:8px; border-radius:6px; border:1px solid #7c2d12; cursor:pointer; font-weight:800; font-size:12px; background:${isSeller ? "#7c2d12" : "#f5f0e1"}; color:${isSeller ? "#fef3c7" : "#451a03"};">
          👤 Seller Hardbook Form (${item.sellerDocs.form.length})
        </button>
        <button type="button" onclick="window.mcOpen2ndHandBuyerForm('${id}','buyer')"
          style="padding:8px; border-radius:6px; border:1px solid #7c2d12; cursor:pointer; font-weight:800; font-size:12px; background:${!isSeller ? "#7c2d12" : "#f5f0e1"}; color:${!isSeller ? "#fef3c7" : "#451a03"};">
          🛒 Buyer Hardbook Form (${item.buyerDocs.form.length})
        </button>
      </div>

      <div style="border-bottom:2px solid #7c2d12; padding-bottom:8px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:flex-start;">
        <div>
          <div style="font-size:10px; font-weight:700; letter-spacing:0.1em; color:#7c2d12; text-transform:uppercase;">MOBILE CLINIC • OFFICIAL HARDBOOK REGISTER</div>
          <h3 style="margin:3px 0 0; font-size:17px; font-weight:900; color:#451a03;">${partyTitleHi}</h3>
          <div style="font-size:11px; color:#57534e; font-family:sans-serif;">Reg. No.: <strong>${regSerial}</strong></div>
        </div>
        <button type="button" id="mc-2h-close-top" style="border:1px solid #a8a29e; background:#f5f0e1; width:28px; height:28px; border-radius:4px; font-weight:900; cursor:pointer; color:#451a03;">✕</button>
      </div>

      <!-- Editable Details + Live Face Photo Frame -->
      <div style="display:grid; grid-template-columns:1fr 124px; gap:10px; margin-bottom:10px; align-items:start; font-family:sans-serif;">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:7px; font-size:12px;">
          <div>
            <label style="font-size:10px; font-weight:800; color:#57534e;">${isSeller ? "Seller Name" : "Buyer Name"}</label>
            <input type="text" id="hb2h-name" value="${mcEscapeHtml(initialName)}" style="width:100%; padding:5px 7px; border:none; border-bottom:1.5px solid #78716c; background:rgba(255,255,255,0.65); font-weight:800; color:#1c1917;" />
          </div>
          <div>
            <label style="font-size:10px; font-weight:800; color:#57534e;">Mobile #</label>
            <input type="tel" id="hb2h-phone" value="${mcEscapeHtml(initialPhone)}" style="width:100%; padding:5px 7px; border:none; border-bottom:1.5px solid #78716c; background:rgba(255,255,255,0.65); font-weight:800; color:#1c1917;" />
          </div>
          <div>
            <label style="font-size:10px; font-weight:800; color:#57534e;">Govt ID #</label>
            <input type="text" id="hb2h-idno" value="${mcEscapeHtml(initialGovtId)}" style="width:100%; padding:5px 7px; border:none; border-bottom:1.5px solid #78716c; background:rgba(255,255,255,0.65); font-weight:800; color:#1c1917;" />
          </div>
          <div>
            <label style="font-size:10px; font-weight:800; color:#57534e;">Date / दिनांक</label>
            <input type="text" id="hb2h-date" value="${mcEscapeHtml(dateStr)}" style="width:100%; padding:5px 7px; border:none; border-bottom:1.5px solid #78716c; background:rgba(255,255,255,0.65); font-weight:800; color:#1c1917;" />
          </div>
          <div>
            <label style="font-size:10px; font-weight:800; color:#57534e;">Mobile Model</label>
            <input type="text" id="hb2h-model" value="${mcEscapeHtml(item.mobileName || "")}" style="width:100%; padding:5px 7px; border:none; border-bottom:1.5px solid #78716c; background:rgba(255,255,255,0.65); font-weight:800; color:#1c1917;" />
          </div>
          <div>
            <label style="font-size:10px; font-weight:800; color:#57534e;">Price ₹ / कीमत</label>
            <input type="text" id="hb2h-price" value="${mcEscapeHtml(String(initialPrice))}" style="width:100%; padding:5px 7px; border:none; border-bottom:1.5px solid #78716c; background:rgba(255,255,255,0.65); font-weight:800; color:#1c1917;" />
          </div>
          <div style="grid-column:1/-1;">
            <label style="font-size:10px; font-weight:800; color:#57534e;">15-Digit IMEI</label>
            <input type="text" id="hb2h-imei" value="${mcEscapeHtml(item.imei || "")}" style="width:100%; padding:5px 7px; border:none; border-bottom:1.5px solid #78716c; background:rgba(255,255,255,0.65); font-weight:800; color:#1c1917; font-variant-numeric:tabular-nums;" />
          </div>
        </div>

        <!-- Party Face Picture Box -->
        <div style="border:1.5px solid #78716c; background:#fffdf7; border-radius:6px; padding:6px; text-align:center;">
          <div style="font-size:10px; font-weight:800; color:#7c2d12; margin-bottom:4px;">🧑 FACE PHOTO</div>
          <div id="hb2h-face-preview" style="width:100%; height:96px; border:1px dashed #a8a29e; background:#f5f0e1; display:flex; align-items:center; justify-content:center; overflow:hidden; margin-bottom:5px; font-size:10px; color:#78716c;">
            ${activeFaceUrl ? `<img src="${activeFaceUrl}" style="width:100%; height:100%; object-fit:cover;" />` : "No Face Photo"}
          </div>
          <div style="display:flex; gap:4px;">
            <label style="flex:1; padding:4px 2px; border-radius:4px; background:#059669; color:#fff; font-size:10px; font-weight:800; cursor:pointer;">📷 Cam<input type="file" id="hb2h-face-cam" accept="image/*" capture="user" style="display:none;" /></label>
            <label style="flex:1; padding:4px 2px; border-radius:4px; background:#7c2d12; color:#fff; font-size:10px; font-weight:800; cursor:pointer;">🖼️ File<input type="file" id="hb2h-face-file" accept="image/*" style="display:none;" /></label>
          </div>
        </div>
      </div>

      <!-- Hindi & English Ruled Hardbook Declarations -->
      <div id="hb2h-hi-box" style="padding:9px 12px; border:1px solid #d6d3d1; background:repeating-linear-gradient(transparent, transparent 24px, #e7e5e4 25px); margin-bottom:8px; font-size:13px; line-height:25px; color:#1c1917;">
        <strong style="color:#7c2d12;">घोषणा पत्र (हिंदी):</strong>
        <span id="hb2h-hi-text">${mcEscapeHtml(getHiText(initialName, dateStr, item.mobileName, item.imei, initialPrice))}</span>
      </div>

      <div id="hb2h-en-box" style="padding:8px 12px; border:1px solid #d6d3d1; background:repeating-linear-gradient(transparent, transparent 22px, #e7e5e4 23px); margin-bottom:10px; font-size:12px; line-height:23px; color:#292524;">
        <strong style="color:#7c2d12;">Declaration (English):</strong>
        <span id="hb2h-en-text">${mcEscapeHtml(getEnText(initialName, dateStr, item.mobileName, item.imei, initialPrice))}</span>
      </div>

      <!-- Signature Pad -->
      <div style="margin-bottom:12px; font-family:sans-serif;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px; flex-wrap:wrap; gap:6px;">
          <span style="font-size:11.5px; font-weight:900; color:#451a03;">✍️ ${isSeller ? "Seller Signature / विक्रेता के हस्ताक्षर" : "Buyer Signature / ग्राहक के हस्ताक्षर"}:</span>
          <div style="display:flex; gap:5px;">
            <label style="padding:4px 8px; border-radius:4px; border:1px solid #059669; background:#ecfdf5; color:#065f46; font-size:11px; font-weight:800; cursor:pointer;">📷 Cam<input type="file" id="hb2h-sign-cam" accept="image/*" capture="environment" style="display:none;" /></label>
            <label style="padding:4px 8px; border-radius:4px; border:1px solid #78716c; background:#f5f0e1; color:#451a03; font-size:11px; font-weight:800; cursor:pointer;">🖼️ Upload<input type="file" id="hb2h-sign-file" accept="image/*" style="display:none;" /></label>
            <button type="button" id="hb2h-sign-clear" style="border:1px solid #dc2626; padding:4px 8px; border-radius:4px; background:#fef2f2; color:#dc2626; font-size:11px; font-weight:800; cursor:pointer;">Clear</button>
          </div>
        </div>
        <canvas id="hb2h-sign-canvas" width="500" height="120" style="width:100%; height:120px; border:1.5px solid #78716c; background:#fffdf7; touch-action:none; cursor:crosshair; display:block;"></canvas>
      </div>

      ${existingForms.length ? `
        <div style="margin-bottom:10px; font-family:sans-serif;">
          <div style="font-size:11px; font-weight:800; color:#7c2d12; margin-bottom:4px;">Saved Hardbook Forms (${existingForms.length}):</div>
          <div style="display:flex; gap:6px; overflow-x:auto;">
            ${existingForms.map((src, fIdx) => `<a href="${src}" download="${mcEscapeHtml(initialName)}_${party}_Hardbook_${fIdx + 1}.png"><img src="${src}" style="height:64px; border:1px solid #78716c; border-radius:4px;" /></a>`).join("")}
          </div>
        </div>
      ` : ""}

      <div style="display:flex; gap:8px; flex-wrap:wrap; font-family:sans-serif;">
        <button type="button" id="hb2h-save-png-btn" style="flex:2; min-width:190px; padding:10px; border-radius:8px; border:none; background:#7c2d12; color:#fef3c7; font-weight:800; font-size:12.5px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
          Save Hardbook PNG
        </button>
        <button type="button" onclick="window.print()" style="flex:1; padding:10px; border-radius:8px; border:1px solid #7c2d12; background:#fff; color:#7c2d12; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
          Print
        </button>
        <button type="button" id="hb2h-wa-btn" style="flex:1; padding:10px; border-radius:8px; border:none; background:#25D366; color:#fff; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.88 11.88 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zm-8.46 18.32h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.64-.23-.37a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.43-9.88 9.88-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.89 6.98c0 5.45-4.43 9.88-9.88 9.88zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"/></svg>
          WhatsApp
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const syncText = () => {
    const n = document.getElementById("hb2h-name").value.trim() || initialName;
    const d = document.getElementById("hb2h-date").value.trim() || dateStr;
    const m = document.getElementById("hb2h-model").value.trim() || item.mobileName;
    const im = document.getElementById("hb2h-imei").value.trim();
    const pr = document.getElementById("hb2h-price").value.trim() || "0";
    document.getElementById("hb2h-hi-text").textContent = getHiText(n, d, m, im, pr);
    document.getElementById("hb2h-en-text").textContent = getEnText(n, d, m, im, pr);
  };
  ["hb2h-name", "hb2h-date", "hb2h-model", "hb2h-imei", "hb2h-price"].forEach((fid) =>
    document.getElementById(fid).addEventListener("input", syncText)
  );

  // Face photo capture/upload
  const handleFaceFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    activeFaceUrl = await mcCompressImageFile(f, 700, 0.85);
    document.getElementById("hb2h-face-preview").innerHTML = `<img src="${activeFaceUrl}" style="width:100%; height:100%; object-fit:cover;" />`;
  };
  document.getElementById("hb2h-face-cam").addEventListener("change", handleFaceFile);
  document.getElementById("hb2h-face-file").addEventListener("change", handleFaceFile);

  // Signature pad
  const canvas = document.getElementById("hb2h-sign-canvas");
  const ctx = canvas.getContext("2d");
  ctx.lineWidth = 2.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#1e3a8a";
  let drawing = false;
  let hasDrawnSignature = false;

  if (existingSignUrl) {
    const sImg = new Image();
    sImg.onload = () => {
      ctx.drawImage(sImg, 10, 10, canvas.width - 20, canvas.height - 20);
      hasDrawnSignature = true;
    };
    sImg.src = existingSignUrl;
  }

  const getPos = (e) => {
    const r = canvas.getBoundingClientRect();
    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    const cy = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: ((cx - r.left) / r.width) * canvas.width, y: ((cy - r.top) / r.height) * canvas.height };
  };
  const startDraw = (e) => { e.preventDefault(); drawing = true; hasDrawnSignature = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
  const moveDraw = (e) => { if (!drawing) return; e.preventDefault(); const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
  const endDraw = () => { drawing = false; };
  canvas.addEventListener("mousedown", startDraw);
  canvas.addEventListener("mousemove", moveDraw);
  window.addEventListener("mouseup", endDraw);
  canvas.addEventListener("touchstart", startDraw, { passive: false });
  canvas.addEventListener("touchmove", moveDraw, { passive: false });
  canvas.addEventListener("touchend", endDraw);

  const closeModal = () => {
    window.removeEventListener("mouseup", endDraw);
    modal.remove();
  };
  document.getElementById("mc-2h-close-top").onclick = closeModal;
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

  document.getElementById("hb2h-sign-clear").onclick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasDrawnSignature = false;
  };

  const loadSignImg = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 10, 10, canvas.width - 20, canvas.height - 20);
      hasDrawnSignature = true;
    };
    img.src = URL.createObjectURL(f);
  };
  document.getElementById("hb2h-sign-cam").addEventListener("change", loadSignImg);
  document.getElementById("hb2h-sign-file").addEventListener("change", loadSignImg);

  document.getElementById("hb2h-wa-btn").onclick = () => window.mcShare2ndHandWhatsApp(id);

  document.getElementById("hb2h-save-png-btn").onclick = async () => {
    if (!hasDrawnSignature) {
      window.mcShowToast("Please sign (or upload signature photo) first.", true);
      return;
    }

    const finalName = document.getElementById("hb2h-name").value.trim() || initialName;
    const finalPhone = document.getElementById("hb2h-phone").value.trim();
    const finalIdNo = document.getElementById("hb2h-idno").value.trim();
    const finalDate = document.getElementById("hb2h-date").value.trim() || dateStr;
    const finalModel = document.getElementById("hb2h-model").value.trim() || item.mobileName;
    const finalImei = document.getElementById("hb2h-imei").value.trim();
    const finalPrice = document.getElementById("hb2h-price").value.trim() || String(initialPrice);

    const certCanvas = document.createElement("canvas");
    certCanvas.width = 920;
    certCanvas.height = 920;
    const c = certCanvas.getContext("2d");

    c.fillStyle = "#fbf7ec";
    c.fillRect(0, 0, 920, 920);
    c.strokeStyle = "#e7e0cf";
    c.lineWidth = 1;
    for (let y = 175; y < 875; y += 34) {
      c.beginPath(); c.moveTo(42, y); c.lineTo(878, y); c.stroke();
    }
    c.strokeStyle = "#dc2626";
    c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(76, 155); c.lineTo(76, 880); c.stroke();

    c.strokeStyle = "#7c2d12";
    c.lineWidth = 4;
    c.strokeRect(20, 20, 880, 880);
    c.lineWidth = 1.5;
    c.strokeRect(28, 28, 864, 864);

    c.fillStyle = "#451a03";
    c.font = "bold 32px Georgia, serif";
    c.textAlign = "center";
    c.fillText("MOBILE CLINIC", 460, 68);
    c.font = "bold 15px Georgia, serif";
    c.fillStyle = "#7c2d12";
    c.fillText(`${partyTitleHi}  |  ${partyTitleEn}`, 460, 96);

    c.textAlign = "left";
    c.font = "bold 14px 'Courier New', monospace";
    c.fillStyle = "#292524";
    c.fillText(`Register No.: ${regSerial}`, 44, 134);
    c.textAlign = "right";
    c.fillText(`Date: ${finalDate}`, 874, 134);

    c.strokeStyle = "#7c2d12";
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(36, 148); c.lineTo(884, 148); c.stroke();

    // Draw Face Picture frame at top right of body
    c.strokeStyle = "#57534e";
    c.lineWidth = 1.5;
    c.strokeRect(695, 168, 175, 200);
    if (activeFaceUrl) {
      await new Promise((res) => {
        const fImg = new Image();
        fImg.onload = () => {
          const sc = Math.min(167 / fImg.width, 172 / fImg.height);
          const w = fImg.width * sc;
          const h = fImg.height * sc;
          c.drawImage(fImg, 695 + (175 - w) / 2, 172 + (176 - h) / 2, w, h);
          res();
        };
        fImg.onerror = res;
        fImg.src = activeFaceUrl;
      });
    } else {
      c.fillStyle = "#78716c";
      c.font = "bold 13px sans-serif";
      c.textAlign = "center";
      c.fillText("FACE PHOTO", 782, 265);
    }
    c.fillStyle = "#1c1917";
    c.font = "bold 12px Georgia, serif";
    c.textAlign = "center";
    c.fillText(`${isSeller ? "Seller" : "Buyer"} Face Photo`, 782, 360);

    // Party info
    c.textAlign = "left";
    c.font = "bold 17px Georgia, serif";
    c.fillStyle = "#1c1917";
    c.fillText(`${isSeller ? "Seller" : "Buyer"} Name:  ${finalName}`, 92, 188);
    c.fillText(`Mobile #:  ${finalPhone || "—"}`, 92, 224);
    c.fillText(`Govt ID #:  ${finalIdNo || "—"}`, 92, 260);
    c.fillText(`Model:  ${finalModel}`, 92, 296);
    c.fillText(`IMEI:  ${finalImei || "—"}`, 92, 332);
    c.fillText(`Amount:  Rs. ${finalPrice}/-`, 92, 368);

    const drawWrapped = (text, x, y, maxW, lineH) => {
      const words = String(text || "").split(" ");
      let line = "";
      let curY = y;
      for (let i = 0; i < words.length; i++) {
        const test = line + words[i] + " ";
        if (c.measureText(test).width > maxW && i > 0) {
          c.fillText(line.trim(), x, curY);
          line = words[i] + " ";
          curY += lineH;
        } else {
          line = test;
        }
      }
      c.fillText(line.trim(), x, curY);
    };

    c.fillStyle = "#7c2d12";
    c.font = "bold 18px Georgia, serif";
    c.fillText("घोषणा पत्र (हिंदी):", 92, 420);
    c.fillStyle = "#1c1917";
    c.font = "18px Georgia, serif";
    drawWrapped(getHiText(finalName, finalDate, finalModel, finalImei, finalPrice), 92, 452, 770, 32);

    c.fillStyle = "#7c2d12";
    c.font = "bold 17px Georgia, serif";
    c.fillText("Declaration (English):", 92, 585);
    c.fillStyle = "#1c1917";
    c.font = "17px Georgia, serif";
    drawWrapped(getEnText(finalName, finalDate, finalModel, finalImei, finalPrice), 92, 616, 770, 30);

    // Stamp
    c.save();
    c.translate(225, 795);
    c.rotate(-0.08);
    c.strokeStyle = "rgba(153,27,27,0.75)";
    c.lineWidth = 2.5;
    c.strokeRect(-115, -36, 230, 72);
    c.fillStyle = "rgba(153,27,27,0.82)";
    c.font = "bold 16px Georgia, serif";
    c.textAlign = "center";
    c.fillText("MOBILE CLINIC", 0, -8);
    c.font = "bold 11px sans-serif";
    c.fillText("VERIFIED 2ND HAND LEDGER", 0, 11);
    c.fillText(finalDate, 0, 27);
    c.restore();

    // Signature
    c.textAlign = "left";
    c.strokeStyle = "#57534e";
    c.lineWidth = 1.5;
    c.strokeRect(485, 720, 380, 120);
    c.drawImage(canvas, 490, 724, 370, 112);
    c.fillStyle = "#1c1917";
    c.font = "bold 14px Georgia, serif";
    c.textAlign = "center";
    c.fillText(`${isSeller ? "Seller" : "Buyer"} Signature / हस्ताक्षर`, 675, 862);

    const pngUrl = certCanvas.toDataURL("image/png");
    const sigPngUrl = canvas.toDataURL("image/png");

    // Save Hardbook Form PNG, Face Photo & Signature back into record
    const fresh = getSecondHandPhones();
    const fIdx = fresh.findIndex((x) => x.id === id);
    if (fIdx !== -1) {
      const norm = normalizeSecondHandItem(fresh[fIdx]);
      const targetDocs = isSeller ? norm.sellerDocs : norm.buyerDocs;
      if (isSeller) {
        norm.sellerName = finalName;
        norm.sellerMobile = finalPhone || norm.sellerMobile;
        norm.sellerGovtIdNo = finalIdNo || norm.sellerGovtIdNo;
      } else {
        norm.buyerName = finalName;
        norm.buyerMobile = finalPhone || norm.buyerMobile;
        norm.buyerGovtIdNo = finalIdNo || norm.buyerGovtIdNo;
      }
      norm.mobileName = finalModel;
      norm.imei = finalImei || norm.imei;
      if (activeFaceUrl && !targetDocs.face.includes(activeFaceUrl)) {
        targetDocs.face.push(activeFaceUrl);
      }
      if (!targetDocs.sign.includes(sigPngUrl)) {
        targetDocs.sign.push(sigPngUrl);
      }
      targetDocs.form.push(pngUrl);
      fresh[fIdx] = norm;
      saveSecondHandPhones(fresh, norm);
      renderSecondHandWorkspace();
    }

    // Auto-download & toast
    const dl = document.createElement("a");
    dl.href = pngUrl;
    dl.download = `${finalName.replace(/[^a-z0-9]/gi, "_")}_${party}_Hardbook_Form.png`;
    document.body.appendChild(dl);
    dl.click();
    dl.remove();

    closeModal();
    window.mcShowToast(`📖 ${isSeller ? "Seller" : "Buyer"} Hardbook Form saved & downloaded!`);
  };
};

window.deleteSecondHandRecord = async function (id) {
  if (typeof window.mcGetEffectivePermissions === "function" && window.mcGetEffectivePermissions().canDelete === false) {
    window.mcShowToast("Only Shop Admin can delete 2nd hand records.", true);
    return;
  }
  const ok = await window.mcConfirmAction("Delete this 2nd-hand phone record?");
  if (!ok) return;
  const targetRec = getSecondHandPhones().find((x) => x.id === id);
  markShDeletedId(id);
  if (targetRec?._recoveredFromTxId) markShDeletedId(targetRec._recoveredFromTxId);
  const fb = window.mcFirebase?.getState?.();
  const existsInCloud = Boolean(fb && Array.isArray(fb.secondHandPhones) && fb.secondHandPhones.some((x) => x.id === id));
  if (fb && fb.user && existsInCloud && typeof window.mcFirebase.deleteSecondHandPhone === "function" && !String(id).startsWith("demo_sh_")) {
    try {
      await window.mcFirebase.deleteSecondHandPhone(id);
    } catch (err) {
      window.mcShowToast(err?.message || "Delete failed", true);
      return;
    }
  }
  saveSecondHandPhones(getLocalSecondHandRaw().filter((x) => x.id !== id));
  renderSecondHandWorkspace();
  window.mcShowToast("2nd-hand phone deleted");
};

// =========================================================
// 9. INIT
// =========================================================
function hookGlobalTableRenderers() {
  if (typeof window.renderTable === "function" && !window.renderTable._mcWrapped) {
    const origRenderTable = window.renderTable;
    const wrapped = function (...args) {
      const res = origRenderTable.apply(this, args);
      enforceNoSellButtonsAndAestheticCategories();
      decorateInventoryRowsWithSaler();
      enforceTop5RowsLimit();
      return res;
    };
    wrapped._mcWrapped = true;
    window.renderTable = wrapped;
  }
  if (typeof window.renderCustomerTable === "function" && !window.renderCustomerTable._mcWrapped) {
    const origCustTable = window.renderCustomerTable;
    const wrappedCust = function (...args) {
      const res = origCustTable.apply(this, args);
      enforceTop5RowsLimit();
      return res;
    };
    wrappedCust._mcWrapped = true;
    window.renderCustomerTable = wrappedCust;
  }
}

function initApp() {
  showMascotSplashScreen();
  injectRajasthaniCardTheme();
  wirePatternPickerIntoThemeButton();
  buildReorderedDock();
  enforceNoSellButtonsAndAestheticCategories();
  hookGlobalTableRenderers();
  enforceTop5RowsLimit();
  enableMobileKhataRowTaps();
  injectBiometricUnlockButton();

  [200, 600, 1200].forEach((ms) => {
    setTimeout(() => {
      hookGlobalTableRenderers();
      enableMobileKhataRowTaps();
      enforceTop5RowsLimit();
    }, ms);
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const txt = (btn.textContent || "").toLowerCase();
    if (txt.includes("dark") || txt.includes("light") || txt.includes("theme") || txt.includes("mode")) {
      setTimeout(injectRajasthaniCardTheme, 50);
    }
  });

  let mcObserverBusy = false;
  const obs = new MutationObserver((mutations) => {
    if (mcObserverBusy) return;

    const onlyOwnNodes = mutations.every((m) => {
      const target = m.target instanceof Element ? m.target : m.target.parentElement;
      return target && target.closest("#mc-app-dock, #mc-sections-hub, #mc-section-bar, #mc-quick-sell-modal, #mc-secondhand-view, #mc-repairing-view, #mc-folder-finder-view, #mc-bills-view, #mc-admin-view, #mc-tx-detail-modal, #mc-pay-import-modal, #mc-remote-lock-overlay, #mc-account-modal, #mc-worker-preview-banner, #mc-bg-pattern-bar, #mc-rajasthani-theme-css, #mc-fallback-passbook-modal, #mc-sh-docs-modal, #mc-wa-share-modal, #mc-edit-folder-modal, #mc-custom-folder-modal, #mc-quick-quality-modal, #mc-day-only-cal-modal, #mc-pay-date-cal-modal, #mc-saler-pills-wrapper, #mc-confirm-modal, #mc-mobile-details-modal, #mc-mob-sold-modal, #mc-daily-earnings-modal, #mc-toast-banner, [data-mc-indian-wrap]");
    });
    if (onlyOwnNodes) return;

    clearTimeout(window._mcWsT);
    window._mcWsT = setTimeout(() => {
      mcObserverBusy = true;
      try {
        hideRedundantTopBar();
        wirePatternPickerIntoThemeButton();
        enforceNoSellButtonsAndAestheticCategories();
        hookGlobalTableRenderers();
        enforceTop5RowsLimit();
        enableMobileKhataRowTaps();
        injectBiometricUnlockButton();
      } finally {
        mcObserverBusy = false;
      }
    }, 80);
  });

  obs.observe(document.body, { childList: true, subtree: true });

  // Live cross-phone sync subscription for 2nd Hand Phones & shared shop lists
  let shCloudSubDone = false;
  const bindSharedCloudSync = () => {
    if (shCloudSubDone) return true;
    if (!window.mcFirebase || typeof window.mcFirebase.subscribe !== "function") return false;
    shCloudSubDone = true;
    let lastListsJson = "";
    let lastShSig = "";
    window.mcFirebase.subscribe((fbState) => {
      if (!fbState || !fbState.user) return;
      // 1) Sync shared lists (Salers & Purchasers, Folder boxes & overrides)
      const sl = fbState.shopLists || {};
      const nextListsJson = JSON.stringify({
        s: sl.section_salers?.mapData || null,
        fb: sl.folder_boxes?.mapData || null,
        fo: sl.folder_overrides?.mapData || null,
        cf: sl.custom_folder_cards?.listData || null,
        ds: sl.delhi_suppliers?.listData || null,
        is: sl.item_salers?.mapData || null
      });
      if (nextListsJson !== lastListsJson) {
        lastListsJson = nextListsJson;
        if (sl.section_salers?.mapData && typeof window.mcApplyCloudSectionSalers === "function") {
          window.mcApplyCloudSectionSalers(sl.section_salers.mapData);
        }
        if (sl.item_salers?.mapData && typeof sl.item_salers.mapData === "object") {
          localStorage.setItem(MC_ITEM_SALERS_KEY, JSON.stringify(sl.item_salers.mapData));
          if (typeof window.renderTable === "function") {
            const invView = document.getElementById("view-inventory");
            if (invView && !invView.classList.contains("hidden")) window.renderTable();
          }
        }
        if (sl.folder_boxes?.mapData && typeof sl.folder_boxes.mapData === "object") {
          const cloudCount = Object.keys(sl.folder_boxes.mapData).length;
          let localCount = 0;
          try { localCount = Object.keys(JSON.parse(localStorage.getItem(MC_FOLDER_BOXES_KEY) || "{}")).length; } catch {}
          if (cloudCount > 0 || localCount === 0) {
            localStorage.setItem(MC_FOLDER_BOXES_KEY, JSON.stringify(sl.folder_boxes.mapData));
          }
        }
        if (sl.folder_overrides?.mapData && typeof sl.folder_overrides.mapData === "object") {
          const cloudCount = Object.keys(sl.folder_overrides.mapData).length;
          let localCount = 0;
          try { localCount = Object.keys(JSON.parse(localStorage.getItem(MC_FOLDER_OVERRIDES_KEY) || "{}")).length; } catch {}
          if (cloudCount > 0 || localCount === 0) {
            localStorage.setItem(MC_FOLDER_OVERRIDES_KEY, JSON.stringify(sl.folder_overrides.mapData));
          }
        }
        if (Array.isArray(sl.custom_folder_cards?.listData)) {
          let localLen = 0;
          try { localLen = JSON.parse(localStorage.getItem(MC_CUSTOM_FOLDER_CARDS_KEY) || "[]").length; } catch {}
          if (sl.custom_folder_cards.listData.length > 0 || localLen === 0) {
            localStorage.setItem(MC_CUSTOM_FOLDER_CARDS_KEY, JSON.stringify(sl.custom_folder_cards.listData));
          }
        }
        if (Array.isArray(sl.delhi_suppliers?.listData)) {
          let localLen = 0;
          try { localLen = JSON.parse(localStorage.getItem(MC_DELHI_SUPPLIERS_KEY) || "[]").length; } catch {}
          if (sl.delhi_suppliers.listData.length > 0 || localLen === 0) {
            localStorage.setItem(MC_DELHI_SUPPLIERS_KEY, JSON.stringify(sl.delhi_suppliers.listData));
          }
        }
        const ffView = document.getElementById("mc-folder-finder-view");
        if (ffView && ffView.style.display !== "none" && !document.querySelector("#mc-edit-folder-modal")) {
          renderFolderFinderWorkspace();
        }
      }
      // 2) Auto-sync local-only & unsynced SOLD updates to Firestore ONCE per ID (never drop distinct units!)
      const shArr = Array.isArray(fbState.secondHandPhones) ? fbState.secondHandPhones : [];
      if (fbState.roleResolved && (fbState.isAdmin || fbState.isRegisteredWorker) && typeof window.mcFirebase.saveSecondHandPhone === "function") {
        if (!window._mcShAutoMigratedIds) window._mcShAutoMigratedIds = new Set();
        const deletedSet = getShDeletedIds();
        const txLinks = getShTxLinks();
        const cloudById = new Map(shArr.map((c) => [String(c?.id || ""), c]));
        const toPush = [];
        // Local-only non-demo phones + local SOLD phones still marked IN_STOCK in cloud
        getLocalSecondHandRaw().forEach((loc) => {
          const lid = String(loc?.id || "");
          if (!lid || lid.startsWith("demo_sh_") || deletedSet.has(lid) || window._mcShAutoMigratedIds.has(lid)) return;
          const cloudDoc = cloudById.get(lid);
          if (!cloudDoc) {
            toPush.push(loc);
          } else if (loc.status === "SOLD" && cloudDoc.status !== "SOLD") {
            toPush.push({ ...cloudDoc, ...loc, id: lid, status: "SOLD" });
          }
        });
        // Truly orphaned legacy 2nd Hand Purchase Bills in Firestore (skip anything already linked/existing)
        const txList = Array.isArray(fbState.transactions) ? fbState.transactions : [];
        extractSecondHandRecordsFromTransactions(txList, [...shArr, ...toPush]).forEach((rec) => {
          const rid = String(rec?.id || "");
          const rtx = String(rec?._recoveredFromTxId || "");
          if (!rid || deletedSet.has(rid) || window._mcShAutoMigratedIds.has(rid)) return;
          if (rtx && txLinks[rtx]) return;
          if (!shArr.some((c) => shPhoneMatchesKey(c, rec)) && !toPush.some((p) => shPhoneMatchesKey(p, rec))) {
            toPush.push(rec);
          }
        });
        if (toPush.length > 0) {
          toPush.forEach((p) => window._mcShAutoMigratedIds.add(String(p.id)));
          setTimeout(() => {
            toPush.forEach((p) => {
              void window.mcFirebase.saveSecondHandPhone(p).catch(() => {});
            });
          }, 400);
        }
      }

      // 2b) Safe Admin-only cleanup: ONLY remove phantom sh_tx_* duplicate docs matching an existing real record
      if (fbState.roleResolved && fbState.isAdmin && !window._mcShDeduped && shArr.length > 1 && typeof window.mcFirebase.deleteSecondHandPhone === "function") {
        window._mcShDeduped = true;
        const realDocs = shArr.filter((d) => !shIsRecoveredId(d.id));
        const dupIdsToDelete = [];
        shArr.forEach((docItem) => {
          if (!shIsRecoveredId(docItem.id)) return;
          const realKeeper = realDocs.find((r) => shPhoneMatchesKey(r, docItem));
          if (realKeeper && docItem.id) {
            dupIdsToDelete.push(docItem.id);
          }
        });
        if (dupIdsToDelete.length > 0) {
          setTimeout(() => {
            dupIdsToDelete.forEach((did) => {
              markShDeletedId(did);
              void window.mcFirebase.deleteSecondHandPhone(did).catch(() => {});
            });
          }, 900);
        }
      }

      // 3) Live update 2nd Hand Phones view immediately when another phone adds/edits/sells/deletes
      const tx2ndSig = (Array.isArray(fbState.transactions) ? fbState.transactions : [])
        .filter((t) => /2nd\s*hand/i.test(String(t?.notes || "")) || /2nd\s*hand/i.test(String(t?.items?.[0]?.name || "")))
        .map((t) => `${t.id}:${t.txDate}:${t.totalAmount}`)
        .join(",");
      const shSig = shArr
        .map((p) => `${p.id}:${p.status}:${p.date}:${p.imei}:${p.imei2 || ""}:${p.sellPrice}:${p.soldDate}:${p.mobileName}:${p.price}:${p.sellerName || ""}:${p.buyerName || ""}`)
        .join("|") + "||" + tx2ndSig;
      if (shSig !== lastShSig) {
        lastShSig = shSig;
        const shView = document.getElementById("mc-secondhand-view");
        if (shView && shView.style.display !== "none" && !mcShFormOpen && !document.getElementById("mc-sh-sell-modal") && !document.getElementById("mc-sh-edit-modal") && !document.getElementById("mc-live-imei-scanner")) {
          renderSecondHandWorkspace();
        }
      }
    });
    return true;
  };
  if (!bindSharedCloudSync()) {
    setTimeout(bindSharedCloudSync, 400);
    setTimeout(bindSharedCloudSync, 1400);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}