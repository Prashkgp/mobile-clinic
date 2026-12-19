// Dedicated Visual Month & Year Calendar Picker Module
const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr",
  "May", "Jun", "Jul", "Aug",
  "Sep", "Oct", "Nov", "Dec"
];

let calTargetInputId = null;
let calTargetBtnId = null;
let calOnSelectCallback = null;
let calViewingYear = new Date().getFullYear();

function formatYMButtonLabel(ymStr) {
  if (!ymStr || !ymStr.includes("-")) return "📅 Select Month";
  const [y, m] = ymStr.split("-").map(Number);
  return `📅 ${MONTH_NAMES_SHORT[m - 1]} ${y}`;
}

function setMonthFieldValue(inputId, btnId, ymStr) {
  const hiddenInput = document.getElementById(inputId);
  const triggerBtn = document.getElementById(btnId);
  if (hiddenInput) hiddenInput.value = ymStr;
  if (triggerBtn) triggerBtn.textContent = formatYMButtonLabel(ymStr);
}

function openMonthCalendar(inputId, btnId, onSelectCallback) {
  calTargetInputId = inputId;
  calTargetBtnId = btnId;
  calOnSelectCallback = onSelectCallback || null;

  const currentVal = document.getElementById(inputId)?.value;
  if (currentVal && currentVal.includes("-")) {
    calViewingYear = Number(currentVal.split("-")[0]);
  } else {
    calViewingYear = new Date().getFullYear();
  }

  renderMonthCalendarGrid();
  document.getElementById("month-calendar-modal").classList.remove("hidden");
}

function changeCalendarYear(delta) {
  calViewingYear += delta;
  renderMonthCalendarGrid();
}

function renderMonthCalendarGrid() {
  document.getElementById("cal-display-year").textContent = calViewingYear;
  const grid = document.getElementById("cal-months-grid");
  grid.innerHTML = "";

  const activeVal = document.getElementById(calTargetInputId)?.value || "";

  MONTH_NAMES_SHORT.forEach((monthLabel, idx) => {
    const monthNum = String(idx + 1).padStart(2, "0");
    const ymValue = `${calViewingYear}-${monthNum}`;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-month-tile" + (activeVal === ymValue ? " selected" : "");
    btn.textContent = monthLabel;
    btn.onclick = () => pickMonthFromCalendar(ymValue);

    grid.appendChild(btn);
  });
}

function pickMonthFromCalendar(ymValue) {
  if (calTargetInputId && calTargetBtnId) {
    setMonthFieldValue(calTargetInputId, calTargetBtnId, ymValue);
  }
  closeMonthCalendar();
  if (typeof calOnSelectCallback === "function") {
    calOnSelectCallback();
  }
}

function selectCurrentMonthInCalendar() {
  const now = new Date();
  const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  pickMonthFromCalendar(currentYM);
}

function closeMonthCalendar() {
  document.getElementById("month-calendar-modal").classList.add("hidden");
}

function closeMonthCalendarOnBackdrop(event) {
  if (event.target.id === "month-calendar-modal") {
    closeMonthCalendar();
  }
}