import { pool } from "../config/database.js";
import { generateRfqCompanyAnalysis, generateThreadReplyDraft, summariseEmailThread } from "../services/ai.service.js";
import { HttpError } from "../utils/http-error.js";
import { sendSuccess } from "../utils/api-response.js";
import { parseBodyTableItems } from "./body-table-parser.js";
import { parsePdfBuffer } from "./pdf-parser.js";
import { aiReplyDraftSchema, convertSchema, ignoreSchema, linkLeadSchema, scanQuerySchema, sendReplySchema } from "./rfq-inbox.validation.js";
import { parseSpreadsheetBuffer } from "./xlsx-parser.js";
import { exchangeCode, fetchAttachmentBuffer, fetchAttachmentContent, fetchMessageContent, getZohoConnectUrl, getZohoStatus, listMessageAttachments, listRecentMessages, listThreadMessages, sendReplyMessage } from "./zoho-mail.service.js";

const STRONG_RFQ_PHRASES = ["request for quotation", "request for quote", "please quote", "kindly quote", "quotation required", "quote required", "submit your offer", "send your offer", "commercial offer", "technical offer", "best price", "price offer", "rate required", "rfq"];
const REQUIREMENT_PHRASES = ["requirement", "enquiry", "inquiry", "boq", "bom", "specification", "technical specification", "drawing attached", "as per drawing", "material requirement", "item requirement", "part requirement", "vendor quotation", "supply requirement", "procurement", "tender", "bid", "offer submission"];
const ATTACHMENT_TERMS = ["rfq", "boq", "drawing", "spec", "specification", "requirement", "tender", "quotation", "enquiry", "inquiry", "bom"];
const SENDER_ROLE_TERMS = ["purchase", "procurement", "sourcing", "buyer", "vendor", "supplychain", "materials", "stores", "commercial"];
const NEGATIVE_TERMS = ["invoice", "payment reminder", "newsletter", "promotion", "webinar", "marketing", "job", "resume", "otp", "bank", "statement", "offer letter", "subscription", "sale", "discount", "event", "special offer", "discount offer"];
const DEADLINE_PATTERNS = ["submit by", "quote by", "before", "deadline", "last date", "due date", "before eod", "today", "tomorrow"];
const GENERIC_DOMAINS = new Set(["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "rediffmail.com", "proton.me"]);
const SPREADSHEET_EXTENSIONS = [".xlsx", ".xlsm", ".csv", ".xls"];
const PDF_EXTENSIONS = [".pdf"];

function parseDomain(email) {
  const parts = String(email || "").toLowerCase().split("@");
  return parts[1] || "";
}

function normalizeDomain(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) return "";
  const noProtocol = raw.replace(/^https?:\/\//, "");
  const noWww = noProtocol.replace(/^www\./, "");
  return noWww.split("/")[0].split(":")[0];
}

function matches(text, keyword) {
  return String(text || "").toLowerCase().includes(keyword);
}

function getConfidenceLabel(score) {
  if (score >= 70) return "high";
  if (score >= 45) return "medium";
  return "low";
}

function hasAnyPhrase(text, phrases) {
  const hay = String(text || "").toLowerCase();
  return phrases.some((p) => hay.includes(p));
}

function getMatchedPhrases(text, phrases) {
  const hay = String(text || "").toLowerCase();
  return phrases.filter((p) => hay.includes(p));
}

function parseSenderPrefix(email) {
  const value = String(email || "").toLowerCase().trim();
  if (!value.includes("@")) return "";
  return value.split("@")[0];
}

function extractSuggestedDeadline(text, receivedAt) {
  const hay = String(text || "").toLowerCase();
  if (!DEADLINE_PATTERNS.some((p) => hay.includes(p))) return null;
  const received = receivedAt ? new Date(receivedAt) : new Date();
  if (hay.includes("tomorrow")) {
    const d = new Date(received);
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  }
  if (hay.includes("today") || hay.includes("before eod")) {
    return received.toISOString().slice(0, 10);
  }
  const dateMatch = hay.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/);
  if (dateMatch) {
    const day = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const yearRaw = Number(dateMatch[3]);
    const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function isSpreadsheetAttachment(name) {
  const value = String(name ?? "").toLowerCase().trim();
  return SPREADSHEET_EXTENSIONS.some((ext) => value.endsWith(ext));
}

function isPdfAttachment(name) {
  const value = String(name ?? "").toLowerCase().trim();
  return PDF_EXTENSIONS.some((ext) => value.endsWith(ext));
}

function normalizeThreadSubject(subject) {
  return String(subject ?? "")
    .trim()
    .replace(/^(re|fw|fwd)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function buildScopeDescriptionFromItems(items, attachmentName) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const lines = [];
  if (attachmentName) {
    lines.push(`Imported from attachment: ${attachmentName}`);
    lines.push("");
  }
  lines.push("RFQ Items:");
  items.forEach((row, index) => {
    const parts = [
      row.item_name || row.description || `Item ${index + 1}`,
      `Qty: ${row.quantity ?? 1}`,
      `Unit: ${row.unit || "-"}`,
      row.rate != null ? `Rate: ${row.rate}` : null,
      row.hsn_code ? `HSN: ${row.hsn_code}` : null,
      `Description: ${row.description || row.item_name || "-"}`
    ].filter(Boolean);
    lines.push(`${index + 1}. ${parts.join(" | ")}`);
  });
  return lines.join("\n");
}

function buildScopeDescriptionFromExtractedItems(items, sourceLabel) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const lines = [];
  if (sourceLabel) {
    lines.push(`Imported from ${sourceLabel}`);
    lines.push("");
  }
  lines.push("RFQ Items:");
  items.forEach((row, index) => {
    const parts = [
      row.item_name || row.description || `Item ${index + 1}`,
      `Qty: ${row.quantity ?? 1}`,
      `Unit: ${row.unit || "-"}`,
      row.rate != null ? `Rate: ${row.rate}` : null,
      row.hsn_code ? `HSN: ${row.hsn_code}` : null,
      `Description: ${row.description || row.item_name || "-"}`
    ].filter(Boolean);
    lines.push(`${index + 1}. ${parts.join(" | ")}`);
  });
  return lines.join("\n");
}

function hasTabularSignals(text) {
  const hay = String(text || "").toLowerCase();
  return /(qty|quantity).*(unit|uom)|\bunit\b.*\bqty\b|\brate\b|\bhsn\b|\bgst\b|\btotal\b|\binr\b/.test(hay);
}

async function extractRfqScopeFromSpreadsheet(userId, detection) {
  const attachments = await listMessageAttachments(userId, detection.folder_id, detection.provider_message_id);
  for (const attachment of attachments) {
    if (!isSpreadsheetAttachment(attachment.name)) continue;
    try {
      const { buffer } = await fetchAttachmentBuffer(userId, detection.folder_id, detection.provider_message_id, attachment.id);
      const items = await parseSpreadsheetBuffer(buffer, attachment.name);
      if (items.length) {
        return buildScopeDescriptionFromItems(items, attachment.name);
      }
    } catch {
      // Ignore parse failures and continue conversion without spreadsheet-derived items.
    }
  }
  return null;
}

async function extractLineItemsFromAttachments(userId, detection) {
  const attachments = await listMessageAttachments(userId, detection.folder_id, detection.provider_message_id);
  for (const attachment of attachments) {
    try {
      if (isSpreadsheetAttachment(attachment.name)) {
        const { buffer } = await fetchAttachmentBuffer(userId, detection.folder_id, detection.provider_message_id, attachment.id);
        const items = await parseSpreadsheetBuffer(buffer, attachment.name);
        if (items.length) {
          return {
            items,
            source: "spreadsheet_attachment",
            label: attachment.name
          };
        }
      }
      if (isPdfAttachment(attachment.name)) {
        const { buffer } = await fetchAttachmentBuffer(userId, detection.folder_id, detection.provider_message_id, attachment.id);
        const items = await parsePdfBuffer(buffer);
        if (items.length) {
          return {
            items,
            source: "pdf_attachment",
            label: attachment.name
          };
        }
      }
    } catch {
      // Continue to the next attachment if one parser fails.
    }
  }
  return null;
}

async function reviveProcessedDetectionIfStale(client, detection) {
  if (!["converted", "linked"].includes(detection.status)) return detection;

  const leadId = detection.created_lead_id ?? null;
  const rfqId = detection.created_rfq_id ?? null;

  const leadExists = leadId
    ? Boolean((await client.query("SELECT id FROM leads WHERE id = $1", [leadId])).rows[0])
    : false;
  const rfqExists = rfqId
    ? Boolean((await client.query("SELECT id FROM rfqs WHERE id = $1", [rfqId])).rows[0])
    : false;

  if (leadExists || rfqExists) {
    return detection;
  }

  const revived = await client.query(
    `UPDATE rfq_email_detections
     SET status = 'detected',
         created_lead_id = NULL,
         created_rfq_id = NULL,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [detection.id]
  );
  return revived.rows[0] ?? detection;
}

async function reviveManyProcessedDetectionsIfStale(client, detections) {
  const next = [];
  for (const detection of detections) {
    next.push(await reviveProcessedDetectionIfStale(client, detection));
  }
  return next;
}

function filterThreadMessagesBySubject(messages, threadSubject) {
  const base = normalizeThreadSubject(threadSubject);
  return (messages || []).filter((message) => {
    const current = normalizeThreadSubject(message.subject);
    return !base || !current || current === base;
  });
}

async function loadThreadMessagesForDetection(userId, detection) {
  if (!detection.thread_id) {
    return [
      {
        id: detection.id,
        provider_message_id: detection.provider_message_id,
        sender_name: detection.sender_name,
        sender_email: detection.sender_email,
        subject: detection.subject,
        received_at: detection.received_at,
        snippet: detection.snippet,
        content: detection.snippet,
        attachment_filenames: detection.attachment_filenames || []
      }
    ];
  }

  const remote = await listThreadMessages(userId, detection.folder_id, detection.thread_id);
  const fallback = {
    id: detection.id,
    provider_message_id: detection.provider_message_id,
    sender_name: detection.sender_name,
    sender_email: detection.sender_email,
    subject: detection.subject,
    received_at: detection.received_at,
    snippet: detection.snippet,
    content: detection.snippet,
    attachment_filenames: detection.attachment_filenames || []
  };
  const merged = new Map();
  [...remote, fallback].forEach((message) => {
    const key = message.provider_message_id || message.id;
    if (!key) return;
    const existing = merged.get(key) || {};
    merged.set(key, {
      ...existing,
      ...message,
      attachment_filenames: Array.from(new Set([...(existing.attachment_filenames || []), ...(message.attachment_filenames || [])]))
    });
  });
  return filterThreadMessagesBySubject(
    Array.from(merged.values()).sort((a, b) => new Date(a.received_at || 0).getTime() - new Date(b.received_at || 0).getTime()),
    detection.subject
  );
}

async function findCompanyMatch(senderEmail, senderDomain) {
  if (!senderDomain || GENERIC_DOMAINS.has(senderDomain)) return { companyId: null, contactId: null, isKnownContact: false, isDomainMatch: false };
  const normalizedDomain = normalizeDomain(senderDomain);
  const companyByDomain = await pool.query(
    `SELECT id
     FROM companies
     WHERE LOWER(company_domain) = $1
     LIMIT 1`,
    [normalizedDomain]
  );
  if (companyByDomain.rows[0]) {
    return { companyId: companyByDomain.rows[0].id, contactId: null, isKnownContact: false, isDomainMatch: true };
  }
  const contact = await pool.query(
    `SELECT cc.id AS contact_id, cc.company_id, cc.email
     FROM company_contacts cc
     WHERE LOWER(split_part(cc.email, '@', 2)) = $1 AND cc.is_active = TRUE
     LIMIT 1`,
    [senderDomain]
  );
  if (contact.rows[0]) return { companyId: contact.rows[0].company_id, contactId: contact.rows[0].contact_id, isKnownContact: String(senderEmail).toLowerCase() === String(contact.rows[0].email || "").toLowerCase(), isDomainMatch: true };
  const company = await pool.query(
    `SELECT c.id
     FROM companies c
     WHERE LOWER(split_part(COALESCE(c.email, ''), '@', 2)) = $1
       OR LOWER(split_part(regexp_replace(COALESCE(c.website, ''), '^https?://(www\\.)?', ''), '/', 1)) = $1
     LIMIT 1`,
    [normalizedDomain]
  );
  return { companyId: company.rows[0]?.id ?? null, contactId: null, isKnownContact: false, isDomainMatch: Boolean(company.rows[0]) };
}

async function upsertDetection(userId, item) {
  const senderDomain = parseDomain(item.sender_email);
  const found = await findCompanyMatch(item.sender_email, senderDomain);
  const subject = String(item.subject ?? "");
  const snippet = String(item.snippet ?? "");
  let content = "";
  const shouldInspectBody =
    item.has_attachments ||
    hasAnyPhrase(`${subject} ${snippet}`, STRONG_RFQ_PHRASES) ||
    hasAnyPhrase(`${subject} ${snippet}`, REQUIREMENT_PHRASES) ||
    hasTabularSignals(`${subject}\n${snippet}`);
  if (shouldInspectBody) {
    try {
      content = await fetchMessageContent(userId, item.folder_id, item.provider_message_id);
    } catch {
      content = "";
    }
  }
  const parsedBodyItems = parseBodyTableItems(content, snippet);
  const attachmentExtraction = item.has_attachments ? await extractLineItemsFromAttachments(userId, item).catch(() => null) : null;
  const composite = `${subject} ${snippet} ${content}`;
  const detectedKeywords = [
    ...new Set([
      ...getMatchedPhrases(subject, STRONG_RFQ_PHRASES),
      ...getMatchedPhrases(snippet, STRONG_RFQ_PHRASES),
      ...getMatchedPhrases(content, STRONG_RFQ_PHRASES),
      ...getMatchedPhrases(composite, REQUIREMENT_PHRASES)
    ])
  ];
  const attachmentFilenames = Array.isArray(item.attachment_filenames) ? item.attachment_filenames : [];
  const attachmentHit = attachmentFilenames.some((name) => hasAnyPhrase(name, ATTACHMENT_TERMS));
  const senderPrefix = parseSenderPrefix(item.sender_email);
  const senderRoleHit = hasAnyPhrase(senderPrefix, SENDER_ROLE_TERMS);
  const subjectStrongHit = hasAnyPhrase(subject, STRONG_RFQ_PHRASES);
  const bodyStrongHit = hasAnyPhrase(`${snippet} ${content}`, STRONG_RFQ_PHRASES);
  const bodyRequirementHit = hasAnyPhrase(`${snippet} ${content}`, REQUIREMENT_PHRASES);
  const extractedItems = attachmentExtraction?.items?.length ? attachmentExtraction.items : parsedBodyItems;
  const bodyTableHit = parsedBodyItems.length > 0;
  const attachmentTableHit = Boolean(attachmentExtraction?.items?.length);
  const negativeHit = hasAnyPhrase(composite, NEGATIVE_TERMS)
    && !hasAnyPhrase(composite, ["commercial offer", "technical offer", "submit your offer", "send your offer"]);
  const suggestedDeadline = extractSuggestedDeadline(composite, item.received_at);
  const positiveSignal = subjectStrongHit || bodyStrongHit || bodyRequirementHit || bodyTableHit || attachmentTableHit || attachmentHit || (senderRoleHit && (subjectStrongHit || bodyStrongHit || bodyTableHit || attachmentTableHit));
  if (!positiveSignal) return null;

  const reasons = [];
  let score = 0;
  if (found.isDomainMatch) {
    score += 35;
    reasons.push("Domain matched company");
  }
  if (subjectStrongHit) {
    score += 25;
    reasons.push("Subject contains RFQ phrase");
  }
  if (found.contactId) {
    score += 20;
    reasons.push("Sender is existing company contact");
  }
  if (item.has_attachments) {
    score += 15;
    reasons.push("Email has attachments");
  }
  if (attachmentHit) {
    score += 15;
    reasons.push("RFQ-related attachment found");
  }
  if (bodyStrongHit || bodyRequirementHit) {
    score += 15;
    reasons.push("Body contains requirement phrase");
  }
  if (bodyTableHit) {
    score += 15;
    reasons.push("Pasted item table extracted");
  }
  if (attachmentTableHit) {
    score += 15;
    reasons.push(attachmentExtraction.source === "pdf_attachment" ? "PDF line items extracted" : "Spreadsheet line items extracted");
  }
  if (senderRoleHit) {
    score += 10;
    reasons.push("Sender looks like purchase/procurement role");
  }
  if (suggestedDeadline) {
    score += 10;
    reasons.push("Deadline phrase detected");
  }
  if (negativeHit) {
    score -= 25;
    reasons.push("Negative keyword reduced confidence");
  }
  if (found.isDomainMatch && (subjectStrongHit || attachmentHit) && !negativeHit) {
    score = Math.max(score, 70);
  }
  if (senderRoleHit && (subjectStrongHit || bodyStrongHit) && !negativeHit) {
    score = Math.max(score, 70);
  }

  score = Math.max(0, Math.min(100, score));
  if (score <= 0 || reasons.length === 0) return null;

  const confidence = getConfidenceLabel(score);
  const result = await pool.query(
    `INSERT INTO rfq_email_detections (
      user_id, provider, provider_message_id, folder_id, sender_name, sender_email, sender_domain,
      thread_id, matched_company_id, matched_contact_id, subject, snippet, received_at, detected_keywords,
      confidence_score, confidence_label, has_attachments, attachment_count, detected_reasons, suggested_deadline, attachment_filenames,
      extracted_line_items, extraction_source, cc_recipients, bcc_recipients
    ) VALUES ($1,'zoho_mail',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
    ON CONFLICT (user_id, provider, provider_message_id)
    DO UPDATE SET sender_name=EXCLUDED.sender_name, sender_email=EXCLUDED.sender_email, sender_domain=EXCLUDED.sender_domain,
                  thread_id=COALESCE(EXCLUDED.thread_id, rfq_email_detections.thread_id),
                  matched_company_id=COALESCE(rfq_email_detections.matched_company_id, EXCLUDED.matched_company_id),
                  matched_contact_id=COALESCE(rfq_email_detections.matched_contact_id, EXCLUDED.matched_contact_id),
                  subject=EXCLUDED.subject, snippet=EXCLUDED.snippet, received_at=EXCLUDED.received_at,
                  detected_keywords=EXCLUDED.detected_keywords, confidence_score=EXCLUDED.confidence_score,
                  confidence_label=EXCLUDED.confidence_label, has_attachments=EXCLUDED.has_attachments,
                  attachment_count=EXCLUDED.attachment_count, detected_reasons=EXCLUDED.detected_reasons,
                  suggested_deadline=COALESCE(EXCLUDED.suggested_deadline, rfq_email_detections.suggested_deadline),
                  attachment_filenames=EXCLUDED.attachment_filenames,
                  extracted_line_items=EXCLUDED.extracted_line_items,
                  extraction_source=EXCLUDED.extraction_source,
                  cc_recipients=COALESCE(NULLIF(EXCLUDED.cc_recipients, ''), rfq_email_detections.cc_recipients),
                  bcc_recipients=COALESCE(NULLIF(EXCLUDED.bcc_recipients, ''), rfq_email_detections.bcc_recipients)
    RETURNING *`,
    [userId, item.provider_message_id, item.folder_id ?? null, item.sender_name ?? null, item.sender_email ?? null, senderDomain || null, item.thread_id || null, found.companyId, found.contactId, item.subject ?? null, item.snippet ?? null, item.received_at ?? null, detectedKeywords, score, confidence, Boolean(item.has_attachments), Number(item.attachment_count ?? 0), reasons, suggestedDeadline, attachmentFilenames, JSON.stringify(extractedItems), attachmentExtraction?.source ?? (parsedBodyItems.length ? "email_body" : null), String(item.cc_recipients ?? ""), String(item.bcc_recipients ?? "")]
  );
  return result.rows[0];
}

export function scanInbox(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const { days } = scanQuerySchema.parse(req.query);
    const messages = await listRecentMessages(req.auth.userId, days);
    const saved = [];
    for (const item of messages) {
      const detection = await upsertDetection(req.auth.userId, item);
      if (detection) saved.push(detection);
    }
    sendSuccess(res, { scanned: messages.length, detected: saved.length });
  })().catch(next);
}

export function getDetected(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const client = await pool.connect();
    try {
      const rows = await client.query(
        `SELECT d.*, c.company_name, cc.name AS contact_name, cc.email AS contact_email
         FROM rfq_email_detections d
         LEFT JOIN companies c ON c.id = d.matched_company_id
         LEFT JOIN company_contacts cc ON cc.id = d.matched_contact_id
         WHERE d.user_id = $1
         ORDER BY d.received_at DESC NULLS LAST, d.created_at DESC`,
        [req.auth.userId]
      );
      const revivedRows = await reviveManyProcessedDetectionsIfStale(client, rows.rows);
      sendSuccess(res, revivedRows);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "42P01") {
        sendSuccess(res, []);
        return;
      }
      throw error;
    } finally {
      client.release();
    }
  })().catch(next);
}

export function convertDetected(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const payload = convertSchema.parse(req.body);
    const client = await pool.connect();
    try {
      const detRes = await client.query("SELECT * FROM rfq_email_detections WHERE id = $1 AND user_id = $2", [req.params.detectedId, req.auth.userId]);
      let detection = detRes.rows[0];
      if (!detection) throw new HttpError(404, "Detected email not found");
      detection = await reviveProcessedDetectionIfStale(client, detection);
      if (["converted", "linked"].includes(detection.status)) throw new HttpError(409, "Detection already processed");
      const parsedScopeDescription =
        await extractRfqScopeFromSpreadsheet(req.auth.userId, detection)
        || buildScopeDescriptionFromExtractedItems(
          Array.isArray(detection.extracted_line_items) ? detection.extracted_line_items : [],
          detection.extraction_source === "email_body"
            ? "email body table"
            : detection.extraction_source === "spreadsheet_attachment"
              ? "spreadsheet attachment"
              : detection.extraction_source === "pdf_attachment"
                ? "PDF attachment"
                : detection.extraction_source
        )
        ;
      await client.query("BEGIN");
      let leadId = payload.leadId ?? null;
      if (payload.mode === "create_lead_and_rfq") {
        const leadTitle = payload.leadTitle || detection.subject || "RFQ Lead";
        const leadInsert = await client.query(
          `INSERT INTO leads (owner_id, created_by, company_id, contact_id, title, contact_name, contact_email, source, status, priority)
           VALUES ($1,$1,$2,$3,$4,$5,$6,'inbound','qualified','medium')
           RETURNING id`,
          [req.auth.userId, payload.companyId ?? detection.matched_company_id ?? null, payload.contactId ?? detection.matched_contact_id ?? null, leadTitle, detection.sender_name ?? null, detection.sender_email ?? null]
        );
        leadId = leadInsert.rows[0].id;
      }
      if (!leadId) throw new HttpError(400, "leadId is required for this mode");
      const rfqTitle = payload.rfqTitle || detection.subject || "RFQ from email";
      const contextNote = `Source email: ${detection.sender_email || "unknown"} | Message ID: ${detection.provider_message_id}`;
      const rfqInsert = await client.query(
        `INSERT INTO rfqs (lead_id, created_by, rfq_number, title, submission_deadline, scope_description, rfq_document_ref)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING id`,
        [leadId, req.auth.userId, payload.rfqReference ?? null, rfqTitle, payload.deadline ?? null, parsedScopeDescription, contextNote]
      );
      const noteBody = String(payload.notes ?? "").trim();
      if (noteBody) {
        await client.query(
          `INSERT INTO notes (lead_id, created_by, note_type, body, contact_id, contact_name, interaction_date)
           VALUES ($1,$2,'rfq',$3,$4,$5,$6)`,
          [
            leadId,
            req.auth.userId,
            noteBody,
            payload.contactId ?? detection.matched_contact_id ?? null,
            detection.sender_name ?? null,
            detection.received_at ? new Date(detection.received_at).toISOString().slice(0, 10) : null
          ]
        );
        await client.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [leadId]);
      }
      await client.query(
        `UPDATE rfq_email_detections
         SET status='converted', created_lead_id=$2, created_rfq_id=$3
         WHERE id=$1`,
        [detection.id, leadId, rfqInsert.rows[0].id]
      );
      await client.query("COMMIT");
      sendSuccess(res, { detectedId: detection.id, leadId, rfqId: rfqInsert.rows[0].id, status: "converted" });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  })().catch(next);
}

export function ignoreDetected(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const payload = ignoreSchema.parse(req.body);
    const result = await pool.query(
      `UPDATE rfq_email_detections
       SET status='ignored', ignored_reason=$3
       WHERE id=$1 AND user_id=$2
       RETURNING id, status`,
      [req.params.detectedId, req.auth.userId, payload.ignored_reason ?? null]
    );
    if (!result.rows[0]) throw new HttpError(404, "Detected email not found");
    sendSuccess(res, result.rows[0]);
  })().catch(next);
}

export function linkExistingLead(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const payload = linkLeadSchema.parse(req.body);
    const lead = await pool.query("SELECT id FROM leads WHERE id = $1 AND is_archived = FALSE", [payload.leadId]);
    if (!lead.rows[0]) throw new HttpError(404, "Lead not found");
    const result = await pool.query(
      `UPDATE rfq_email_detections
       SET status='linked', created_lead_id=$3
       WHERE id=$1 AND user_id=$2
       RETURNING id, status, created_lead_id`,
      [req.params.detectedId, req.auth.userId, payload.leadId]
    );
    if (!result.rows[0]) throw new HttpError(404, "Detected email not found");
    sendSuccess(res, result.rows[0]);
  })().catch(next);
}

export function listAttachments(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const detRes = await pool.query(
      "SELECT id, folder_id, provider_message_id FROM rfq_email_detections WHERE id = $1 AND user_id = $2",
      [req.params.detectedId, req.auth.userId]
    );
    const detection = detRes.rows[0];
    if (!detection) throw new HttpError(404, "Detected email not found");
    const attachments = await listMessageAttachments(req.auth.userId, detection.folder_id, detection.provider_message_id);
    sendSuccess(res, attachments);
  })().catch(next);
}

export function streamAttachment(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const detRes = await pool.query(
      "SELECT id, folder_id, provider_message_id FROM rfq_email_detections WHERE id = $1 AND user_id = $2",
      [req.params.detectedId, req.auth.userId]
    );
    const detection = detRes.rows[0];
    if (!detection) throw new HttpError(404, "Detected email not found");
    const disposition = String(req.query.disposition ?? "attachment").toLowerCase() === "inline" ? "inline" : "attachment";
    const { response, attachment } = await fetchAttachmentContent(
      req.auth.userId,
      detection.folder_id,
      detection.provider_message_id,
      req.params.attachmentId
    );
    const mimeType = response.headers.get("content-type") || "application/octet-stream";
    const fileName = attachment.name || `attachment-${req.params.attachmentId}`;
    const buffer = Buffer.from(await response.arrayBuffer());
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `${disposition}; filename="${fileName.replace(/"/g, "")}"`);
    res.status(200).send(buffer);
  })().catch(next);
}

export function getThread(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const detRes = await pool.query(
      `SELECT d.*, c.company_name
       FROM rfq_email_detections d
       LEFT JOIN companies c ON c.id = d.matched_company_id
       WHERE d.id = $1 AND d.user_id = $2`,
      [req.params.detectedId, req.auth.userId]
    );
    const detection = detRes.rows[0];
    if (!detection) throw new HttpError(404, "Detected email not found");
    const messages = await loadThreadMessagesForDetection(req.auth.userId, detection);
    const sentRes = await pool.query(
      `SELECT id, replied_to_provider_message_id, sent_provider_message_id, recipient_email, subject, body, sent_at
       FROM rfq_email_replies
       WHERE detection_id = $1 AND user_id = $2
       ORDER BY sent_at DESC`,
      [detection.id, req.auth.userId]
    );
    sendSuccess(res, {
      subject: detection.subject,
      company_name: detection.company_name ?? null,
      thread_id: detection.thread_id,
      messages,
      sent_replies: sentRes.rows
    });
  })().catch(next);
}

