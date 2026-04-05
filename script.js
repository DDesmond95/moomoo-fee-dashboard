let allRows = [];
let filteredRows = [];
let currentPage = 1;
let rowsPerPage = 20;
let currentSortKey = "Round Trip Fee (%)";
let currentSortDirection = "asc";
let toastTimer = null;

const COLUMN_ORDER = [
  "Quantity",
  "Transaction Amount (USD)",
  "Buying Fee (USD)",
  "Selling Fee (USD)",
  "Round Trip Fee (USD)",
  "Buying Fee (%)",
  "Selling Fee (%)",
  "Round Trip Fee (%)"
];

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  bindEvents();
  init();
});

async function init() {
  try {
    showToast("Loading data...");
    await loadCSV();
    filteredRows = [...allRows];
    applyFilters({ resetPage: true, silent: true });
    showToast("Data loaded successfully.");
  } catch (error) {
    console.error(error);
    document.body.innerHTML = `
      <div style="padding:32px;font-family:Arial,sans-serif">
        Failed to load dashboard data: ${escapeHtml(error.message)}
      </div>
    `;
  }
}

function initTheme() {
  const savedTheme = localStorage.getItem("theme");
  const systemDark =
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;

  const theme = savedTheme || (systemDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
  updateThemeToggleLabel(theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("theme", next);
  updateThemeToggleLabel(next);
  showToast(`Switched to ${next} mode.`);
}

function updateThemeToggleLabel(theme) {
  const btn = document.getElementById("themeToggleBtn");
  if (btn) {
    btn.textContent = theme === "dark" ? "Light Mode" : "Dark Mode";
  }
}

async function loadCSV() {
  const response = await fetch("etf_fees.csv", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Unable to load etf_fees.csv");
  }

  const text = await response.text();
  const rows = parseCSV(text);

  allRows = rows
    .map((row) => ({
      "Quantity": toNumber(row["Quantity"]),
      "Transaction Amount (USD)": toNumber(row["Transaction Amount (USD)"]),
      "Buying Fee (USD)": toNumber(row["Buying Fee (USD)"]),
      "Selling Fee (USD)": toNumber(row["Selling Fee (USD)"]),
      "Round Trip Fee (USD)": toNumber(row["Round Trip Fee (USD)"]),
      "Buying Fee (%)": toNumber(row["Buying Fee (%)"]),
      "Selling Fee (%)": toNumber(row["Selling Fee (%)"]),
      "Round Trip Fee (%)": toNumber(row["Round Trip Fee (%)"])
    }))
    .filter((row) => Number.isFinite(row["Quantity"]));
}

function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  if (!lines.length) return [];

  const headers = splitCSVLine(lines[0]);

  return lines.slice(1).filter(Boolean).map((line) => {
    const values = splitCSVLine(line);
    const row = {};
    headers.forEach((header, index) => {
      row[header] = values[index] ?? "";
    });
    return row;
  });
}

function splitCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }

  result.push(current);
  return result.map((part) => part.trim());
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function bindEvents() {
  document
    .getElementById("themeToggleBtn")
    .addEventListener("click", toggleTheme);

  document.getElementById("applyFiltersBtn").addEventListener("click", () => {
    applyFilters({ resetPage: true });
  });

  document.getElementById("clearFiltersBtn").addEventListener("click", () => {
    clearFilters();
  });

  document.getElementById("refreshBtn").addEventListener("click", async () => {
    await init();
  });

  document.getElementById("resetAllBtn").addEventListener("click", () => {
    clearFilters();
    currentSortKey = "Round Trip Fee (%)";
    currentSortDirection = "asc";
    rowsPerPage = 20;

    document.getElementById("sortBy").value = currentSortKey;
    document.getElementById("sortDirection").value = currentSortDirection;
    document.getElementById("rowsPerPage").value = "20";

    filteredRows = [...allRows];
    currentPage = 1;
    renderAll();
    showToast("Dashboard reset.");
  });

  document.getElementById("rowsPerPage").addEventListener("change", (event) => {
    rowsPerPage = Number(event.target.value) || 20;
    currentPage = 1;
    renderAll();
  });

  document.getElementById("sortBy").addEventListener("change", (event) => {
    currentSortKey = event.target.value;
  });

  document.getElementById("sortDirection").addEventListener("change", (event) => {
    currentSortDirection = event.target.value;
  });

  document
    .getElementById("downloadFilteredBtn")
    .addEventListener("click", downloadFilteredCSV);

  document.getElementById("prevPageBtn").addEventListener("click", () => {
    if (currentPage > 1) {
      currentPage -= 1;
      renderFullTable(sortRows(filteredRows));
    }
  });

  document.getElementById("nextPageBtn").addEventListener("click", () => {
    const totalPages = getTotalPages(filteredRows);
    if (currentPage < totalPages) {
      currentPage += 1;
      renderFullTable(sortRows(filteredRows));
    }
  });

  document.querySelectorAll("#fullTable thead th[data-key]").forEach((th) => {
    th.addEventListener("click", () => {
      const clickedKey = th.dataset.key;
      if (currentSortKey === clickedKey) {
        currentSortDirection = currentSortDirection === "asc" ? "desc" : "asc";
      } else {
        currentSortKey = clickedKey;
        currentSortDirection = "asc";
      }

      document.getElementById("sortBy").value = currentSortKey;
      document.getElementById("sortDirection").value = currentSortDirection;
      currentPage = 1;
      renderAll();
    });
  });

  [
    "minQuantity",
    "maxQuantity",
    "maxRoundTripPct",
    "maxBuyingPct",
    "maxSellingPct",
    "quantitySearch"
  ].forEach((id) => {
    document.getElementById(id).addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        applyFilters({ resetPage: true });
      }
    });
  });
}

