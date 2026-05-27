import XLSX from "xlsx";

function normalizeCell(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function normalizeHeader(value) {
  return normalizeCell(value).toLowerCase().replace(/[^a-z0-9%/ ]+/g, " ");
}

function parseNumber(value) {
  const matches = String(value ?? "").replace(/,/g, "").match(/-?\d+(\.\d+)?/g);
  if (!matches?.length) return null;
  const last = Number(matches[matches.length - 1]);
  return Number.isFinite(last) ? last : null;
}

function deriveItemName(description) {
  const clean = normalizeCell(description);
  if (!clean) return "";
  const primary = clean
    .split(/[;|]/)
    .map((part) => normalizeCell(part))
    .find(Boolean) || clean;
  if (primary.length <= 80) return primary;
  const words = primary.split(/\s+/).filter(Boolean);
  return words.slice(0, 6).join(" ");
}

function scoreHeaderRow(row) {
  let score = 0;
  row.forEach((cell) => {
    const value = normalizeHeader(cell);
    if (!value) return;
    if (/(scope|description|item|services|brief)/.test(value)) score += 3;
    if (/(material code|item code|code)/.test(value)) score += 1;
    if (/(qty|quantity)/.test(value)) score += 3;
    if (/(unit|uom)/.test(value)) score += 2;
    if (/(rate|price)/.test(value)) score += 2;
    if (/(hsn|sac)/.test(value)) score += 1;
    if (/gst/.test(value)) score += 1;
  });
  return score;
}

function detectColumns(headerRow) {
  const columns = { descriptionParts: [] };
  headerRow.forEach((cell, index) => {
    const value = normalizeHeader(cell);
    if (!value) return;
    if (/(material code|item code|code)/.test(value)) {
      if (columns.code === undefined) columns.code = index;
      return;
    }
    if (/(description|scope|item|services|brief)/.test(value)) {
      columns.descriptionParts.push(index);
      if (columns.description === undefined) columns.description = index;
      return;
    }
    if (columns.quantity === undefined && /(qty|quantity)/.test(value)) columns.quantity = index;
    else if (columns.unit === undefined && /(unit|uom)/.test(value)) columns.unit = index;
    else if (columns.hsn === undefined && /(hsn|sac)/.test(value)) columns.hsn = index;
  });
  if (columns.description === undefined && columns.code !== undefined) {
    columns.description = columns.code;
  }
  return columns;
}

function findBestRateColumn(headerRow, dataRows) {
  const candidates = [];
  headerRow.forEach((cell, index) => {
    const value = normalizeHeader(cell);
    if (/(rate|price)/.test(value)) {
      candidates.push(index);
    }
  });
  if (!candidates.length) return undefined;
  if (candidates.length === 1) return candidates[0];

  let bestIndex = candidates[0];
  let bestScore = -1;
  for (const index of candidates) {
    let score = 0;
    for (const row of dataRows.slice(0, 20)) {
      const value = parseNumber(row[index]);
      if (value != null && value > 0) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  }
  return bestIndex;
}

function isTerminalRow(description) {
  const value = normalizeHeader(description);
  return /^(total|grand total|subtotal|gst|tax|tax amount|amount|remarks?)$/.test(value);
}

function isNoteRow(description) {
  const value = normalizeHeader(description);
  return /^(note|notes|remark|remarks)\b/.test(value);
}

function extractItems(rows) {
  if (!rows.length) return [];
  const headerIndex = rows.reduce((bestIndex, row, index, list) => (
    scoreHeaderRow(row) > scoreHeaderRow(list[bestIndex] ?? []) ? index : bestIndex
  ), 0);
  if (scoreHeaderRow(rows[headerIndex] ?? []) < 5) return [];
  const columns = detectColumns(rows[headerIndex]);
  columns.rate = findBestRateColumn(rows[headerIndex], rows.slice(headerIndex + 1));
  if (columns.description === undefined) return [];

  const items = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const descriptionParts = (columns.descriptionParts ?? [])
      .map((colIndex) => normalizeCell(row[colIndex]))
      .filter(Boolean);
    const materialCode = columns.code === undefined ? "" : normalizeCell(row[columns.code]);
    const description = descriptionParts.join(" | ") || normalizeCell(row[columns.description]);
    const primaryDescription = descriptionParts[0] || description;
    const fullDescription = descriptionParts.length > 1
      ? `${descriptionParts[0]} - ${descriptionParts.slice(1).join(" | ")}`
      : description;
    const quantityValue = columns.quantity === undefined ? null : parseNumber(row[columns.quantity]);
    const unit = columns.unit === undefined ? "" : normalizeCell(row[columns.unit]);
    const rateValue = columns.rate === undefined ? null : parseNumber(row[columns.rate]);
    const hsn = columns.hsn === undefined ? "" : normalizeCell(row[columns.hsn]);
    if (!description) continue;
    if (isTerminalRow(primaryDescription)) break;
    if (isNoteRow(primaryDescription)) continue;
    if (/^(sr\.?\s*no|no\.?)$/i.test(primaryDescription)) continue;
    items.push({
      item_name: deriveItemName(primaryDescription || materialCode),
      description: fullDescription,
      material_code: materialCode || null,
      quantity: quantityValue ?? 1,
      unit,
      rate: rateValue,
      hsn_code: hsn
    });
  }
  return items;
}

function rowsFromWorksheet(sheet) {
  return XLSX.utils
    .sheet_to_json(sheet, { header: 1, raw: false, blankrows: false, defval: "" })
    .map((row) => Array.isArray(row) ? row.map((cell) => normalizeCell(cell)) : [])
    .filter((row) => row.some((cell) => cell));
}

export async function parseSpreadsheetBuffer(buffer, fileName = "") {
  const typeHint = String(fileName || "").toLowerCase().endsWith(".csv") ? "string" : "buffer";
  const workbook = XLSX.read(buffer, { type: typeHint, dense: true });
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const items = extractItems(rowsFromWorksheet(sheet));
    if (items.length) return items;
  }
  return [];
}

export async function parseXlsxBuffer(buffer, fileName = "") {
  return parseSpreadsheetBuffer(buffer, fileName);
}
