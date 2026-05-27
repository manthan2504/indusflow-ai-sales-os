function decodeHtml(value) {
  return String(value ?? "")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, " ");
}

function normalizeText(value) {
  return decodeHtml(String(value ?? "").replace(/\r/g, ""))
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function cleanContent(rawContent, fallbackText = "") {
  const html = String(rawContent ?? "");
  const withStructure = html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<meta[^>]*>/gi, " ")
    .replace(/<(td|th)[^>]*>/gi, "\t")
    .replace(/<\/(td|th)>/gi, "")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<tr[^>]*>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ");
  const candidate = normalizeText(withStructure);
  if (candidate) return candidate;
  return normalizeText(fallbackText);
}

function normalizeHeader(value) {
  return normalizeText(value).toLowerCase().replace(/[^a-z0-9%/ ]+/g, " ");
}

function normalizeCell(value) {
  return normalizeText(value).replace(/\s+/g, " ").trim();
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
  return primary.split(/\s+/).filter(Boolean).slice(0, 6).join(" ");
}

function scoreHeaderRow(row) {
  let score = 0;
  row.forEach((cell) => {
    const value = normalizeHeader(cell);
    if (!value) return;
    if (/(scope|description|item|material|services|brief)/.test(value)) score += 3;
    if (/(qty|quantity)/.test(value)) score += 3;
    if (/(unit|uom)/.test(value)) score += 2;
    if (/(rate|price)/.test(value)) score += 2;
    if (/(hsn|sac)/.test(value)) score += 1;
    if (/gst/.test(value)) score += 1;
  });
  return score;
}

function detectColumns(headerRow) {
  const columns = {};
  headerRow.forEach((cell, index) => {
    const value = normalizeHeader(cell);
    if (!value) return;
    if (columns.serial === undefined && /(sr|serial|no)/.test(value)) columns.serial = index;
    else if (columns.description === undefined && /(scope|description|item|material|services|brief)/.test(value)) columns.description = index;
    else if (columns.unit === undefined && /(unit|uom)/.test(value)) columns.unit = index;
    else if (columns.quantity === undefined && /(qty|quantity)/.test(value)) columns.quantity = index;
    else if (columns.rate === undefined && /(rate|price)/.test(value)) columns.rate = index;
    else if (columns.hsn === undefined && /(hsn|sac)/.test(value)) columns.hsn = index;
    else if (columns.gst === undefined && /gst/.test(value)) columns.gst = index;
  });
  return columns;
}

function isLikelyUnit(value) {
  const unit = normalizeHeader(value);
  return new Set(["no", "nos", "pcs", "pc", "kg", "g", "ltr", "ltrs", "liter", "litre", "ml", "set", "sets", "pair", "box", "bag", "roll", "lot", "job", "meter", "meters", "mtr", "mtrs", "unit", "each"]).has(unit);
}

function isTerminalLabel(value) {
  return /^(total|grand total|subtotal|gst|tax amount|amount)$/i.test(normalizeHeader(value));
}

function looksLikeRate(value) {
  return /(inr|rs\.?|\u20b9|\d)/i.test(String(value ?? "")) && parseNumber(value) != null;
}

function buildStructuredRows(text) {
  const rows = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  for (const line of lines) {
    const cells = line.includes("\t")
      ? line.split("\t").map((cell) => normalizeCell(cell)).filter(Boolean)
      : line.split(/\s{2,}/).map((cell) => normalizeCell(cell)).filter(Boolean);
    if (cells.length >= 3) {
      rows.push(cells);
    }
  }
  return rows;
}

function extractFromStructuredRows(rows) {
  if (!rows.length) return [];
  const headerIndex = rows.reduce((bestIndex, row, index, list) => (
    scoreHeaderRow(row) > scoreHeaderRow(list[bestIndex] ?? []) ? index : bestIndex
  ), 0);
  if (scoreHeaderRow(rows[headerIndex] ?? []) < 5) return [];
  const columns = detectColumns(rows[headerIndex]);
  if (columns.description === undefined || columns.quantity === undefined || columns.unit === undefined) {
    return [];
  }
  const items = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const description = normalizeCell(row[columns.description]);
    if (!description || isTerminalLabel(description) || /^(note|notes|remark|remarks)\b/i.test(description)) continue;
    const quantity = parseNumber(row[columns.quantity]) ?? 1;
    const unit = normalizeCell(row[columns.unit]) || "-";
    const rate = columns.rate === undefined ? null : parseNumber(row[columns.rate]);
    const hsn = columns.hsn === undefined ? "" : normalizeCell(row[columns.hsn]);
    items.push({
      item_name: deriveItemName(description),
      description,
      quantity,
      unit,
      rate,
      hsn_code: hsn
    });
  }
  return items;
}