function applyFilters({ resetPage = false, silent = false } = {}) {
  const minQuantity = getNumericInputValue("minQuantity");
  const maxQuantity = getNumericInputValue("maxQuantity");
  const maxRoundTripPct = getNumericInputValue("maxRoundTripPct");
  const maxBuyingPct = getNumericInputValue("maxBuyingPct");
  const maxSellingPct = getNumericInputValue("maxSellingPct");
  const quantitySearch = document
    .getElementById("quantitySearch")
    .value.trim();

  currentSortKey = document.getElementById("sortBy").value;
  currentSortDirection = document.getElementById("sortDirection").value;
  rowsPerPage = Number(document.getElementById("rowsPerPage").value) || 20;

  filteredRows = allRows.filter((row) => {
    if (Number.isFinite(minQuantity) && row["Quantity"] < minQuantity) return false;
    if (Number.isFinite(maxQuantity) && row["Quantity"] > maxQuantity) return false;
    if (
      Number.isFinite(maxRoundTripPct) &&
      row["Round Trip Fee (%)"] > maxRoundTripPct
    ) return false;
    if (
      Number.isFinite(maxBuyingPct) &&
      row["Buying Fee (%)"] > maxBuyingPct
    ) return false;
    if (
      Number.isFinite(maxSellingPct) &&
      row["Selling Fee (%)"] > maxSellingPct
    ) return false;
    if (quantitySearch && !String(row["Quantity"]).includes(quantitySearch)) return false;

    return true;
  });

  if (resetPage) currentPage = 1;
  renderAll();

  if (!silent) {
    showToast(`Filters applied. ${filteredRows.length} row(s) matched.`);
  }
}

function clearFilters() {
  [
    "minQuantity",
    "maxQuantity",
    "maxRoundTripPct",
    "maxBuyingPct",
    "maxSellingPct",
    "quantitySearch"
  ].forEach((id) => {
    document.getElementById(id).value = "";
  });

  document.getElementById("sortBy").value = "Round Trip Fee (%)";
  document.getElementById("sortDirection").value = "asc";
  document.getElementById("rowsPerPage").value = "20";

  currentSortKey = "Round Trip Fee (%)";
  currentSortDirection = "asc";
  rowsPerPage = 20;
  currentPage = 1;

  filteredRows = [...allRows];
  renderAll();
  showToast("Filters cleared.");
}

function renderAll() {
  const sortedRows = sortRows(filteredRows);
  updateSummary(sortedRows);
  renderTopTable(sortedRows);
  renderFullTable(sortedRows);
  updateResultCount(sortedRows);
  updatePaginationInfo(sortedRows);
}

function sortRows(rows) {
  const cloned = [...rows];
  cloned.sort((a, b) => {
    const aVal = a[currentSortKey];
    const bVal = b[currentSortKey];

    if (typeof aVal === "number" && typeof bVal === "number") {
      return currentSortDirection === "asc" ? aVal - bVal : bVal - aVal;
    }

    const aText = String(aVal ?? "");
    const bText = String(bVal ?? "");
    return currentSortDirection === "asc"
      ? aText.localeCompare(bText)
      : bText.localeCompare(aText);
  });
  return cloned;
}

