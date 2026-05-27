import { Router } from "express";
import { sendError, sendSuccess } from "../utils/api-response.js";
import { composeMessageFromGoal, computeHealthScore, generateFollowupMessage, generateLeadSummary, generateVendorInsights, parseRFQScope, summariseNote } from "../services/ai.service.js";
import { pool } from "../config/database.js";

const aiRouter = Router();
const windowMs = Number(process.env.AI_RATE_LIMIT_WINDOW_MS ?? 60_000);
const maxRequests = Number(process.env.AI_RATE_LIMIT_MAX ?? 10);
const buckets = new Map();
const AI_VENDOR_SUMMARY_START = "[AI Vendor Summary]";
const AI_VENDOR_SUMMARY_END = "[/AI Vendor Summary]";
const ZOHO_IMPORT_START = "[Zoho Sheet Sync]";
const ZOHO_IMPORT_END = "[/Zoho Sheet Sync]";

function escapeRegex(value) {
  return String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripAiVendorSummaryBlock(notes) {
  const start = escapeRegex(AI_VENDOR_SUMMARY_START);
  const end = escapeRegex(AI_VENDOR_SUMMARY_END);
  const zohoStart = escapeRegex(ZOHO_IMPORT_START);
  const zohoEnd = escapeRegex(ZOHO_IMPORT_END);
  return String(notes ?? "")
    .replace(new RegExp(`${start}[\\s\\S]*?${end}`, "gi"), "")
    .replace(new RegExp(`${zohoStart}[\\s\\S]*?${zohoEnd}`, "gi"), "")
    .replace(/^\[Zhtc\]\s*$/gim, "")
    .replace(/^pt:kPctZhtc\]\s*$/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim() || null;
}

async function saveVendorAiFields(vendorId, output, options = {}) {
  const preserveExistingOnFallback = options.preserveExistingOnFallback === true;
  const insights = String(output?.result?.insights ?? "").trim() || null;
  const aiProductTypes = Array.isArray(output?.result?.ai_product_types) ? output.result.ai_product_types.join("\n") : null;
  const aiBrands = Array.isArray(output?.result?.ai_brands) ? output.result.ai_brands.join("\n") : null;
  const aiServices = Array.isArray(output?.result?.ai_services) ? output.result.ai_services.join("\n") : null;
  const vendorRes = await pool.query(
    "SELECT notes, ai_summary, ai_product_types, ai_brands, ai_services FROM vendors WHERE id = $1",
    [vendorId]
  );
  const existing = vendorRes.rows[0] ?? {};
  const cleanedNotes = stripAiVendorSummaryBlock(existing.notes ?? null);
  const isFallbackOnly = output?.error?.code === "AI_UNAVAILABLE";
  const preserveSummary = preserveExistingOnFallback && isFallbackOnly && String(existing.ai_summary ?? "").trim();
  const preserveProductTypes = preserveExistingOnFallback && isFallbackOnly && String(existing.ai_product_types ?? "").trim();
  const preserveBrands = preserveExistingOnFallback && isFallbackOnly && String(existing.ai_brands ?? "").trim();
  const preserveServices = preserveExistingOnFallback && isFallbackOnly && String(existing.ai_services ?? "").trim();

  await pool.query(
    `UPDATE vendors
     SET notes = $2,
         ai_summary = $3,
         ai_product_types = $4,
         ai_brands = $5,
         ai_services = $6,
         ai_last_analyzed_at = NOW(),
         updated_at = NOW()
     WHERE id = $1`,
    [
      vendorId,
      cleanedNotes,
      preserveSummary ? existing.ai_summary ?? null : insights,
      preserveProductTypes ? existing.ai_product_types ?? null : aiProductTypes,
      preserveBrands ? existing.ai_brands ?? null : aiBrands,
      preserveServices ? existing.ai_services ?? null : aiServices
    ]
  );
}

function rateLimit(req, res, next) {
  const key = `${req.auth?.userId ?? "anon"}:${req.path}`;
  const now = Date.now();
  const bucket = buckets.get(key) ?? [];
  const fresh = bucket.filter((ts) => now - ts < windowMs);
  if (fresh.length >= maxRequests) {
    sendError(res, 429, "RATE_LIMITED", "Too many AI requests. Please retry in a minute.");
    return;
  }
  fresh.push(now);
  buckets.set(key, fresh);
  next();
}

aiRouter.use(rateLimit);

aiRouter.post("/leads/:id/summary", async (req, res) => {
  const forceRefresh = req.body?.force_refresh === true;
  const output = await generateLeadSummary(req.params.id, { forceRefresh });
  if (output.error?.code === "LEAD_NOT_FOUND") return sendError(res, 404, "LEAD_NOT_FOUND", "Lead not found");
  if (output.error?.code === "INSUFFICIENT_CONTEXT") return sendError(res, 400, "INSUFFICIENT_CONTEXT", "Add notes or follow-ups first.");
  if (output.error) return sendError(res, 503, "AI_UNAVAILABLE", output.error.message || "AI service unavailable");
  sendSuccess(res, output.result);
});

aiRouter.post("/leads/:id/followup", async (req, res) => {
  const channel = String(req.body?.channel ?? "").toLowerCase();
  const tone = String(req.body?.tone ?? "").toLowerCase();
  if (!["whatsapp", "email"].includes(channel) || !["professional", "friendly"].includes(tone)) {
    return sendError(res, 400, "VALIDATION_ERROR", "channel must be whatsapp or email and tone must be professional or friendly");
  }

  const output = await generateFollowupMessage(req.params.id, channel, tone);
  if (output.error?.code === "LEAD_NOT_FOUND") return sendError(res, 404, "LEAD_NOT_FOUND", "Lead not found");
  if (output.error?.code === "INSUFFICIENT_CONTEXT") return sendError(res, 400, "INSUFFICIENT_CONTEXT", "Add a note or completed follow-up first.");
  if (output.error) return sendError(res, 503, "AI_UNAVAILABLE", output.error.message || "AI service unavailable");

  sendSuccess(res, output.result);
});

aiRouter.post("/leads/:id/compose-message", async (req, res) => {
  const channel = String(req.body?.channel ?? "").toLowerCase();
  const tone = String(req.body?.tone ?? "").toLowerCase();
  const language = String(req.body?.language ?? "").toLowerCase();
  const goal = String(req.body?.goal ?? "").trim();
  const extraInstruction = String(req.body?.extraInstruction ?? "").trim();

  if (!goal) return sendError(res, 400, "VALIDATION_ERROR", "goal is required");
  if (!["whatsapp", "email"].includes(channel)) return sendError(res, 400, "VALIDATION_ERROR", "channel must be whatsapp or email");
  if (!["professional", "polite", "firm", "friendly"].includes(tone)) return sendError(res, 400, "VALIDATION_ERROR", "invalid tone");
  if (!["english", "hinglish"].includes(language)) return sendError(res, 400, "VALIDATION_ERROR", "language must be english or hinglish");

  const output = await composeMessageFromGoal(req.params.id, { goal, channel, tone, language, extraInstruction });
  if (output.error?.code === "LEAD_NOT_FOUND") return sendError(res, 404, "LEAD_NOT_FOUND", "Lead not found");
  if (output.error?.code === "AI_UNAVAILABLE") return sendError(res, 503, "AI_UNAVAILABLE", output.error.message || "AI service unavailable");
  sendSuccess(res, output.result);
});

aiRouter.post("/leads/:id/health-score", async (req, res) => {
  const output = await computeHealthScore(req.params.id);
  if (output.error?.code === "LEAD_NOT_FOUND") return sendError(res, 404, "LEAD_NOT_FOUND", "Lead not found");
  if (output.error?.code === "SCORE_FAILED") return sendError(res, 500, "SCORE_FAILED", "Failed to compute score");
  if (output.error) return sendError(res, 503, "AI_UNAVAILABLE", output.error.message || "AI service unavailable");
  sendSuccess(res, { score: Number(output.result.score), reasoning: output.result.reasoning });
});

aiRouter.post("/rfqs/:id/parse-scope", async (req, res) => {
  const output = await parseRFQScope(req.params.id, req.auth?.userId ?? null);
  if (output.error?.code === "RFQ_NOT_FOUND") return sendError(res, 404, "RFQ_NOT_FOUND", "RFQ not found");
  if (output.error?.code === "INSUFFICIENT_SCOPE") return sendError(res, 400, "INSUFFICIENT_SCOPE", output.error.message);
  if (output.error?.code === "PARSE_FAILED") return sendError(res, 500, "PARSE_FAILED", "Unable to parse scope right now");
  if (output.error) return sendError(res, 503, "AI_UNAVAILABLE", output.error.message || "AI service unavailable");
  sendSuccess(res, output.result);
});

aiRouter.post("/notes/:id/summarise", async (req, res) => {
  const output = await summariseNote(req.params.id, req.auth?.userId ?? null);
  if (output.error?.code === "NOTE_NOT_FOUND") return sendError(res, 404, "NOTE_NOT_FOUND", "Note not found");
  if (output.error?.code === "NOTE_TOO_SHORT") return sendError(res, 400, "NOTE_TOO_SHORT", "Note is too short to summarise");
  if (output.error) return sendError(res, 503, "AI_UNAVAILABLE", output.error.message || "AI service unavailable");
  sendSuccess(res, output.result);
});

aiRouter.post("/vendors/:id/insights", async (req, res) => {
  const vendorRes = await pool.query(
    `SELECT id, vendor_name, display_name, website, notes, manual_product_types, manual_brands, manual_services
     FROM vendors
     WHERE id = $1 AND is_archived = FALSE`,
    [req.params.id]
  );
  const vendor = vendorRes.rows[0];
  if (!vendor) return sendError(res, 404, "VENDOR_NOT_FOUND", "Vendor not found");

  const output = await generateVendorInsights({ vendor });
  if (!output.result?.insights && output.error?.code === "AI_UNAVAILABLE") {
    return sendError(res, 503, "AI_UNAVAILABLE", output.error.message || "AI service unavailable");
  }
  await saveVendorAiFields(vendor.id, output, { preserveExistingOnFallback: true });
  output.result.saved_to_vendor_intelligence = true;
  if (output.error?.code === "AI_UNAVAILABLE") {
    output.result.warning = output.error.message || "AI service unavailable";
    output.result.used_fallback = true;
  }
  sendSuccess(res, output.result);
});

aiRouter.post("/vendors/analyze-all", async (req, res) => {
  const vendorRes = await pool.query(
    `SELECT id, vendor_name, display_name, website, notes, manual_product_types, manual_brands, manual_services
     FROM vendors
     WHERE is_archived = FALSE
     ORDER BY created_at DESC`
  );
  const rows = vendorRes.rows;
  const summary = {
    total: rows.length,
    analyzed: 0,
    skipped: 0,
    errors: [],
    warnings: []
  };

  for (const vendor of rows) {
    const hasUsefulInput = Boolean(
      String(vendor.website ?? "").trim() ||
      String(vendor.notes ?? "").trim() ||
      String(vendor.manual_product_types ?? "").trim() ||
      String(vendor.manual_brands ?? "").trim() ||
      String(vendor.manual_services ?? "").trim()
    );
    if (!hasUsefulInput) {
      summary.skipped += 1;
      continue;
    }
    try {
      const output = await generateVendorInsights({ vendor });
      if (!output.result?.insights && output.error?.code === "AI_UNAVAILABLE") {
        summary.errors.push({ vendor_id: vendor.id, vendor_name: vendor.vendor_name, message: output.error.message || "AI unavailable" });
        continue;
      }
      await saveVendorAiFields(vendor.id, output, { preserveExistingOnFallback: true });
      summary.analyzed += 1;
      if (output.error?.code === "AI_UNAVAILABLE") {
        summary.warnings.push({
          vendor_id: vendor.id,
          vendor_name: vendor.vendor_name,
          message: output.error.message || "AI unavailable",
          used_fallback: true
        });
      }
    } catch (error) {
      summary.errors.push({
        vendor_id: vendor.id,
        vendor_name: vendor.vendor_name,
        message: error instanceof Error ? error.message : "Failed to analyze vendor"
      });
    }
  }

  sendSuccess(res, summary);
});

export default aiRouter;
