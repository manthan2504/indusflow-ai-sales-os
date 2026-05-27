import { pool } from "../config/database.js";
import { env } from "../config/env.js";
import { getZohoAccessToken, getZohoStatus } from "../rfq-inbox/zoho-mail.service.js";
import { HttpError } from "../utils/http-error.js";

const IMPORT_SECTION_START = "[Zoho Sheet Sync]";
const IMPORT_SECTION_END = "[/Zoho Sheet Sync]";

function normalizeText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function normalizeMultiline(value) {
  return String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

function normalizeWebsite(value) {
  const text = normalizeText(value);
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return text;
  return `https://${text}`;
}

function splitDelimited(value) {
  return String(value ?? "")
    .split(/[,\n;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function uniqueList(values) {
  const seen = new Set();
  const next = [];
  for (const raw of values ?? []) {
    const value = normalizeText(raw);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(value);
  }
  return next;
}

function mergeStructuredText(existing, imported) {
  const merged = uniqueList([
    ...splitDelimited(existing),
    ...splitDelimited(imported)
  ]);
  return merged.length ? merged.join("\n") : null;
}

function parseImportedProducts(products) {
  const text = normalizeMultiline(products);
  if (!text) {
    return {
      manual_product_types: null,
      manual_brands: null
    };
  }

  const productTypes = [];
  const brands = [];
  const lines = text
    .split(/\r?\n+/)
    .map((line) => normalizeText(line))
    .filter(Boolean);

  for (const line of lines) {
    const brandMatch = line.match(/\bbrand\s*[:\-]\s*(.+)$/i);
    if (brandMatch?.[1]) {
      brands.push(...splitDelimited(brandMatch[1]));
      const beforeBrand = normalizeText(line.slice(0, brandMatch.index ?? 0));
      if (beforeBrand) productTypes.push(beforeBrand.replace(/\bbrand\s*[:\-]?$/i, "").trim());
      continue;
    }

    const looksLikeBrandList = splitDelimited(line).every((item) => /^[A-Z][A-Za-z0-9&.+ -]{1,40}$/.test(normalizeText(item)));
    if (looksLikeBrandList && splitDelimited(line).length > 1) {
      brands.push(...splitDelimited(line));
      continue;
    }

    const parenMatch = line.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      const main = normalizeText(parenMatch[1]);
      const inside = normalizeText(parenMatch[2]);
      const mainLooksLikeBrand = /^[A-Z][A-Za-z0-9&.+ -]{1,40}$/.test(main) && splitDelimited(main).length <= 2;
      const insideLooksLikeProducts = /(compressor|pump|motor|valve|sensor|transmitter|rectifier|cooling|fan|battery|equip|chiller|cooler|jack|hydraulic|grease|oil|automation|panel|plc|drive|testing)/i.test(inside);
      if (mainLooksLikeBrand && insideLooksLikeProducts) {
        brands.push(main);
        productTypes.push(...splitDelimited(inside));
      } else {
        if (main) productTypes.push(main);
        if (inside && splitDelimited(inside).length <= 6) {
          brands.push(...splitDelimited(inside));
        }
      }
      continue;
    }

    productTypes.push(line);
  }

  return {
    manual_product_types: uniqueList(productTypes).join("\n") || null,
    manual_brands: uniqueList(brands).join("\n") || null
  };
}

function parseEmails(value) {
  return uniqueList(splitDelimited(value).filter((item) => /@/.test(item)).map((item) => item.toLowerCase()));
}

function splitName(displayName) {
  const text = normalizeText(displayName);
  if (!text) return { first_name: null, last_name: null };
  const parts = text.split(/\s+/);
  if (parts.length === 1) return { first_name: parts[0], last_name: null };
  return {
    first_name: parts.slice(0, -1).join(" "),
    last_name: parts.slice(-1).join(" ")
  };
}

function parseContactPhones(value) {
  const tokens = splitDelimited(String(value ?? "").replace(/\)\s*,/g, ")\n"));
  const contacts = [];
  for (const token of tokens) {
    const match = token.match(/([\d+\-\s]{7,})(?:\(([^)]+)\))?/);
    if (!match) continue;
    const phone = String(match[1] ?? "").replace(/[^\d+]/g, "");
    const displayName = normalizeText(match[2] ?? "");
    if (!phone) continue;
    const nameParts = splitName(displayName);
    contacts.push({
      display_name: displayName || null,
      first_name: nameParts.first_name,
      last_name: nameParts.last_name,
      mobile: phone,
      work_phone: null
    });
  }
  return uniqueContacts(contacts);
}

function uniqueContacts(contacts) {
  const seen = new Set();
  const next = [];
  for (const contact of contacts ?? []) {
    const key = `${String(contact.email ?? "").toLowerCase()}|${String(contact.mobile ?? "").toLowerCase()}|${String(contact.work_phone ?? "").toLowerCase()}|${String(contact.display_name ?? "").toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(contact);
  }
  return next;
}

function normalizePhone(value) {
  return String(value ?? "").replace(/[^\d+]/g, "").trim();
}

function buildImportedNotes(products, details) {
  const lines = [IMPORT_SECTION_START];
  if (normalizeText(products)) lines.push(`Imported Products: ${normalizeText(products)}`);
  if (normalizeMultiline(details)) lines.push(`Imported Details: ${normalizeMultiline(details)}`);
  lines.push(IMPORT_SECTION_END);
  return lines.join("\n");
}

function mergeNotes(existing, products, details) {
  const current = String(existing ?? "");
  const stripped = current
    .replace(new RegExp(`${IMPORT_SECTION_START}[\\s\\S]*?${IMPORT_SECTION_END}`, "g"), "")
    .trim();
  const imported = buildImportedNotes(products, details);
  return [stripped, imported].filter(Boolean).join("\n\n").trim() || null;
}

function valueByHeader(row, headers) {
  const entries = Object.entries(row ?? {});
  for (const header of headers) {
    const found = entries.find(([key]) => normalizeText(key).toLowerCase() === header.toLowerCase());
    if (found) return found[1];
  }
  return "";
}

function mapRowToVendor(row) {
  const vendorName = normalizeText(valueByHeader(row, ["Vendor Name", "Company Name", "Vendor"]));
  const products = normalizeMultiline(valueByHeader(row, ["Products", "Product", "Products/Services"]));
  const emailText = valueByHeader(row, ["Mail", "Email", "Emails"]);
  const details = normalizeMultiline(valueByHeader(row, ["Details", "Other Details", "Notes"]));
  const contactText = valueByHeader(row, ["Contact Details", "Contact", "Phone", "Mobile"]);
  const website = normalizeWebsite(valueByHeader(row, ["Info (Website)", "Website", "Info Website"]));

  if (!vendorName) return null;

  const importedStructured = parseImportedProducts(products);

  const emails = parseEmails(emailText);
  const phoneContacts = parseContactPhones(contactText);
  const contacts = uniqueContacts([
    ...phoneContacts,
    ...emails.map((email, index) => {
      const base = phoneContacts[index] ?? {};
      return {
        display_name: base.display_name ?? null,
        first_name: base.first_name ?? null,
        last_name: base.last_name ?? null,
        mobile: base.mobile ?? null,
        work_phone: base.work_phone ?? null,
        email
      };
    })
  ]).map((contact, index) => ({
    salutation: null,
    ...contact,
    is_primary: index === 0
  }));

  return {
    vendor_name: vendorName,
    display_name: null,
    email: emails[0] ?? null,
    phone: phoneContacts[0]?.mobile ?? null,
    work_phone: null,
    mobile: phoneContacts[0]?.mobile ?? null,
    website,
    billing_address: null,
    shipping_address: null,
    products,
    details,
    manual_product_types: importedStructured.manual_product_types,
    manual_brands: importedStructured.manual_brands,
    notes: mergeNotes("", products, details),
    contacts
  };
}

function buildWorkbookList(rows) {
  if (Array.isArray(rows?.workbook_names)) return rows.workbook_names;
  if (Array.isArray(rows?.workbooks)) return rows.workbooks;
  if (Array.isArray(rows?.data)) return rows.data;
  return [];
}

function buildWorksheetList(rows) {
  if (Array.isArray(rows?.worksheet_names)) return rows.worksheet_names;
  if (Array.isArray(rows?.worksheets)) return rows.worksheets;
  if (Array.isArray(rows?.data)) return rows.data;
  return [];
}

async function zohoSheetPost(userId, resourceId, params = {}) {
  const token = await getZohoAccessToken(userId);
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value) !== "") query.set(key, String(value));
  });
  const base = env.zohoSheetApiBaseUrl.replace(/\/$/, "");
  const url = resourceId ? `${base}/${encodeURIComponent(resourceId)}?${query.toString()}` : `${base}?${query.toString()}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Zoho-oauthtoken ${token}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: ""
  });
  const text = await response.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = {};
  }
  if (!response.ok || body?.status === "failure" || body?.error_code) {
    const message = body?.error_message || body?.message || text || "Zoho Sheet request failed";
    throw new HttpError(502, message);
  }
  return body;
}

