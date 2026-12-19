// The main idea: all expenses live in one list called "expenses". When you add,
// delete or filter, we update our data first, and then call render(), which
// redraws the page from that data. So the page always matches the list.


// ---------- STEP 1: The data ----------
// Each category keeps its own color everywhere, whatever the filters show.
// The order is chosen so that neighbors in the chart are easy to tell apart,
// also for people who are color-blind.
const categories = [
  { name: "Food", color: "#257de0" },
  { name: "Transport", color: "#f47230" },
  { name: "Bills", color: "#00b894" },
  { name: "Shopping", color: "#f2a600" },
  { name: "Fun", color: "#ee7fac" },
  { name: "Other", color: "#008a17" },
];

// The name we save the expenses under in localStorage
const storageKey = "expense-tracker-expenses";

// One expense looks like this:
// { id: "…", description: "Groceries", cents: 1250, category: "Food", date: "2026-01-31" }
// We store whole cents because computers make tiny mistakes with decimals:
// 0.1 + 0.2 gives 0.30000000000000004. Whole numbers add up exactly.
// The newest addition is always at the end of the list.
let expenses = [];

let chart = null; // the Chart.js drawing, made the first time we need it


// ---------- STEP 2: Find the elements on the page ----------
const storageWarning = document.getElementById("storage-warning");
const monthTotal = document.getElementById("month-total");
const overallTotal = document.getElementById("overall-total");

const form = document.getElementById("expense-form");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const categorySelect = document.getElementById("category");
const dateInput = document.getElementById("date");
const formError = document.getElementById("form-error");
const formMessage = document.getElementById("form-message");

const categoryFilter = document.getElementById("category-filter");
const monthFilter = document.getElementById("month-filter");
const clearFiltersButton = document.getElementById("clear-filters");

const chartCard = document.getElementById("chart-card");
const chartBox = document.getElementById("chart-box");
const chartCanvas = document.getElementById("chart");
const chartTotal = document.getElementById("chart-total");
const chartMissing = document.getElementById("chart-missing");
const legend = document.getElementById("legend");

const listHeading = document.getElementById("list-heading");
const emptyMessage = document.getElementById("empty-message");
const expenseList = document.getElementById("expense-list");


// ---------- STEP 3: Small helpers ----------
const moneyFormat = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

// 1250 -> "$12.50"
function formatMoney(cents) {
  return moneyFormat.format(cents / 100);
}

// Turns what you typed into cents, or gives null if it isn't a proper amount.
// Accepts 12, 12.5, 12.50, .50, $12.50 and 12,50 (a comma for the decimals).
function parseAmount(text) {
  const match = text.trim().match(/^\$?\s*(?=.*\d)(\d{0,7})(?:[.,](\d{1,2}))?$/);
  if (!match) return null;

  const dollars = Number(match[1]);
  // "5" after the point means 50 cents, so fill it up to two digits
  const cents = Number((match[2] || "").padEnd(2, "0"));
  return dollars * 100 + cents;
}

// Today as "2026-01-31". We build it from the local date on purpose:
// toISOString() uses UTC, which is already tomorrow on a Canadian evening.
function getToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// "2026-01-31" -> "2026-01"
function getMonth(date) {
  return date.slice(0, 7);
}

// Turns "2026-01-31" into a Date in local time. Months count from 0 in JavaScript.
function toLocalDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// "2026-01-31" -> "Jan 31, 2026"
function formatDate(date) {
  return toLocalDate(date).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
}

// "2026-01" -> "January 2026"
function formatMonth(month) {
  return toLocalDate(month + "-01").toLocaleDateString("en-CA", { month: "long", year: "numeric" });
}

function addUp(list) {
  return list.reduce((sum, expense) => sum + expense.cents, 0);
}

function getColor(categoryName) {
  return categories.find((category) => category.name === categoryName).color;
}

// Makes an element with a class and text. textContent shows the text exactly as
// typed, so a description containing HTML can't change the page.
function makeElement(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function makeSwatch(categoryName) {
  const swatch = makeElement("span", "swatch");
  swatch.style.backgroundColor = getColor(categoryName);
  return swatch;
}


// ---------- STEP 4: Save and load ----------
// localStorage only holds text, so JSON.stringify turns the list into text and
// JSON.parse turns it back. "try" is needed because browsers can block storage.
function saveExpenses() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(expenses));
    storageWarning.hidden = true;
  } catch {
    storageWarning.hidden = false;
  }
}