function updateSummary(rows) {
  const sourceRows = rows;

  setText("rowsLoaded", allRows.length);

  if (!sourceRows.length) {
    setText("bestRoundTripPct", "-");
    setText("bestRoundTripQty", "No matching rows");
    setText("bestBuyingPct", "-");
    setText("bestBuyingQty", "No matching rows");
    setText("bestSellingPct", "-");
    setText("bestSellingQty", "No matching rows");
    setText("avgRoundTripPct", "-");
    setText("avgBuyingPct", "-");
    setText("avgSellingPct", "-");
    setText("bestQuantityValue", "-");
    return;
  }

  const bestRoundTrip = [...sourceRows].sort(
    (a, b) => a["Round Trip Fee (%)"] - b["Round Trip Fee (%)"]
  )[0];
  const bestBuying = [...sourceRows].sort(
    (a, b) => a["Buying Fee (%)"] - b["Buying Fee (%)"]
  )[0];
  const bestSelling = [...sourceRows].sort(
    (a, b) => a["Selling Fee (%)"] - b["Selling Fee (%)"]
  )[0];

  setText(
    "bestRoundTripPct",
    `${formatNumber(bestRoundTrip["Round Trip Fee (%)"])}%`
  );
  setText("bestRoundTripQty", `Quantity: ${bestRoundTrip["Quantity"]}`);

  setText("bestBuyingPct", `${formatNumber(bestBuying["Buying Fee (%)"])}%`);
  setText("bestBuyingQty", `Quantity: ${bestBuying["Quantity"]}`);

  setText("bestSellingPct", `${formatNumber(bestSelling["Selling Fee (%)"])}%`);
  setText("bestSellingQty", `Quantity: ${bestSelling["Quantity"]}`);

  setText(
    "avgRoundTripPct",
    `${formatNumber(averageOf(sourceRows, "Round Trip Fee (%)"))}%`
  );
  setText(
    "avgBuyingPct",
    `${formatNumber(averageOf(sourceRows, "Buying Fee (%)"))}%`
  );
  setText(
    "avgSellingPct",
    `${formatNumber(averageOf(sourceRows, "Selling Fee (%)"))}%`
  );
  setText("bestQuantityValue", `${bestRoundTrip["Quantity"]}`);
}

function renderTopTable(rows) {
  const tbody = document.querySelector("#topTable tbody");
  tbody.innerHTML = "";

  const topRows = [...rows]
    .sort((a, b) => a["Round Trip Fee (%)"] - b["Round Trip Fee (%)"])
    .slice(0, 20);

  for (const row of topRows) {
    tbody.appendChild(buildTableRow(row));
  }
}

function renderFullTable(sortedRows) {
  const tbody = document.getElementById("fullTableBody");
  const emptyState = document.getElementById("emptyState");
  tbody.innerHTML = "";

  if (!sortedRows.length) {
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / rowsPerPage));
  if (currentPage > totalPages) currentPage = totalPages;

  const start = (currentPage - 1) * rowsPerPage;
  const end = start + rowsPerPage;
  const pageRows = sortedRows.slice(start, end);

  for (const row of pageRows) {
    tbody.appendChild(buildTableRow(row));
  }
}

function buildTableRow(row) {
  const tr = document.createElement("tr");

  tr.innerHTML = `
    <td>${escapeHtml(String(row["Quantity"]))}</td>
    <td>${formatNumber(row["Transaction Amount (USD)"])}</td>
    <td>${formatNumber(row["Buying Fee (USD)"])}</td>
    <td>${formatNumber(row["Selling Fee (USD)"])}</td>
    <td>${formatNumber(row["Round Trip Fee (USD)"])}</td>
    <td>${formatNumber(row["Buying Fee (%)"])}%</td>
    <td>${formatNumber(row["Selling Fee (%)"])}%</td>
    <td>${formatNumber(row["Round Trip Fee (%)"])}%</td>
  `;

  return tr;
}

function updateResultCount(rows) {
  const count = rows.length;
  document.getElementById("resultCount").textContent = `${count} result${count === 1 ? "" : "s"}`;
}

function updatePaginationInfo(rows) {
  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / rowsPerPage));
  document.getElementById("paginationInfo").textContent = `Page ${totalRows ? currentPage : 0} of ${totalPages}`;
}

function getTotalPages(rows) {
  return Math.max(1, Math.ceil(rows.length / rowsPerPage));
}

function getNumericInputValue(id) {
  const raw = document.getElementById(id).value.trim();
  if (!raw) return NaN;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function averageOf(rows, key) {
  if (!rows.length) return NaN;
  const total = rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);
  return total / rows.length;
}

function formatNumber(value, decimals = 2) {
  if (!Number.isFinite(Number(value))) return "-";
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function setText(id, value) {
  document.getElementById(id).textContent = value;
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");

  if (toastTimer) clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2200);
}

function downloadFilteredCSV() {
  const rows = sortRows(filteredRows);
  if (!rows.length) {
    showToast("No rows to download.");
    return;
  }

  const csv = [
    COLUMN_ORDER.join(","),
    ...rows.map((row) =>
      COLUMN_ORDER.map((key) => csvCell(row[key])).join(",")
    )
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "filtered_etf_fees.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(url);
  showToast("Filtered CSV downloaded.");
}

function csvCell(value) {
  const stringValue = String(value ?? "");
  if (
    stringValue.includes(",") ||
    stringValue.includes('"') ||
    stringValue.includes("\n")
  ) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}