export function summariseThread(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const detRes = await pool.query(
      `SELECT d.*, c.company_name
       FROM rfq_email_detections d
       LEFT JOIN companies c ON c.id = d.matched_company_id
       WHERE d.id = $1 AND d.user_id = $2`,
      [req.params.detectedId, req.auth.userId]
    );
    const detection = detRes.rows[0];
    if (!detection) throw new HttpError(404, "Detected email not found");
    const messages = await loadThreadMessagesForDetection(req.auth.userId, detection);
    const output = await summariseEmailThread({
      companyName: detection.company_name ?? null,
      subject: detection.subject,
      messages
    });
    if (output.error?.code === "THREAD_NOT_FOUND") throw new HttpError(404, "Thread messages not found");
    if (output.result?.summary) {
      sendSuccess(res, {
        ...output.result,
        fallback_used: Boolean(output.error)
      });
      return;
    }
    if (output.error) throw new HttpError(503, output.error.message || "AI service unavailable");
    throw new HttpError(500, "Unable to generate thread summary");
  })().catch(next);
}

export function generateAiReplyDraft(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const payload = aiReplyDraftSchema.parse(req.body);
    const detRes = await pool.query(
      `SELECT d.*, c.company_name
       FROM rfq_email_detections d
       LEFT JOIN companies c ON c.id = d.matched_company_id
       WHERE d.id = $1 AND d.user_id = $2`,
      [req.params.detectedId, req.auth.userId]
    );
    const detection = detRes.rows[0];
    if (!detection) throw new HttpError(404, "Detected email not found");
    const messages = await loadThreadMessagesForDetection(req.auth.userId, detection);
    const output = await generateThreadReplyDraft({
      companyName: detection.company_name ?? null,
      subject: detection.subject,
      messages,
      userInstruction: payload.instruction
    });
    if (output.error) throw new HttpError(503, output.error.message || "AI service unavailable");
    const latestMessage = messages[messages.length - 1] ?? detection;
    sendSuccess(res, {
      subject: latestMessage.subject || detection.subject || "Re: RFQ",
      to_email: String(latestMessage.sender_email || detection.sender_email || "").trim(),
      body: output.result.body
    });
  })().catch(next);
}