// Checks one saved item, so damaged data can't break the page
function isValidExpense(item) {
  return Boolean(item) &&
    typeof item.id === "string" &&
    typeof item.description === "string" &&
    Number.isInteger(item.cents) && item.cents > 0 &&
    categories.some((category) => category.name === item.category) &&
    /^\d{4}-\d{2}-\d{2}$/.test(item.date);
}

function loadExpenses() {
  let savedText = null;
  try {
    savedText = localStorage.getItem(storageKey);
  } catch {
    storageWarning.hidden = false;
  }

  try {
    const saved = JSON.parse(savedText);
    expenses = Array.isArray(saved) ? saved.filter(isValidExpense) : [];
  } catch {
    expenses = []; // the saved text was damaged
  }
}


// ---------- STEP 5: The filters ----------
// An empty value means "All"
function getFilteredExpenses() {
  return expenses.filter((expense) =>
    (categoryFilter.value === "" || expense.category === categoryFilter.value) &&
    (monthFilter.value === "" || getMonth(expense.date) === monthFilter.value));
}

// The month menu only offers months that have expenses, newest first
function renderFilters() {
  const selected = monthFilter.value;
  // A Set keeps only one of each month. These sort correctly as plain text.
  const months = [...new Set(expenses.map((expense) => getMonth(expense.date)))].sort().reverse();

  monthFilter.replaceChildren(new Option("All months", ""));
  for (const month of months) {
    monthFilter.add(new Option(formatMonth(month), month));
  }

  // Keep your choice, unless the last expense of that month was just deleted
  monthFilter.value = months.includes(selected) ? selected : "";
  clearFiltersButton.hidden = categoryFilter.value === "" && monthFilter.value === "";
}

function clearFilters() {
  categoryFilter.value = "";
  monthFilter.value = "";
  formMessage.textContent = "";
  render();
  categoryFilter.focus(); // the button you clicked has just disappeared
}


// ---------- STEP 6: Draw the page ----------
function render() {
  renderFilters(); // first, because the other parts use the chosen filters
  const filtered = getFilteredExpenses();

  renderTotals();
  renderChart(filtered);
  renderList(filtered);
}

// The totals use "expenses", not the filtered list, so filters don't change them
function renderTotals() {
  const thisMonth = getMonth(getToday());
  monthTotal.textContent = formatMoney(addUp(expenses.filter((expense) => getMonth(expense.date) === thisMonth)));
  overallTotal.textContent = formatMoney(addUp(expenses));
}

function renderList(filtered) {
  // Newest date first. For the same date, the one added last comes first:
  // reverse() puts the newest additions on top, and sort() keeps that order for ties.
  const sorted = [...filtered].reverse().sort((a, b) => b.date.localeCompare(a.date));
  expenseList.replaceChildren(...sorted.map(makeListItem));

  emptyMessage.hidden = filtered.length > 0;
  emptyMessage.textContent = expenses.length === 0
    ? "No expenses yet. Add your first one with the form."
    : "No expenses match these filters.";
}

function makeListItem(expense) {
  const item = document.createElement("li");

  const info = makeElement("div", "expense-info");
  const details = makeElement("div", "expense-details");
  details.append(makeSwatch(expense.category), `${expense.category} · ${formatDate(expense.date)}`);
  info.append(makeElement("div", "expense-description", expense.description), details);

  const deleteButton = makeElement("button", "delete-button", "Delete");
  deleteButton.type = "button";
  // Every button says "Delete", so tell screen readers which expense it's for
  deleteButton.setAttribute("aria-label", `Delete ${expense.description}, ${formatMoney(expense.cents)}`);
  deleteButton.addEventListener("click", () => deleteExpense(expense.id));

  item.append(info, makeElement("span", "expense-amount", formatMoney(expense.cents)), deleteButton);
  return item;
}


// ---------- STEP 7: The chart ----------
function renderChart(filtered) {
  chartCard.hidden = filtered.length === 0;
  if (filtered.length === 0) return;

  const total = addUp(filtered);

  // One slice for each category that has expenses
  const slices = categories
    .map((category) => ({
      ...category,
      cents: addUp(filtered.filter((expense) => expense.category === category.name)),
    }))
    .filter((slice) => slice.cents > 0);

  chartTotal.textContent = formatMoney(total);
  renderLegend(slices, total);

  // Chart.js comes from the internet. Without it, the rest of the page still works.
  const chartLoaded = typeof Chart !== "undefined";
  chartBox.hidden = !chartLoaded;
  chartMissing.hidden = chartLoaded;
  if (!chartLoaded) return;

  if (!chart) chart = makeChart();
  chart.data.labels = slices.map((slice) => slice.name);
  chart.data.datasets[0].data = slices.map((slice) => slice.cents);
  chart.data.datasets[0].backgroundColor = slices.map((slice) => slice.color);
  // The white gap between slices. A single slice is a full ring, so no gap.
  chart.data.datasets[0].borderWidth = slices.length > 1 ? 2 : 0;
  chart.update();
}