async function resolveWorkbookByName(userId, workbookName) {
  if (env.zohoVendorWorkbookId) {
    return { resource_id: env.zohoVendorWorkbookId, workbook_name: workbookName };
  }
  let response;
  try {
    response = await zohoSheetPost(userId, "", { method: "workbook.list" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/specified method is not supported/i.test(message)) {
      throw new HttpError(
        502,
        'Zoho Sheet workbook discovery is not supported by the current API method. Please configure ZOHO_VENDOR_WORKBOOK_ID for workbook "VendorList2" and retry.'
      );
    }
    throw error;
  }
  const rows = buildWorkbookList(response);
  const match = rows.find((item) => normalizeText(item.workbook_name ?? item.name ?? item.displayName).toLowerCase() === workbookName.toLowerCase());
  if (!match) throw new HttpError(404, `Zoho Sheet workbook "${workbookName}" not found`);
  return {
    resource_id: String(match.resource_id ?? match.resourceId ?? match.id ?? ""),
    workbook_name: normalizeText(match.workbook_name ?? match.name ?? match.displayName ?? workbookName)
  };
}

async function resolveWorksheet(userId, resourceId, requestedWorksheetName) {
  const response = await zohoSheetPost(userId, resourceId, { method: "worksheet.list" });
  const rows = buildWorksheetList(response);
  if (!rows.length) throw new HttpError(404, "No worksheets found in Zoho workbook");
  const desired = normalizeText(requestedWorksheetName);
  const match = desired
    ? rows.find((item) => normalizeText(item.worksheet_name ?? item.name).toLowerCase() === desired.toLowerCase())
    : rows[0];
  if (!match) throw new HttpError(404, `Worksheet "${requestedWorksheetName}" not found`);
  return {
    worksheet_name: String(match.worksheet_name ?? match.name ?? ""),
    worksheet_id: String(match.worksheet_id ?? match.id ?? "")
  };
}

async function fetchWorksheetRecords(userId, resourceId, worksheet) {
  const records = [];
  let startIndex = 1;
  const count = 1000;
  while (true) {
    const response = await zohoSheetPost(userId, resourceId, {
      method: "worksheet.records.fetch",
      worksheet_name: worksheet.worksheet_name,
      worksheet_id: worksheet.worksheet_id,
      records_start_index: startIndex,
      count
    });
    const rows = Array.isArray(response?.records) ? response.records : [];
    records.push(...rows);
    if (rows.length < count) break;
    startIndex += count;
  }
  return records;
}

async function findExistingVendor(client, vendor) {
  if (vendor.website) {
    const result = await client.query("SELECT * FROM vendors WHERE LOWER(website) = LOWER($1) LIMIT 1", [vendor.website]);
    if (result.rows[0]) return result.rows[0];
  }
  if (vendor.email) {
    const result = await client.query("SELECT * FROM vendors WHERE LOWER(email) = LOWER($1) LIMIT 1", [vendor.email]);
    if (result.rows[0]) return result.rows[0];
  }
  const result = await client.query("SELECT * FROM vendors WHERE LOWER(vendor_name) = LOWER($1) LIMIT 1", [vendor.vendor_name]);
  return result.rows[0] ?? null;
}

async function upsertVendorContacts(client, vendorId, contacts) {
  const existingRows = (await client.query("SELECT * FROM vendor_contacts WHERE vendor_id = $1", [vendorId])).rows;
  const usedExistingIds = new Set();
  let primaryId = null;

  for (let index = 0; index < contacts.length; index += 1) {
    const contact = contacts[index];
    const normalizedEmail = String(contact.email ?? "").trim().toLowerCase();
    const normalizedMobile = normalizePhone(contact.mobile);
    const normalizedWorkPhone = normalizePhone(contact.work_phone);
    const normalizedDisplayName = normalizeText(contact.display_name).toLowerCase();
    const existing = existingRows.find((row) => {
      if (usedExistingIds.has(row.id)) return false;
      const rowEmail = String(row.email ?? "").trim().toLowerCase();
      const rowMobile = normalizePhone(row.mobile);
      const rowWorkPhone = normalizePhone(row.work_phone);
      const rowDisplayName = normalizeText(row.display_name).toLowerCase();
      if (normalizedEmail && rowEmail && normalizedEmail === rowEmail) return true;
      if (normalizedMobile && rowMobile && normalizedMobile === rowMobile) return true;
      if (normalizedWorkPhone && rowWorkPhone && normalizedWorkPhone === rowWorkPhone) return true;
      if (normalizedDisplayName && rowDisplayName && normalizedDisplayName === rowDisplayName && !normalizedEmail && !normalizedMobile && !normalizedWorkPhone) return true;
      return false;
    }) ?? null;

    if (existing) {
      await client.query(
        `UPDATE vendor_contacts
         SET display_name = COALESCE($3, display_name),
             first_name = COALESCE($4, first_name),
             last_name = COALESCE($5, last_name),
             mobile = COALESCE($6, mobile),
             work_phone = COALESCE($7, work_phone),
             is_primary = FALSE,
             is_active = TRUE,
             updated_at = NOW()
         WHERE id = $1 AND vendor_id = $2`,
        [existing.id, vendorId, contact.display_name, contact.first_name, contact.last_name, contact.mobile, contact.work_phone]
      );
      usedExistingIds.add(existing.id);
      if (index === 0) primaryId = existing.id;
    } else {
      const insert = await client.query(
        `INSERT INTO vendor_contacts (
          vendor_id, salutation, first_name, last_name, display_name, email, work_phone, mobile, is_primary
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING id`,
        [vendorId, contact.salutation, contact.first_name, contact.last_name, contact.display_name, contact.email ?? null, contact.work_phone, contact.mobile, false]
      );
      if (index === 0) primaryId = insert.rows[0]?.id ?? null;
    }
  }

  if (primaryId) {
    await client.query("UPDATE vendor_contacts SET is_primary = FALSE WHERE vendor_id = $1", [vendorId]);
    await client.query("UPDATE vendor_contacts SET is_primary = TRUE WHERE vendor_id = $1 AND id = $2", [vendorId, primaryId]);
  }
}

async function upsertVendor(client, userId, mapped) {
  const existing = await findExistingVendor(client, mapped);
  if (!existing) {
    const insert = await client.query(
      `INSERT INTO vendors (
        created_by, vendor_name, display_name, email, phone, work_phone, mobile, website, billing_address, shipping_address, notes, manual_product_types, manual_brands
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      RETURNING *`,
      [
        userId,
        mapped.vendor_name,
        mapped.display_name,
        mapped.email,
        mapped.phone,
        mapped.work_phone,
        mapped.mobile,
        mapped.website,
        mapped.billing_address,
        mapped.shipping_address,
        mapped.notes,
        mapped.manual_product_types,
        mapped.manual_brands
      ]
    );
    await upsertVendorContacts(client, insert.rows[0].id, mapped.contacts);
    return { action: "created", vendor: insert.rows[0] };
  }

  const mergedNotes = mergeNotes(existing.notes, mapped.products, mapped.details);
  const mergedManualProductTypes = mergeStructuredText(existing.manual_product_types, mapped.manual_product_types);
  const mergedManualBrands = mergeStructuredText(existing.manual_brands, mapped.manual_brands);
  const update = await client.query(
    `UPDATE vendors
     SET email = CASE
           WHEN NULLIF(BTRIM(COALESCE(email, '')), '') IS NULL THEN $2
           ELSE email
         END,
         phone = CASE
           WHEN NULLIF(BTRIM(COALESCE(phone, '')), '') IS NULL THEN $3
           ELSE phone
         END,
         mobile = CASE
           WHEN NULLIF(BTRIM(COALESCE(mobile, '')), '') IS NULL THEN $4
           ELSE mobile
         END,
         website = CASE
           WHEN NULLIF(BTRIM(COALESCE(website, '')), '') IS NULL THEN $5
           ELSE website
         END,
         notes = $6,
         manual_product_types = $7,
         manual_brands = $8,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [existing.id, mapped.email, mapped.phone, mapped.mobile, mapped.website, mergedNotes, mergedManualProductTypes, mergedManualBrands]
  );
  await upsertVendorContacts(client, existing.id, mapped.contacts);
  return { action: "updated", vendor: update.rows[0] };
}

export async function getZohoVendorSheetStatus(userId) {
  const status = await getZohoStatus(userId);
  return {
    ...status,
    workbook_name: env.zohoVendorWorkbookName,
    workbook_id: env.zohoVendorWorkbookId || null,
    worksheet_name: env.zohoVendorWorksheetName || null
  };
}

export async function syncVendorsFromZohoSheet({ userId, workbookName = env.zohoVendorWorkbookName, worksheetName = env.zohoVendorWorksheetName || "" }) {
  const status = await getZohoStatus(userId);
  if (!status.connected) throw new HttpError(400, "Zoho is not connected");
  if (!status.has_sheet_scope) throw new HttpError(400, "Zoho is connected without Sheet scope. Reconnect Zoho to enable workspace sheet sync.");

  const workbook = await resolveWorkbookByName(userId, workbookName);
  if (!workbook.resource_id) throw new HttpError(404, `Zoho Sheet workbook "${workbookName}" was found without a valid resource id`);
  const worksheet = await resolveWorksheet(userId, workbook.resource_id, worksheetName);
  const records = await fetchWorksheetRecords(userId, workbook.resource_id, worksheet);

  const client = await pool.connect();
  const summary = {
    workbook_name: workbook.workbook_name,
    worksheet_name: worksheet.worksheet_name,
    total_rows: records.length,
    created: 0,
    updated: 0,
    skipped: 0,
    vendors: [],
    errors: []
  };
  try {
    await client.query("BEGIN");
    for (let index = 0; index < records.length; index += 1) {
      const row = records[index];
      const mapped = mapRowToVendor(row);
      if (!mapped) {
        summary.skipped += 1;
        continue;
      }
      await client.query("SAVEPOINT zoho_vendor_row");
      try {
        const result = await upsertVendor(client, userId, mapped);
        summary[result.action] += 1;
        summary.vendors.push({
          id: result.vendor.id,
          vendor_name: result.vendor.vendor_name,
          action: result.action
        });
        await client.query("RELEASE SAVEPOINT zoho_vendor_row");
      } catch (error) {
        await client.query("ROLLBACK TO SAVEPOINT zoho_vendor_row");
        summary.skipped += 1;
        summary.errors.push({
          row_number: index + 2,
          vendor_name: mapped.vendor_name,
          message: error instanceof Error ? error.message : "Unknown row sync error"
        });
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return summary;
}