export function sendThreadReply(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const payload = sendReplySchema.parse(req.body);
    const detRes = await pool.query("SELECT * FROM rfq_email_detections WHERE id = $1 AND user_id = $2", [req.params.detectedId, req.auth.userId]);
    const detection = detRes.rows[0];
    if (!detection) throw new HttpError(404, "Detected email not found");
    const sendRes = await sendReplyMessage(req.auth.userId, {
      detection,
      replyToMessageId: payload.provider_message_id,
      toEmail: payload.to_email,
      subject: payload.subject,
      body: payload.body
    });
    const saved = await pool.query(
      `INSERT INTO rfq_email_replies (
        user_id, detection_id, thread_id, replied_to_provider_message_id, sent_provider_message_id, recipient_email, subject, body, ai_prompt, ai_generated_draft, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'sent')
      RETURNING *`,
      [
        req.auth.userId,
        detection.id,
        detection.thread_id ?? null,
        payload.provider_message_id,
        sendRes.sent_provider_message_id,
        payload.to_email,
        payload.subject,
        payload.body,
        payload.ai_prompt ?? null,
        payload.ai_draft ?? null
      ]
    );
    sendSuccess(res, saved.rows[0], 201);
  })().catch(next);
}

export function listSentReplies(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const rows = await pool.query(
      `SELECT r.id,
              r.replied_to_provider_message_id,
              r.sent_provider_message_id,
              r.recipient_email,
              r.subject,
              r.body,
              r.sent_at,
              d.subject AS thread_subject,
              d.sender_email AS original_sender_email,
              d.sender_name AS original_sender_name,
              c.company_name,
              'rfq_thread' AS source_type
       FROM rfq_email_replies r
       JOIN rfq_email_detections d ON d.id = r.detection_id
       LEFT JOIN companies c ON c.id = d.matched_company_id
       WHERE r.user_id = $1
      UNION ALL
      SELECT qes.id,
             NULL::varchar AS replied_to_provider_message_id,
             qes.sent_provider_message_id,
             qes.to_email AS recipient_email,
             qes.subject,
             qes.body,
             qes.sent_at,
             q.quote_number AS thread_subject,
             q.source_sender_email AS original_sender_email,
             NULL::varchar AS original_sender_name,
             q.company_name,
             'quotation_send' AS source_type
      FROM quotation_email_sends qes
      JOIN (
        SELECT q.id, q.quote_number, c.company_name, rd.sender_email AS source_sender_email
        FROM quotations q
        LEFT JOIN rfqs r ON r.id = q.rfq_id
        LEFT JOIN leads l ON l.id = r.lead_id
        LEFT JOIN companies c ON c.id = l.company_id
        LEFT JOIN LATERAL (
          SELECT sender_email
          FROM rfq_email_detections
          WHERE created_rfq_id = r.id
          ORDER BY received_at DESC NULLS LAST, created_at DESC
          LIMIT 1
        ) rd ON TRUE
      ) q ON q.id = qes.quotation_id
      WHERE qes.user_id = $1
      ORDER BY sent_at DESC`,
      [req.auth.userId]
    );
    sendSuccess(res, rows.rows);
  })().catch(next);
}