function makeChart() {
  // Some people set their device to show less movement
  const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return new Chart(chartCanvas, {
    type: "doughnut",
    data: { labels: [], datasets: [{ data: [], borderColor: "#ffffff" }] },
    options: {
      maintainAspectRatio: false, // the size comes from .chart-box in style.css
      cutout: "68%",              // the size of the hole
      animation: lessMotion ? false : { duration: 400 },
      plugins: {
        legend: { display: false }, // we make our own, with amounts
        tooltip: {
          callbacks: { label: (slice) => ` ${formatMoney(slice.raw)}` },
        },
      },
    },
  });
}

function renderLegend(slices, total) {
  legend.replaceChildren(...slices.map((slice) => {
    const percent = (slice.cents / total) * 100;
    const item = document.createElement("li");
    item.append(
      makeSwatch(slice.name),
      makeElement("span", "legend-name", slice.name),
      makeElement("span", "legend-amount", formatMoney(slice.cents)),
      makeElement("span", "legend-percent", percent < 1 ? "<1%" : `${Math.round(percent)}%`),
    );
    return item;
  }));
}


// ---------- STEP 8: Add and delete ----------
// Shows what's wrong and puts the cursor in that field
function showError(input, text) {
  formError.textContent = text;
  input.setAttribute("aria-invalid", "true");
  input.focus();
}

function clearFormMessages() {
  formError.textContent = "";
  formMessage.textContent = "";
  for (const input of [descriptionInput, amountInput, dateInput]) {
    input.removeAttribute("aria-invalid");
  }
}

function addExpense(event) {
  event.preventDefault(); // stop the browser from reloading the page
  clearFormMessages();

  const description = descriptionInput.value.trim();
  const cents = parseAmount(amountInput.value);

  if (description === "") {
    showError(descriptionInput, "Enter a description.");
    return;
  }
  if (cents === null) {
    showError(amountInput, "Enter an amount like 12.50, below 10 million.");
    return;
  }
  if (cents === 0) {
    showError(amountInput, "The amount must be at least $0.01.");
    return;
  }
  // The second check catches years with more than four digits
  if (dateInput.value === "" || dateInput.value.length !== 10) {
    showError(dateInput, "Choose a valid date.");
    return;
  }

  const expense = {
    // The time plus a random part, so no two expenses get the same id
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    description,
    cents,
    category: categorySelect.value,
    date: dateInput.value,
  };
  expenses.push(expense);
  saveExpenses();
  render();

  // Category and date stay, which is handy when you enter several in a row
  descriptionInput.value = "";
  amountInput.value = "";
  descriptionInput.focus();

  formMessage.textContent = getFilteredExpenses().includes(expense)
    ? `Added ${description}.`
    : `Added ${description}. Your filters are hiding it from the list.`;
}

function deleteExpense(id) {
  // Remember the position, to move the keyboard focus to the next Delete button
  const buttons = [...expenseList.querySelectorAll(".delete-button")];
  const position = buttons.indexOf(document.activeElement);

  expenses = expenses.filter((expense) => expense.id !== id);
  formMessage.textContent = "";
  saveExpenses();
  render();

  const buttonsLeft = expenseList.querySelectorAll(".delete-button");
  const next = buttonsLeft[Math.min(Math.max(position, 0), buttonsLeft.length - 1)];
  (next || listHeading).focus({ preventScroll: true });
}


// ---------- STEP 9: Start the page ----------
categoryFilter.add(new Option("All categories", ""));
for (const category of categories) {
  categorySelect.add(new Option(category.name));
  categoryFilter.add(new Option(category.name));
}
dateInput.value = getToday();

form.addEventListener("submit", addExpense);
clearFiltersButton.addEventListener("click", clearFilters);
for (const filter of [categoryFilter, monthFilter]) {
  filter.addEventListener("change", () => {
    formMessage.textContent = "";
    render();
  });
}

// If the app is open in two tabs, this picks up changes made in the other one,
// so the tabs don't overwrite each other's expenses
window.addEventListener("storage", () => {
  loadExpenses();
  render();
});

loadExpenses();
render();