function findHeaderStart(tokens) {
  for (let index = 0; index < tokens.length; index += 1) {
    const window = tokens.slice(index, index + 12).map(normalizeHeader);
    const hasDescription = window.some((value) => /(scope|description|item|material|services|brief)/.test(value));
    const hasUnit = window.some((value) => /(unit|uom)/.test(value));
    const hasQty = window.some((value) => /(qty|quantity)/.test(value));
    const hasRate = window.some((value) => /(rate|price)/.test(value));
    if (hasDescription && hasUnit && hasQty && hasRate) {
      return index + window.findLastIndex((value) => /(gst|hsn|sac|rate|price|quantity|qty|unit|uom)/.test(value)) + 1;
    }
  }
  return -1;
}

function extractFromSequentialTokens(text) {
  const tokens = text
    .split("\n")
    .map((line) => normalizeCell(line))
    .filter(Boolean)
    .filter((line) => !/^(from|sent|cc|subject)\s*:/i.test(line))
    .filter((line) => !/^(internal|external)$/i.test(line));
  const start = findHeaderStart(tokens);
  if (start < 0) return [];

  const items = [];
  let index = start;
  while (index < tokens.length) {
    let serial = tokens[index];
    if (isTerminalLabel(serial)) break;
    if (/^\d+$/.test(serial)) {
      index += 1;
    } else {
      serial = "";
    }
    if (index >= tokens.length) break;

    const descriptionParts = [];
    while (index < tokens.length && !isLikelyUnit(tokens[index])) {
      if (isTerminalLabel(tokens[index])) break;
      const value = tokens[index];
      if (/^\d+$/.test(value) && descriptionParts.length === 0 && looksLikeRate(tokens[index + 2])) break;
      descriptionParts.push(value);
      index += 1;
      if (descriptionParts.length > 8 && looksLikeRate(tokens[index + 1]) && isLikelyUnit(tokens[index])) break;
    }
    const description = normalizeCell(descriptionParts.join(" "));
    if (!description || isTerminalLabel(description) || /^(note|notes|remark|remarks)\b/i.test(description)) {
      while (index < tokens.length && !/^\d+$/.test(tokens[index]) && !isTerminalLabel(tokens[index])) {
        index += 1;
      }
      continue;
    }

    const unit = index < tokens.length && isLikelyUnit(tokens[index]) ? normalizeCell(tokens[index]) : "-";
    if (index < tokens.length && isLikelyUnit(tokens[index])) index += 1;

    const quantity = index < tokens.length ? parseNumber(tokens[index]) : null;
    if (quantity != null) index += 1;

    const rate = index < tokens.length && looksLikeRate(tokens[index]) ? parseNumber(tokens[index]) : null;
    if (rate != null) index += 1;

    const hsn = index < tokens.length && /^\d{4,}$/.test(tokens[index]) ? normalizeCell(tokens[index]) : "";
    if (hsn) index += 1;

    if (description && quantity != null) {
      items.push({
        item_name: deriveItemName(description),
        description,
        quantity,
        unit,
        rate,
        hsn_code: hsn
      });
    } else {
      break;
    }

    while (index < tokens.length && /^(inr|rs\.?|\u20b9)?\s*$/i.test(tokens[index])) {
      index += 1;
    }
  }
  return items;
}

export function parseBodyTableItems(rawContent, fallbackText = "") {
  const text = cleanContent(rawContent, fallbackText);
  if (!text) return [];
  const structuredItems = extractFromStructuredRows(buildStructuredRows(text));
  if (structuredItems.length) return structuredItems.slice(0, 50);
  const sequentialItems = extractFromSequentialTokens(text);
  return sequentialItems.slice(0, 50);
}