export function companyAnalysis(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const companyId = String(req.query.company_id ?? "").trim();
    if (!companyId) throw new HttpError(400, "company_id is required");
    const companyRes = await pool.query("SELECT id, company_name FROM companies WHERE id = $1", [companyId]);
    const company = companyRes.rows[0];
    if (!company) throw new HttpError(404, "Company not found");
    const rows = await pool.query(
      `SELECT d.*
       FROM rfq_email_detections d
       WHERE d.user_id = $1
         AND d.matched_company_id = $2
       ORDER BY d.received_at DESC NULLS LAST, d.created_at DESC`,
      [req.auth.userId, companyId]
    );
    const output = await generateRfqCompanyAnalysis({
      companyName: company.company_name,
      rows: rows.rows
    });
    sendSuccess(res, output.result);
  })().catch(next);
}

export function zohoStatus(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    sendSuccess(res, await getZohoStatus(req.auth.userId));
  })().catch(next);
}

export function zohoConnectUrl(req, res, next) {
  void (async () => {
    sendSuccess(res, { url: getZohoConnectUrl() });
  })().catch(next);
}

export function zohoOauthCallback(req, res, next) {
  void (async () => {
    if (!req.auth) throw new HttpError(401, "Unauthorized");
    const code = String(req.body?.code ?? "").trim();
    if (!code) throw new HttpError(400, "Authorization code is required");
    await exchangeCode(req.auth.userId, code);
    sendSuccess(res, { connected: true });
  })().catch(next);
}
