import crypto from "node:crypto";
import puppeteer from "puppeteer";
import { pool } from "../config/database.js";
import { buildLeadContext } from "./ai.context.service.js";

const MODEL = "gemini-2.5-flash";

function hashInput(payload) {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function normalizeAiOutputText(text) {
  return String(text ?? "")
    .replace(/([A-Z]{3,})([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([0-9])([A-Za-z])/g, "$1 $2")
    .replace(/([A-Za-z])([0-9])/g, "$1 $2")
    .replace(/([.,!?])([A-Za-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanEmailThreadText(raw, { truncate = 0 } = {}) {
  let text = String(raw ?? "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<meta[^>]*>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/td>/gi, " ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, "\"")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  text = text
    .replace(/\nRegards,[\s\S]*$/i, "")
    .replace(/\nThanks(?: and Regards)?[\s\S]*$/i, "")
    .replace(/\nBest Regards[\s\S]*$/i, "")
    .replace(/\nKind Regards[\s\S]*$/i, "")
    .replace(/\nSincerely[\s\S]*$/i, "")
    .trim();

  const cutMarkers = [" INTERNAL From:", "\nINTERNAL", "\nFrom:", "\nSent:", "\nCc:", "\nSubject:"];
  for (const marker of cutMarkers) {
    const index = text.indexOf(marker);
    if (index > 0) {
      text = text.slice(0, index).trim();
      break;
    }
  }

  if (truncate && text.length > truncate) {
    return `${text.slice(0, truncate - 3)}...`;
  }
  return text;
}

function withGuardrail(systemPrompt) {
  return `${systemPrompt} Use only the information provided in the structured data below. Do not invent, assume, or extrapolate any customer names, product names, prices, dates, contact details, or deal outcomes not explicitly present in the data.`;
}

function toDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toISOString().slice(0, 10);
}

function numberOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function valueSourceLabel(context) {
  if (context.quotation_summary.latest_sent_quote_value != null) return "confirmed_quotation";
  if (context.meta?.estimated_value_source) return context.meta.estimated_value_source;
  return "estimate";
}

function getTextFromGeminiResponse(response) {
  const parts = response?.candidates?.[0]?.content?.parts ?? [];
  return parts.filter((p) => typeof p?.text === "string").map((p) => p.text).join("\n").trim();
}

function getGeminiApiKey() {
  const key = process.env.GEMINI_API_KEY;
  return key && key.trim() ? key.trim() : null;
}

function stripHtmlForAi(rawHtml) {
  return String(rawHtml ?? "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function isUsefulWebsiteLine(line) {
  const text = String(line ?? "").replace(/\s+/g, " ").trim();
  if (!text) return false;
  if (text.length < 3 || text.length > 160) return false;
  if ((text.match(/\|/g) ?? []).length >= 3) return false;
  if ((text.match(/-->/g) ?? []).length >= 1) return false;
  if (/^(home|about us|about|products?|product category|brands|contact us|service & support|blogs|login|store|careers|skip to header|skip to main content|skip to footer|cart|quick order|upload po|track order|explore categories|feedback|subscribe|order support|help)$/i.test(text)) return false;
  if (/^(en|de|fr|it|ja|zh|es|pt|nl|ko)$/i.test(text)) return false;
  if (/^(country|europe|americas|asia|africa & middle east|headquarters|all other countries|english|german|french|spanish|portuguese|chinese|japanese|korean|vietnamese|dutch|italian|turkish|danish|finnish|romanian|swedish|norwegian bokm[aå]l|polish|czech|austria|belgium|croatia|czechia|denmark|estonia|finland|france|germany|greece|italy|latvia|lithuania|netherlands|norway|romania|serbia|slovenia|spain|switzerland|türkiye|united kingdom|argentina|bolivia|brazil|canada|chile|colombia|mexico|paraguay|peru|united states|uruguay|australia|china|india|indonesia|japan|kazakhstan|malaysia|new zealand|pakistan|singapore|south korea|taiwan|vietnam|bahrain|egypt|iraq|kuwait|nigeria|oman|qatar|saudi arabia|south africa|united arab emirates)$/i.test(text)) return false;
  if (/^(play|pause|previous|next|learn more|show more|view all|online tools|downloads & tools|about us|contact|connect store)$/i.test(text)) return false;
  if (/(copyright|all rights reserved|privacy policy|terms of use)/i.test(text)) return false;
  return true;
}

const VENDOR_PRODUCT_TYPE_PATTERN = /\b(sensor[s]?|transmitter[s]?|fastener[s]?|oscilloscope[s]?|multimeter[s]?|analyzer[s]?|signal generator[s]?|waveform generator[s]?|power suppl(?:y|ies)|dc power|ac power|dc load[s]?|electronic load[s]?|battery tester[s]?|power meter[s]?|source measure unit[s]?|probe[s]?|thermometer[s]?|thermal imager[s]?|insulation tester[s]?|network analyzer[s]?|vector network analyzer[s]?|spectrum analyzer[s]?|data logger[s]?|embedded system[s]?|system-on-module[s]?|single board computer[s]?|serial adapter[s]?|usb hub[s]?|calibration generator[s]?|pulse generator[s]?|current probe[s]?|differential probe[s]?|rf microwave measuring instrument[s]?|optical measuring instrument[s]?|bit error rate tester[s]?|wire[s]? ?& ?cable[s]?|switchgear[s]?|motor[s]?|gearbox(?:es)?|solar inverter[s]?|solar module[s]?|lubricant[s]?|bearing[s]?|servo motor[s]?|automation|drive[s]?|pneumatic[s]?|lighting|wiring accessor(?:y|ies)|electrical component[s]?|instrument[s]?|terminal block[s]?|meter[s]?|v-belt[s]?|panel[s]?|compressor[s]?|pump[s]?|valve[s]?|fitting[s]?|plc(?:s)?|resin|chiller[s]?|cooling solution[s]?|cooling system[s]?|mechanical jack[s]?|hydraulic jack[s]?|hydraulic bottle jack[s]?|screw jack[s]?|lifting jack[s]?|bottle jack[s]?|lifting equipment)\b/i;
const VENDOR_SERVICE_PATTERN = /\b(calibration|repair|service|support|system integration|design|automation|testing|pre-compliance|emi|emc|technical support|training|prototype|integration)\b/i;

function extractBrandProductPairs(lines) {
  const pairs = [];
  for (const raw of lines ?? []) {
    const line = String(raw ?? "").replace(/\s+/g, " ").trim();
    if (!line || !line.includes("|")) continue;
    const [left, ...rest] = line.split("|").map((part) => part.trim()).filter(Boolean);
    if (!left || !rest.length) continue;
    const brand = left.replace(/[^A-Za-z0-9&.+ -]/g, "").trim();
    const product = rest.join(" | ").replace(/[^A-Za-z0-9&.+/(), -]/g, "").trim();
    if (!brand || !product) continue;
    if (brand.length > 40 || product.length > 100) continue;
    pairs.push({ brand, product });
  }
  return pairs;
}

function extractBrandNames(lines) {
  return uniqueNormalizedLines(
    (lines ?? [])
      .flatMap((line) => {
        const text = String(line ?? "").replace(/\s+/g, " ").trim();
        if (!text) return [];
        if (text.includes("|")) {
          return text.split("|").slice(0, 1).map((part) => part.trim());
        }
        if (
          (/^[A-Z0-9&.+-]{2,30}$/.test(text) || /^[A-Z][A-Za-z0-9&.+-]{1,24}$/.test(text)) &&
          !VENDOR_SERVICE_PATTERN.test(text) &&
          !VENDOR_PRODUCT_TYPE_PATTERN.test(text) &&
          !/(our |customer|review|blog|clients|partners|featured|search|category|products|services|header|footer|order|newsletter|location|policy|segment|social responsibility)/i.test(text)
        ) {
          return [text];
        }
        return [];
      }),
    20
  );
}

function extractProductTypeLines(lines) {
  return uniqueNormalizedLines(
    (lines ?? [])
      .filter((line) => VENDOR_PRODUCT_TYPE_PATTERN.test(String(line ?? "")))
      .filter((line) => !/skip to |login|cart|quick order|upload po|track order|enquire now/i.test(String(line ?? ""))),
    30
  );
}

function extractServiceLines(lines) {
  return uniqueNormalizedLines(
    (lines ?? []).filter((line) => VENDOR_SERVICE_PATTERN.test(String(line ?? ""))),
    20
  );
}

function extractWebsiteSignals(rawHtml) {
  const html = String(rawHtml ?? "");
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const metaDescription = (html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const headingMatches = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((m) => stripHtmlForAi(m[1]))
    .filter((line) => isUsefulWebsiteLine(line))
    .slice(0, 60);
  const listMatches = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
    .map((m) => stripHtmlForAi(m[1]))
    .filter((line) => line.length >= 8 && isUsefulWebsiteLine(line))
    .slice(0, 220);
  const paragraphMatches = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripHtmlForAi(m[1]))
    .filter((line) => line.length >= 24 && isUsefulWebsiteLine(line))
    .slice(0, 80);
  return { title, metaDescription, headings: headingMatches, listItems: listMatches, paragraphs: paragraphMatches };
}

function uniqueNormalizedLines(lines, limit = 20) {
  const seen = new Set();
  const result = [];
  for (const raw of lines ?? []) {
    const line = String(raw ?? "").replace(/\s+/g, " ").trim();
    if (!line) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(line);
    if (result.length >= limit) break;
  }
  return result;
}

function limitJoined(items, limit = 6) {
  const rows = uniqueNormalizedLines(items, limit).slice(0, limit);
  return rows.length ? rows.join(", ") : "Not clearly stated.";
}

function isGenericVendorHeading(text) {
  return /(our |customer|review|blog|clients|partners|featured|search|category|products|services|support|contact|about|home|career|careers|revinegem|power electronics|ai & embedded systems|modular & benchtop instruments|probes & accessories|waveform generators|all rigol oscilloscopes)/i.test(String(text ?? ""));
}

function isIndustryOrAudienceLabel(text) {
  return /^(energy|microelectronics|marine|owners|oems|engineers|dealers|other|measurement|pipes|industries|applications|aquaculture|battery production|chemical process|data centers|food and beverage|gas utilities|hydrogen|life sciences|mining|water industry|petrochemicals|bakeries|breweries|dairies|food processing|semiconductor|innovation|sustainability|systems|planning fundamentals|document download center|bim and cad models|design and pre-fabricated solutions|jointing solutions|valve automation solutions|global market leader in piping industry since 1802|what would you like to achieve today|looking for more|shop categories|help|accessories|chemicals)$/i.test(String(text ?? "").trim());
}

function normalizeBrandLabel(value) {
  const text = String(value ?? "")
    .replace(/^[^A-Za-z0-9]*|[^A-Za-z0-9&.+ -]*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  if (/^not clearly stated\.?$/i.test(text)) return "";
  if (/^etc\.?$/i.test(text)) return "";
  if (/^\d+(?:[.,]\d+)?$/.test(text)) return "";
  if (text.length > 32) return "";
  if (VENDOR_PRODUCT_TYPE_PATTERN.test(text)) return "";
  if (VENDOR_SERVICE_PATTERN.test(text)) return "";
  if (isGenericVendorHeading(text)) return "";
  if (isIndustryOrAudienceLabel(text)) return "";
  if (/\b(construction industries?|civil contractors?|retailers?|wholesalers?|channel partners?|dealers?|distributors?|system integrators?)\b/i.test(text)) return "";
  if (/^(founders?|owner|years experience|get in touch|submit enquiry|brands?)$/i.test(text)) return "";
  if (/,?\s*(founder|owner|director|manager|partner)$/i.test(text)) return "";
  if (/^(categories|login \/ register|enter product name or sku|corporate website|find a branch|need help|shop categories|enquire now|business segment|view all|branch location|return & refund policy|shipping policy|terms & conditions|privacy policy|subscribe to newsletter|modern age digitalisation|vashi integrated solutions|or call us on .+|partner with us|in the news|.+calculator|neoflow)$/i.test(text)) return "";
  if (/[a-z]/.test(text) && !/[A-Z]/.test(text) && text.split(/\s+/).length >= 2) return "";
  return text;
}

function normalizeProductLabel(value) {
  const text = String(value ?? "")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  if (/^not clearly stated\.?$/i.test(text)) return "";
  const product = text.includes("|") ? text.split("|").slice(1).join("|").trim() : text;
  const cleaned = product
    .replace(/^[^A-Za-z0-9]*|[^A-Za-z0-9&.+/(), -]*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 90) return "";
  const canonical = cleaned
    .replace(/^solutions?\s+/i, "")
    .replace(/\bsolutions?\b/gi, (match, offset, full) => (full.match(/\bsolutions?\b/gi) ?? []).length > 1 ? " " : match)
    .replace(/\s+/g, " ")
    .trim();
  if (!canonical) return "";
  if (canonical !== cleaned) return normalizeProductLabel(canonical);
  if (/^amp\b/i.test(cleaned)) return "";
  if (isGenericVendorHeading(cleaned)) return "";
  if (isIndustryOrAudienceLabel(cleaned)) return "";
  if (/\s-\s(pune|mumbai|india|maharashtra|delhi|bangalore|bengaluru|chennai|hyderabad)$/i.test(cleaned)) {
    return normalizeProductLabel(cleaned.replace(/\s-\s(pune|mumbai|india|maharashtra|delhi|bangalore|bengaluru|chennai|hyderabad)$/i, "").trim());
  }
  if (/\b(need |requirements?|north america|usa|canada|europe|asia-pacific|global reach|export-ready|compliance|standards|clients|served|worldwide|manufacturing-backed solutions|documentation|credentials|hs codes|commercial invoices|logistics|customs|ce|reach|rohs|fda-compatible)\b/i.test(cleaned)) return "";
  if (/\b(company|solutions|contact|get in touch|about|delivery|quote|inquiry|inquiry to delivery)\b/i.test(cleaned) && !VENDOR_PRODUCT_TYPE_PATTERN.test(cleaned)) return "";
  if (cleaned.split(/\s+/).length > 8 && !VENDOR_PRODUCT_TYPE_PATTERN.test(cleaned)) return "";
  if (/^(.+calculator|sensor\/fitting-finder|valve dimensioning tool|web|full product catalog)$/i.test(cleaned)) return "";
  if (!VENDOR_PRODUCT_TYPE_PATTERN.test(cleaned) && !/\b(pipe(?:s)?|fitting(?:s)?|connector(?:s)?|terminal(?:s)?|battery accessor(?:y|ies)|wire harness|coolant(?:s)?|oil(?:s)?|lubricant(?:s)?|coating(?:s)?|salt(?:s)?|sheet(?:s)?|fluid(?:s)?|block(?:s)?|equipment|gear|tool(?:s)?|chiller(?:s)?|jack(?:s)?|cooling system(?:s)?|cooling solution(?:s)?)\b/i.test(cleaned)) return "";
  return cleaned;
}

function normalizePrimaryVendorBrand(vendor) {
  const raw = String(vendor?.display_name ?? vendor?.vendor_name ?? "").trim();
  if (!raw) return "";
  const cleaned = raw
    .replace(/\b(private limited|pvt\.?\s*ltd\.?|pvt\.?|ltd\.?|limited|inc\.?|llc|corp\.?|corporation|co\.?)\b/gi, "")
    .replace(/\b(piping systems?|technologies|technology|solutions?|systems?|industries|industry|international|india|private)\b/gi, (match, _group, offset, full) => {
      const leading = String(full ?? "").slice(0, Number(offset) || 0).trim();
      return leading.split(/\s+/).length >= 2 ? "" : match;
    })
    .replace(/\s+/g, " ")
    .trim();
  return normalizeBrandLabel(cleaned || raw);
}

function resolveVendorBrands({ vendor, explicitBrands, preferExplicit = false }) {
  const primaryBrand = normalizePrimaryVendorBrand(vendor);
  const filteredExplicit = uniqueNormalizedLines(
    (explicitBrands ?? [])
      .map((item) => normalizeBrandLabel(item))
      .filter(Boolean)
      .filter((item) => item.toLowerCase() !== String(primaryBrand ?? "").toLowerCase()),
    16
  );
  if (preferExplicit && filteredExplicit.length >= 1) return filteredExplicit;
  if (filteredExplicit.length >= 2) return filteredExplicit;
  if (primaryBrand) return uniqueNormalizedLines([primaryBrand, ...filteredExplicit], 16);
  return filteredExplicit;
}

function extractListedValuesFromNarrative(text, regex, normalizer, limit = 20) {
  const source = String(text ?? "");
  const collected = [];
  for (const match of source.matchAll(regex)) {
    const segment = String(match[1] ?? "");
    const items = segment
      .split(/,| and |;/i)
      .map((item) => normalizer(item))
      .filter(Boolean);
    collected.push(...items);
  }
  return uniqueNormalizedLines(collected, limit);
}

function extractBrandsFromPartnerPhrases(text, limit = 20) {
  const source = String(text ?? "");
  const regexes = [
    /authorized channel partner\s*:\s*([^\n.]+)/gi,
    /authorised channel partner\s*:\s*([^\n.]+)/gi,
    /authori[sz]ed dealer of\s*([^\n.]+)/gi,
    /channel partner of\s*([^\n.]+)/gi,
    /dealer of\s*([^\n.]+)/gi
  ];
  const collected = [];
  for (const regex of regexes) {
    for (const match of source.matchAll(regex)) {
      const segment = String(match[1] ?? "")
        .split(/\b(construction industries|civil contractors|retailers|wholesalers|dealers|distributors|system integrators)\b/i)[0]
        .trim();
      const items = segment
        .split(/-|,| and /i)
        .map((item) => normalizeBrandLabel(item))
        .filter(Boolean);
      collected.push(...items);
    }
  }
  return uniqueNormalizedLines(collected, limit);
}

function extractBrandsFromNarrativeExamples(text, limit = 20) {
  const source = String(text ?? "");
  const regexes = [
    /to name a few\s+([^.]+)/gi,
    /such as\s+([^.]+)/gi,
    /including\s+([^.]+)/gi
  ];
  const collected = [];
  for (const regex of regexes) {
    for (const match of source.matchAll(regex)) {
      const segment = String(match[1] ?? "")
        .split(/\b(retailers|consumers|factories|plants|builders|industries)\b/i)[0]
        .trim();
      const items = segment
        .split(/,| and /i)
        .flatMap((item) => {
          const value = String(item ?? "").trim();
          if (!value) return [];
          const outer = normalizeBrandLabel(value.replace(/\(.*?\)/g, "").trim());
          const inner = [...value.matchAll(/\(([^)]+)\)/g)]
            .flatMap((part) => String(part[1] ?? "").split(/\/|,| and /i))
            .map((part) => normalizeBrandLabel(part))
            .filter(Boolean);
          return [outer, ...inner].filter(Boolean);
        });
      collected.push(...items);
    }
  }
  return uniqueNormalizedLines(collected, limit);
}

function extractBrandRunFromText(text, limit = 20) {
  const source = String(text ?? "");
  const match = source.match(/brands\s+(.+?)(?:innovation|industries|applications|what would you like to achieve today|looking for more)/is);
  if (!match?.[1]) return [];
  const segment = match[1];
  const candidates = [
    ...segment.match(/GF\s+[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?/g) ?? [],
    ...segment.match(/\b[A-Z]{2,}(?:\s+[A-Z]{2,})?\b/g) ?? []
  ];
  return uniqueNormalizedLines(candidates.map((item) => normalizeBrandLabel(item)).filter(Boolean), limit);
}

function extractValuesAfterMarker(lines, markerPattern, normalizer, options = {}) {
  const stopPattern = options.stopPattern ?? /^(industries|applications|downloads & tools|about us|innovation|looking for more|global market leader|what would you like to achieve today|owners|oems|engineers|dealers|other)$/i;
  const limit = options.limit ?? 20;
  const collected = [];
  let active = false;
  for (const raw of lines ?? []) {
    const line = String(raw ?? "").replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (!active && markerPattern.test(line)) {
      active = true;
      continue;
    }
    if (!active) continue;
    if (stopPattern.test(line)) break;
    const normalized = normalizer(line);
    if (normalized) collected.push(normalized);
    if (collected.length >= limit) break;
  }
  return uniqueNormalizedLines(collected, limit);
}

function findSectionIndex(haystack, pattern) {
  const text = String(haystack ?? "");
  if (!text) return -1;
  if (pattern instanceof RegExp) {
    const match = text.match(pattern);
    return match?.index ?? -1;
  }
  return text.toLowerCase().indexOf(String(pattern).toLowerCase());
}

function extractHtmlSectionValues(rawHtml, startPattern, stopPatterns, normalizer, limit = 20) {
  const html = String(rawHtml ?? "");
  if (!html) return [];
  const start = findSectionIndex(html, startPattern);
  if (start < 0) return [];
  let end = html.length;
  for (const stopPattern of stopPatterns ?? []) {
    const relative = findSectionIndex(html.slice(start + 1), stopPattern);
    if (relative >= 0) {
      end = Math.min(end, start + 1 + relative);
    }
  }
  const section = html.slice(start, end);
  const tokens = [...section.matchAll(/>([^<>]{2,120})</g)]
    .map((match) => String(match[1] ?? "").replace(/\s+/g, " ").trim())
    .map((item) => normalizer(item))
    .filter(Boolean);
  return uniqueNormalizedLines(tokens, limit);
}

function extractBrandsFromDetails(details) {
  const text = String(details ?? "");
  const directBrandMatches = [...text.matchAll(/\bbrand\s*[:\-]\s*([A-Za-z0-9&.+ -]{2,40})/gi)].map((match) => normalizeBrandLabel(match[1]));
  const tokenMatches = splitStoredVendorValues(text).map((item) => normalizeBrandLabel(item));
  return uniqueNormalizedLines([...directBrandMatches, ...tokenMatches].filter(Boolean), 12);
}

function extractProductTypesFromDetails(details) {
  const items = splitStoredVendorValues(details)
    .map((item) => normalizeProductLabel(item))
    .filter((item) => item && (VENDOR_PRODUCT_TYPE_PATTERN.test(item) || /\b(compressor|pump|motor|valve|fitting|instrument|electrical|automation|plc|panel)\b/i.test(item)));
  return uniqueNormalizedLines(items, 12);
}

function extractServicesFromDetails(details) {
  return uniqueNormalizedLines(
    splitStoredVendorValues(details)
      .map((item) => String(item ?? "").trim())
      .filter((item) => item && VENDOR_SERVICE_PATTERN.test(item)),
    10
  );
}

function fallbackSentence(items, emptyText, limit = 6) {
  const joined = limitJoined(items, limit);
  return joined === "Not clearly stated." ? emptyText : joined;
}

function splitStoredVendorValues(value) {
  return uniqueNormalizedLines(
    String(value ?? "")
      .split(/\r?\n|[,;]+/)
      .map((item) => item.trim())
      .filter(Boolean),
    40
  );
}

function cleanVendorOtherDetails(raw) {
  return String(raw ?? "")
    .replace(/\[Zoho Sheet Sync\][\s\S]*?\[\/Zoho Sheet Sync\]/gi, " ")
    .replace(/Imported Products:\s*/gi, "")
    .replace(/Imported Details:\s*/gi, "")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function pickWebsiteSentences(text, pattern, limit = 4) {
  const sentences = String(text ?? "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return uniqueNormalizedLines(
    sentences.filter((sentence) => pattern.test(sentence)).slice(0, limit),
    limit
  );
}

function extractVendorWebsiteProfile(snapshot) {
  const signals = snapshot?.signals ?? {};
  const headings = uniqueNormalizedLines(signals.headings ?? [], 40);
  const listItems = uniqueNormalizedLines(signals.listItems ?? [], 80);
  const paragraphs = uniqueNormalizedLines(signals.paragraphs ?? [], 40);
  const allLines = uniqueNormalizedLines([
    ...(signals.headings ?? []),
    ...(signals.listItems ?? []),
    ...(signals.paragraphs ?? [])
  ], 320);
  const brandProductPairs = extractBrandProductPairs(allLines);
  const htmlSectionBrands = extractHtmlSectionValues(
    snapshot?.html,
    />\s*Brands\s*</i,
    [/>\s*Innovation\s*</i, />\s*Industries\s*</i, />\s*Applications\s*</i],
    (item) => normalizeBrandLabel(item),
    24
  );
  const htmlSectionProducts = extractHtmlSectionValues(
    snapshot?.html,
    /A Selection Of Our Product Portfolio/i,
    [/Looking for more/i, />\s*Industries\s*</i],
    (item) => normalizeProductLabel(item),
    30
  ).filter((item) => item && !/^(web|full product catalog|looking for more)$/i.test(item));
  const sectionBrands = extractValuesAfterMarker(
    allLines,
    /^(brands|systems & brands)$/i,
    (item) => normalizeBrandLabel(item),
    { limit: 20 }
  );
  const narrativeText = uniqueNormalizedLines([
    ...(signals.paragraphs ?? []),
    ...(signals.headings ?? []),
    ...(signals.listItems ?? [])
  ], 160).join(" || ");
  const aboutSentences = uniqueNormalizedLines([
    signals.metaDescription || "",
    ...paragraphs.filter((line) => /(solution|electronics|test|measurement|embedded|ai|integration|support|services)/i.test(line))
  ], 8);
  const narrativeProducts = extractListedValuesFromNarrative(
    narrativeText,
    /categories of\s+(.+?)(?:[.;]|$)/gi,
    (item) => normalizeProductLabel(item),
    24
  );
  const narrativeBrands = extractListedValuesFromNarrative(
    narrativeText,
    /brands including\s+(.+?)(?:\s+and\s+\d|[.;]|$)/gi,
    (item) => normalizeBrandLabel(item),
    24
  );
  const partnerBrands = extractBrandsFromPartnerPhrases(narrativeText, 24);
  const textRunBrands = extractBrandRunFromText(snapshot?.text, 24);
  const productItems = uniqueNormalizedLines([
    ...extractProductTypeLines(allLines),
    ...brandProductPairs.map((pair) => pair.product),
    ...htmlSectionProducts,
    ...narrativeProducts
  ], 30);
  const expertiseItems = uniqueNormalizedLines(
    paragraphs.filter((line) => /(automotive|consumer electronics|industrial electronics|healthcare|defense|education|industry 4\.0|embedded|rf|semiconductor|electrical)/i.test(line)),
    20
  );
  const serviceSentences = uniqueNormalizedLines([
    ...extractServiceLines(allLines),
    ...paragraphs.filter((line) => VENDOR_SERVICE_PATTERN.test(line))
  ], 10);
  const brandHints = uniqueNormalizedLines([
    ...extractBrandNames(allLines),
    ...brandProductPairs.map((pair) => pair.brand),
    ...htmlSectionBrands,
    ...sectionBrands,
    ...narrativeBrands,
    ...partnerBrands,
    ...textRunBrands
  ], 20);

  return {
    title: signals.title || null,
    metaDescription: signals.metaDescription || null,
    headings,
    paragraphs,
    aboutSentences,
    productItems: uniqueNormalizedLines(productItems, 30),
    expertiseItems: uniqueNormalizedLines(expertiseItems, 30),
    serviceSentences,
    brandHints: uniqueNormalizedLines(brandHints, 20),
    brandProductPairs: brandProductPairs.slice(0, 24)
  };
}

const VENDOR_CHANNEL_PARTNER_PATTERN = /\b(authorized|authorised)\s+(channel\s+)?partner|channel partner of|authori[sz]ed dealer of|dealer of|distributor of|stockist of|dealer network\b/i;
const VENDOR_INDUSTRY_PATTERN = /\b(energy|microelectronics|marine|aquaculture|water industry|gas utilities|hydrogen|life sciences|mining|petrochemicals|food and beverage|semiconductor|battery production|chemical process|data centers)\b/i;

function normalizeServiceLabel(value) {
  const text = String(value ?? "")
    .replace(/^[^A-Za-z0-9]*|[^A-Za-z0-9&.+/(), -]*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  if (/^not clearly stated\.?$/i.test(text)) return "";
  if (text.length > 180) return "";
  if (isGenericVendorHeading(text) || isIndustryOrAudienceLabel(text)) return "";
  const strongServicePattern = /\b(calibration|repair|service|support|integration|design|engineering|training|assistance|proposal|pre-compliance|testing)\b/i;
  if (VENDOR_PRODUCT_TYPE_PATTERN.test(text) && !strongServicePattern.test(text)) return "";
  return text;
}

function extractIndustryLabels(lines) {
  return uniqueNormalizedLines(
    (lines ?? [])
      .map((item) => String(item ?? "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .filter((item) => isIndustryOrAudienceLabel(item) || VENDOR_INDUSTRY_PATTERN.test(item)),
    12
  );
}

function extractProductTypesFromTitleAndMeta(title, metaDescription) {
  const cleanTitle = String(title ?? "").replace(/&amp;/gi, "&").trim();
  const cleanMeta = String(metaDescription ?? "").replace(/&amp;/gi, "&").trim();
  const source = [cleanTitle, cleanMeta]
    .filter(Boolean)
    .join(" | ");
  if (!source) return [];
  const collected = [];
  const titlePrefix = cleanTitle.split("|")[0] ?? "";
  const items = titlePrefix
    .split(/,|&/i)
    .map((item) => normalizeProductLabel(item))
    .filter(Boolean);
  collected.push(...items);

  const phraseMatches = [
    ...source.matchAll(/\b(industrial lubricants?|automotive connectors?|battery accessories|metalworking fluids|cutting coolants|metal forming oils|rust preventives|busbar connectors|battery terminal blocks|wire harness|high-current connectors|cooling system fluids|anti-rust coatings|maintenance oils|heat treatment salts|quenching oils|polymer quenchants|carburizing chemicals|process chillers?|screw chillers?|scroll chillers?|reciprocating chillers?|customized chillers?|mechanical jacks?|hydraulic bottle jacks?|hydraulic jacks?|screw jacks?)\b/gi)
  ].map((match) => normalizeProductLabel(match[1]));
  collected.push(...phraseMatches.filter(Boolean));

  return uniqueNormalizedLines(collected, 16);
}

function inferVendorArchetype({ vendor, websiteSnapshot, profile, details }) {
  const sourceText = [
    String(websiteSnapshot?.text ?? ""),
    String(details ?? ""),
    ...(profile?.headings ?? []),
    ...(profile?.paragraphs ?? [])
  ].join(" ");
  if (VENDOR_CHANNEL_PARTNER_PATTERN.test(sourceText)) return "channel_partner";

  const primaryBrand = normalizePrimaryVendorBrand(vendor);
  const explicitBrands = uniqueNormalizedLines(
    [
      ...(profile?.brandHints ?? []),
      ...((profile?.brandProductPairs ?? []).map((pair) => pair.brand))
    ]
      .map((item) => normalizeBrandLabel(item))
      .filter(Boolean)
      .filter((item) => item.toLowerCase() !== String(primaryBrand ?? "").toLowerCase()),
    16
  );

  if (explicitBrands.length >= 2) return "multi_brand_distributor";
  if (primaryBrand) return "oem";
  return explicitBrands.length ? "multi_brand_distributor" : "unknown";
}

function finalizeVendorBrands({ vendor, archetype, explicitBrands, detailBrands }) {
  const combinedExplicit = uniqueNormalizedLines(
    [...(explicitBrands ?? []), ...(detailBrands ?? [])]
      .map((item) => normalizeBrandLabel(item))
      .filter(Boolean),
    20
  );

  if (archetype === "channel_partner" || archetype === "multi_brand_distributor") {
    return combinedExplicit;
  }

  const primaryBrand = normalizePrimaryVendorBrand(vendor);
  if (primaryBrand) {
    return uniqueNormalizedLines([primaryBrand, ...combinedExplicit.filter((item) => item.toLowerCase() !== primaryBrand.toLowerCase())], 12);
  }

  return combinedExplicit;
}

function buildExplicitBrandCandidates({ archetype, profile, partnerBrands, narrativeBrands, detailBrands }) {
  const trusted = uniqueNormalizedLines(
    [
      ...((profile?.brandProductPairs ?? []).map((pair) => pair.brand)),
      ...(partnerBrands ?? []),
      ...(narrativeBrands ?? []),
      ...(detailBrands ?? [])
    ]
      .map((item) => normalizeBrandLabel(item))
      .filter(Boolean),
    20
  );

  if (archetype === "channel_partner" || archetype === "multi_brand_distributor") {
    return trusted;
  }

  if (archetype === "oem") {
    return uniqueNormalizedLines(
      trusted.filter((item) => /^GF\s+/i.test(item)),
      12
    );
  }

  const broader = uniqueNormalizedLines(
    [
      ...(profile?.brandHints ?? []),
      ...trusted
    ]
      .map((item) => normalizeBrandLabel(item))
      .filter(Boolean),
    20
  );
  return broader;
}

function buildValidatedVendorIntelligence({ vendor, websiteSnapshot, otherDetails }) {
  const profile = extractVendorWebsiteProfile(websiteSnapshot);
  const allLines = uniqueNormalizedLines([
    ...(profile.headings ?? []),
    ...(profile.paragraphs ?? []),
    ...(profile.productItems ?? []),
    ...(profile.serviceSentences ?? []),
    ...(profile.brandHints ?? [])
  ], 240);
  const detailBrands = extractBrandsFromDetails(otherDetails);
  const detailProducts = extractProductTypesFromDetails(otherDetails);
  const detailServices = extractServicesFromDetails(otherDetails);
  const partnerBrands = extractBrandsFromPartnerPhrases(String(websiteSnapshot?.text ?? ""), 20);
  const narrativeBrands = extractBrandsFromNarrativeExamples(String(websiteSnapshot?.text ?? ""), 20);
  const titleMetaProducts = extractProductTypesFromTitleAndMeta(profile.title, profile.metaDescription);

  const archetype = inferVendorArchetype({
    vendor,
    websiteSnapshot,
    profile,
    details: otherDetails
  });

  const explicitBrands = buildExplicitBrandCandidates({
    archetype,
    profile,
    partnerBrands,
    narrativeBrands,
    detailBrands
  });

  const productTypes = uniqueNormalizedLines(
    [
      ...titleMetaProducts,
      ...(profile.productItems ?? []),
      ...((profile.brandProductPairs ?? []).map((pair) => pair.product)),
      ...detailProducts
    ]
      .map((item) => normalizeProductLabel(item))
      .filter(Boolean),
    16
  );

  const services = uniqueNormalizedLines(
    [
      ...(profile.serviceSentences ?? []),
      ...detailServices
    ]
      .map((item) => normalizeServiceLabel(item))
      .filter(Boolean),
    12
  );

  const industries = extractIndustryLabels(allLines);
  const brands = finalizeVendorBrands({
    vendor,
    archetype,
    explicitBrands,
    detailBrands
  });

  const overviewSentence =
    profile.aboutSentences?.[0]
    || profile.metaDescription
    || profile.title
    || `${String(vendor?.vendor_name ?? vendor?.display_name ?? "This vendor").trim()} appears to be an industrial supplier based on the available profile.`;

  return {
    archetype,
    overviewSentence,
    productTypes,
    brands,
    services,
    industries,
    brandProductPairs: uniqueNormalizedLines(
      (profile.brandProductPairs ?? [])
        .map((pair) => {
          const brand = normalizeBrandLabel(pair.brand);
          const product = normalizeProductLabel(pair.product);
          return brand && product ? `${brand} - ${product}` : "";
        })
        .filter(Boolean),
      12
    )
  };
}

function buildVendorInsightsFromIntelligence({ vendor, website, websiteSnapshot, intelligence }) {
  const companyName = String(vendor?.vendor_name ?? vendor?.display_name ?? "Vendor").trim();
  const siteLine = website
    ? (websiteSnapshot?.ok ? `Website reviewed: ${website}.` : `Website listed (${website}) but content could not be fetched right now.`)
    : "Website not provided.";
  const productLine = intelligence.productTypes.length
    ? intelligence.productTypes.slice(0, 8).join(", ")
    : "Not clearly stated.";
  let brandLine = "Not clearly stated.";
  if (intelligence.brands.length) {
    if (intelligence.archetype === "oem" && intelligence.brands.length === 1) {
      brandLine = `${intelligence.brands[0]} appears to be the primary own-brand/OEM identity visible from the current profile.`;
    } else {
      brandLine = intelligence.brands.slice(0, 8).join(", ");
    }
  }
  const serviceLine = intelligence.services.length
    ? intelligence.services.slice(0, 6).join(", ")
    : "Not clearly stated.";
  const fitLine = intelligence.productTypes.length
    ? (
      intelligence.archetype === "oem"
        ? `This vendor looks stronger for direct sourcing of ${intelligence.productTypes.slice(0, 4).join(", ")} under its own brand profile. Commercial confirmation is still needed for stock, support scope, and exact supply responsibility.`
        : `This vendor looks stronger for branded supply, channel-partner, or distributor requirements in ${intelligence.productTypes.slice(0, 4).join(", ")}. Commercial confirmation is still needed for stock, support scope, and exact brand authorization.`
    )
    : "Treat this vendor as a fit only for categories that can be commercially confirmed from the current profile.";
  const gaps = [];
  if (!websiteSnapshot?.ok) gaps.push("Website content could not be fetched cleanly.");
  if (!intelligence.brands.length) gaps.push("Clear brand coverage is not visible.");
  if (!intelligence.services.length) gaps.push("Service/support scope is not clearly stated.");
  gaps.push("Authorization status, SLA coverage, and territory responsibility still need validation.");

  return [
    `OVERVIEW: ${siteLine} ${intelligence.overviewSentence}`.trim(),
    `PRODUCT TYPES: ${productLine}`,
    `BRANDS: ${brandLine}`,
    `SERVICES: ${serviceLine}`,
    `PROCUREMENT FIT: ${fitLine}`,
    `GAPS: ${uniqueNormalizedLines(gaps, 6).join(" ")}`
  ].join("\n\n");
}

function buildWebsiteEvidenceSummary(snapshot, profile) {
  if (!snapshot?.ok) return "WEBSITE EVIDENCE: Not available";
  const chunks = [
    `TITLE: ${snapshot?.signals?.title || "Not available"}`,
    `META: ${snapshot?.signals?.metaDescription || "Not available"}`,
    `POSITIONING: ${limitJoined(profile.aboutSentences, 4)}`,
    `PRODUCT TYPES: ${limitJoined(profile.productItems, 8)}`,
    `BRAND + PRODUCT PAIRS: ${limitJoined(profile.brandProductPairs.map((pair) => `${pair.brand} - ${pair.product}`), 8)}`,
    `EXPERTISE: ${limitJoined(profile.expertiseItems, 6)}`,
    `SERVICES: ${limitJoined(profile.serviceSentences, 4)}`,
    `BRANDS: ${limitJoined(profile.brandHints, 8)}`,
    `HEADINGS: ${limitJoined(snapshot?.signals?.headings ?? [], 8)}`
  ];
  return chunks.join("\n");
}

function isUsableVendorInsights(text) {
  const value = String(text ?? "").trim();
  if (value.length < 320) return false;
  const labels = [
    "OVERVIEW:",
    "PRODUCT TYPES:",
    "BRANDS:",
    "SERVICES:",
    "PROCUREMENT FIT:",
    "GAPS:"
  ];
  return labels.every((label) => value.includes(label));
}

function deterministicVendorInsights({ companyName, otherDetails, website, websiteSnapshot, vendor }) {
  const intelligence = buildValidatedVendorIntelligence({
    vendor,
    websiteSnapshot,
    otherDetails: cleanVendorOtherDetails(otherDetails)
  });
  return buildVendorInsightsFromIntelligence({
    vendor: { ...vendor, vendor_name: companyName },
    website,
    websiteSnapshot,
    intelligence
  });
}

function extractSectionBody(text, label, nextLabels) {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedNext = nextLabels.map((item) => item.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const regex = new RegExp(`${escapedLabel}\\s*([\\s\\S]*?)(?=${escapedNext}|$)`, "i");
  return String(text ?? "").match(regex)?.[1]?.trim() ?? "";
}

function stripInsightLeadIn(text) {
  return String(text ?? "")
    .replace(/^(website-led and note-supported product types include|website-led product types include|brand signals include|website brand signals include|clear brand-product references include|service cues include|domain expertise appears strongest around)\s*/i, "")
    .trim();
}

function splitInsightValues(text) {
  return uniqueNormalizedLines(
    String(text ?? "")
      .split(/[,;\n]+/)
      .map((item) => item.trim())
      .filter(Boolean),
    20
  );
}

function deriveVendorStructuredFieldsFromInsights(insights) {
  const labels = ["OVERVIEW:", "PRODUCT TYPES:", "BRANDS:", "SERVICES:", "PROCUREMENT FIT:", "GAPS:"];
  const productBody = extractSectionBody(insights, "PRODUCT TYPES:", ["BRANDS:", "SERVICES:", "PROCUREMENT FIT:", "GAPS:"]);
  const brandBody = extractSectionBody(insights, "BRANDS:", ["SERVICES:", "PROCUREMENT FIT:", "GAPS:"]);
  const serviceBody = extractSectionBody(insights, "SERVICES:", ["PROCUREMENT FIT:", "GAPS:"]);

  const productValues = splitInsightValues(stripInsightLeadIn(productBody))
    .map((item) => normalizeProductLabel(item))
    .filter(Boolean);

  const brandSegments = brandBody
    .split(/clear brand-product references include/i)
    .map((item) => item.trim())
    .filter(Boolean);
  const brandValues = uniqueNormalizedLines([
    ...splitInsightValues(stripInsightLeadIn(brandSegments[0] ?? "")).map((item) => normalizeBrandLabel(item)).filter(Boolean),
    ...splitInsightValues(brandSegments.slice(1).join(", "))
      .flatMap((item) => {
        const [left] = String(item).split(/\s+-\s+/);
        const brand = normalizeBrandLabel(left);
        return brand ? [brand] : [];
      })
  ], 16);

  const serviceSegments = serviceBody
    .split(/domain expertise appears strongest around/i)
    .map((item) => item.trim())
    .filter(Boolean);
  const serviceValues = uniqueNormalizedLines([
    ...splitInsightValues(stripInsightLeadIn(serviceSegments[0] ?? "")),
    ...splitInsightValues(serviceSegments.slice(1).join(", "))
  ], 16);

  return {
    ai_product_types: uniqueNormalizedLines(productValues, 16),
    ai_brands: brandValues,
    ai_services: serviceValues
  };
}

function buildWebsiteSnapshotFromHtml(html, source = "raw_fetch") {
  const signals = extractWebsiteSignals(html);
  const text = stripHtmlForAi(html).slice(0, 22000);
  if (!text) {
    return { ok: false, reason: "Website content was empty", text: "", source };
  }
  return { ok: true, reason: null, text, signals, source, html: String(html ?? "") };
}

function buildWebsiteSignalsFromRenderedText({ title, metaDescription, text }) {
  const lines = uniqueNormalizedLines(
    String(text ?? "")
      .split(/\r?\n+/)
      .flatMap((line) => String(line ?? "").split(/(?<=[.;])\s+/))
      .map((line) => line.trim())
      .filter(Boolean),
    260
  );
  const useful = lines.filter((line) => isUsefulWebsiteLine(line));
  const headings = useful.filter((line) => line.length <= 90).slice(0, 40);
  const listItems = useful.filter((line) => line.length <= 140).slice(0, 100);
  const paragraphs = lines
    .filter((line) => line.length >= 35 && line.length <= 500)
    .filter((line) => !/skip to |login \/ register|track order|upload po|quick order|cart|subscribe to newsletter/i.test(line))
    .slice(0, 80);
  return {
    title: String(title ?? "").trim(),
    metaDescription: String(metaDescription ?? "").trim(),
    headings,
    listItems,
    paragraphs
  };
}

function shouldUseRenderedWebsiteSnapshot(snapshot) {
  if (!snapshot?.ok) return true;
  const text = String(snapshot.text ?? "").toLowerCase();
  const headings = Array.isArray(snapshot?.signals?.headings) ? snapshot.signals.headings.length : 0;
  const listItems = Array.isArray(snapshot?.signals?.listItems) ? snapshot.signals.listItems.length : 0;
  const paragraphs = Array.isArray(snapshot?.signals?.paragraphs) ? snapshot.signals.paragraphs.length : 0;
  if (/please enable javascript|enable javascript to continue|javascript is disabled|app shell|loading\.\.\./i.test(text)) return true;
  if (text.length < 900 && headings + listItems + paragraphs < 8) return true;
  const profile = extractVendorWebsiteProfile(snapshot);
  const weakProducts = (profile.productItems?.length ?? 0) < 2;
  const weakBrands = (profile.brandHints?.length ?? 0) < 2;
  const weakServices = (profile.serviceSentences?.length ?? 0) < 1;
  if (weakProducts && weakBrands) return true;
  if (weakBrands && weakServices && /authorized channel partner|authorised dealer|channel partner|dealer of/i.test(text)) return true;
  return false;
}

async function fetchRenderedWebsiteSnapshot(url) {
  let browser;
  try {
    browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox"] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1200 });
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 });
    try {
      await page.waitForNetworkIdle({ idleTime: 1000, timeout: 8_000 });
    } catch {
      // Some sites keep long-polling; best-effort render is still useful.
    }
    const rendered = await page.evaluate(() => ({
      title: document.title || "",
      metaDescription: document.querySelector('meta[name="description"]')?.getAttribute("content") || "",
      text: document.body ? document.body.innerText || "" : "",
      html: document.documentElement ? document.documentElement.outerHTML || "" : ""
    }));
    const visibleText = String(rendered.text ?? "").replace(/\s+\n/g, "\n").trim();
    if (visibleText) {
      return {
        ok: true,
        reason: null,
        text: visibleText.slice(0, 22000),
        signals: buildWebsiteSignalsFromRenderedText({
          title: rendered.title,
          metaDescription: rendered.metaDescription,
          text: visibleText
        }),
        source: "rendered_browser"
      };
    }
    return buildWebsiteSnapshotFromHtml(String(rendered.html ?? ""), "rendered_browser");
  } catch {
    return { ok: false, reason: "Website could not be rendered right now", text: "", source: "rendered_browser" };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

async function fetchWebsiteSnapshot(url) {
  const target = String(url ?? "").trim();
  if (!target) return { ok: false, reason: "No website provided", text: "" };
  if (!/^https?:\/\//i.test(target)) return { ok: false, reason: "Invalid website URL", text: "" };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(target, { method: "GET", signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, reason: `Website returned ${res.status}`, text: "" };
    const html = await res.text();
    const snapshot = buildWebsiteSnapshotFromHtml(html, "raw_fetch");
    if (shouldUseRenderedWebsiteSnapshot(snapshot)) {
      const rendered = await fetchRenderedWebsiteSnapshot(target);
      if (rendered.ok) return rendered;
    }
    return snapshot;
  } catch {
    const rendered = await fetchRenderedWebsiteSnapshot(target);
    if (rendered.ok) return rendered;
    return { ok: false, reason: "Website could not be fetched right now", text: "" };
  }
}

async function callGemini({ system, userText, temperature, maxOutputTokens }) {
  const key = getGeminiApiKey();
  if (!key) return { error: { code: "AI_UNAVAILABLE", message: "AI service unavailable" } };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(key)}`;
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig: { temperature, maxOutputTokens }
      })
    });
  } catch {
    return { error: { code: "AI_UNAVAILABLE", message: "AI service unavailable" } };
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = json?.error?.message || "AI service unavailable";
    return { error: { code: "AI_UNAVAILABLE", message } };
  }

  const outputText = getTextFromGeminiResponse(json);
  if (!outputText) return { error: { code: "AI_UNAVAILABLE", message: "Empty AI response" } };
  const tokensUsed = Number(json?.usageMetadata?.totalTokenCount ?? 0) || null;
  return { result: { outputText, tokensUsed } };
}

async function upsertAiOutput({ leadId, featureType, outputText, inputHash, modelUsed, tokensUsed }) {
  const result = await pool.query(
    `INSERT INTO ai_outputs (lead_id, feature_type, output_text, input_hash, model_used, tokens_used, generated_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (lead_id, feature_type)
     DO UPDATE SET output_text = EXCLUDED.output_text,
                   input_hash = EXCLUDED.input_hash,
                   model_used = EXCLUDED.model_used,
                   tokens_used = EXCLUDED.tokens_used,
                   generated_at = NOW()
     RETURNING generated_at`,
    [leadId, featureType, outputText, inputHash ?? null, modelUsed ?? null, tokensUsed ?? null]
  );
  return result.rows[0]?.generated_at ?? new Date().toISOString();
}

async function getCachedAiOutput(leadId, featureType) {
  const result = await pool.query(
    `SELECT output_text, input_hash, generated_at
     FROM ai_outputs
     WHERE lead_id = $1 AND feature_type = $2`,
    [leadId, featureType]
  );
  return result.rows[0] ?? null;
}

function buildSummaryHashInput(context) {
  const notes = context.notes.slice(0, 6).map((n) => ({ created_at: n.created_at }));
  const lastCompleted = context.follow_ups.completed_last_5[0]?.completed_at ?? null;
  const latestQuote = context.quotations[0] ?? null;
  return {
    notes_count: notes.length,
    notes,
    last_completed_followup_completed_at: lastCompleted,
    latest_quotation_status: latestQuote?.status ?? null,
    latest_quotation_valid_until: latestQuote?.valid_until ?? null,
    latest_quotation_total_amount: latestQuote?.total_amount ?? null,
    lead_stage: context.lead.stage,
    health_score: context.lead.health_score
  };
}

function serializeLeadSummaryContext(context) {
  const stageHistory = context.stage_history.map((h) => `${h.from_stage ?? "-"} -> ${h.to_stage} on ${toDate(h.changed_at)}: ${h.note ?? ""}`).join(" | ");
  const notes = context.notes.map((n) => `${toDate(n.interaction_date ?? n.created_at)} (${n.note_type}) ${n.contact_person?.name ?? ""}: ${n.body}`).join(" | ");
  const openFollowups = context.follow_ups.open.map((f) => `${f.title} due ${toDate(f.due_date)} (${f.priority}) ${f.is_overdue ? "overdue" : "on_track"}`).join(" | ");
  const completedFollowups = context.follow_ups.completed_last_5.map((f) => `${f.title} - outcome: ${f.outcome ?? ""}`).join(" | ");
  const rfqs = context.rfqs.map((r) => `${r.title} (${r.status}) received ${toDate(r.received_date)}, deadline ${toDate(r.submission_deadline)} (${r.deadline_urgency})`).join(" | ");
  const quotes = context.quotations.map((q) => `${q.quote_number} Rev${q.version} (${q.status}) ${numberOrNull(q.total_amount) ?? ""} valid until ${toDate(q.valid_until)} (${q.days_until_expiry ?? ""} days) ${q.rejection_reason ?? ""}`).join(" | ");
  const docSummary = Object.entries(context.documents.by_category).map(([k, v]) => `${k}:${v}`).join(", ");
  const contactName = context.primary_contact?.name ?? context.meta.legacy_contact?.name ?? "-";
  const contactTitle = context.primary_contact?.title ?? "-";
  const contactPhone = context.primary_contact?.phone ?? context.meta.legacy_contact?.phone ?? "-";
  return `COMPANY: ${context.company.company_name ?? "-"}, ${context.company.industry ?? "-"}, ${context.company.company_type ?? "-"}, ${context.company.city ?? "-"}.
CONTACT: ${contactName} (${contactTitle}), ${contactPhone}.
LEAD: Stage=${context.lead.stage}, In stage=${context.lead.days_in_current_stage ?? "-"} days, Value=${numberOrNull(context.lead.estimated_value) ?? "-"} (${valueSourceLabel(context)}), Last activity=${context.lead.days_since_activity ?? "-"} days ago, Health=${context.lead.health_score ?? "-"}/100.
STAGE HISTORY (recent): ${stageHistory || "None"}
LAST NOTES: ${notes || "None"}
NOTE PATTERN: ${JSON.stringify(context.note_type_summary)}
OPEN FOLLOW-UPS: ${openFollowups || "None"}
COMPLETED FOLLOW-UPS: ${completedFollowups || "None"}
OVERDUE COUNT: ${context.follow_ups.overdue_count}
RFQS: ${rfqs || "None"}
QUOTATIONS: ${quotes || "None"}
QUOTATION SUMMARY: Sent=${context.quotation_summary.total_sent}, Accepted=${context.quotation_summary.total_accepted}, Revisions=${context.quotation_summary.revision_count}, Total discount given=${numberOrNull(context.quotation_summary.total_discount_given) ?? 0}.
DOCUMENTS: ${context.documents.total_count} files - ${docSummary || "None"}.`;
}

function hasQualityAnchors(text, context) {
  const normalized = String(text ?? "");
  const hasNumber = /\b\d{3,}\b/.test(normalized);
  const hasDate = /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/.test(normalized);
  const name = context.primary_contact?.name ?? context.meta.legacy_contact?.name;
  const hasName = name ? normalized.toLowerCase().includes(String(name).toLowerCase()) : false;
  const contextHasAll = Boolean(name && context.quotations[0]?.total_amount != null && (context.quotations[0]?.valid_until || context.lead.expected_close_date));
  return !(contextHasAll && !hasNumber && !hasDate && !hasName);
}

function isLowQualitySummary(text) {
  const value = String(text ?? "");
  const words = value.split(/\s+/).filter(Boolean);
  if (words.length < 25) return true;
  if (!/[.?!]/.test(value)) return true;
  if (/[A-Za-z]{18,}/.test(value)) return true;
  return false;
}

function contextFootprint(context) {
  return {
    notes: context.notes.length,
    open_followups: context.follow_ups.open.length,
    completed_followups: context.follow_ups.completed_last_5.length,
    rfqs: context.rfqs.length,
    quotations: context.quotations.length,
    documents: context.documents.total_count
  };
}

function hasGenericFollowupOpener(text) {
  const value = String(text ?? "").toLowerCase();
  return (
    value.includes("hope you had a good week") ||
    value.includes("hope you are doing well") ||
    value.includes("hope you're doing well") ||
    value.includes("hope this message finds you well") ||
    value.includes("hope you are having a good day")
  );
}

function deterministicFollowupMessage(context, channel, tone) {
  const contactFull = context.primary_contact?.name ?? context.meta.legacy_contact?.name ?? "there";
  const firstName = String(contactFull).trim().split(/\s+/)[0] || "there";
  const latestNote = context.notes[0];
  const latestCompleted = context.follow_ups.completed_last_5[0];
  const latestQuote = context.quotations.find((q) => q.status === "sent" || q.status === "draft") ?? null;
  const latestRfq = context.rfqs[0];
  const detail = latestNote?.body ? String(latestNote.body).slice(0, 80) : (latestCompleted?.outcome ?? "our last discussion");
  const quoteLine = latestQuote
    ? `quotation ${latestQuote.quote_number} for value ${numberOrNull(latestQuote.total_amount) ?? 0}${latestQuote.valid_until ? ` valid until ${latestQuote.valid_until}` : ""}`
    : "the pending commercial proposal";
  const rfqLine = latestRfq?.title ? `for RFQ ${latestRfq.title}` : "for your requirement";

  if (channel === "whatsapp") {
    const warm = tone === "friendly";
    return `${firstName}, following our recent discussion on ${detail}, I wanted to check your update on ${quoteLine} ${rfqLine}. ${warm ? "Happy to align quickly on any point from your side." : "Please share if any technical or commercial clarification is needed from our side."} Can you confirm your decision timeline?`;
  }

  return `Subject: Follow-up on ${latestQuote?.quote_number ? latestQuote.quote_number : (latestRfq?.title ?? "your requirement")}

Dear ${contactFull},

Following our recent discussion on ${detail}, I am writing to check your update on ${quoteLine} ${rfqLine}. Please let me know if any technical or commercial clarification is required from our side. I can also arrange a short call this week to close pending points and align the next step. Kindly confirm a suitable time or your decision timeline.

Regards,
Sales Team`;
}

function deterministicLeadSummary(context) {
  const company = context.company.company_name ?? "The customer";
  const industry = context.company.industry ?? "industrial";
  const contact = context.primary_contact?.name ?? context.meta.legacy_contact?.name ?? "the contact";
  const stage = context.lead.stage ?? "active";
  const inStage = context.lead.days_in_current_stage ?? 0;
  const value = numberOrNull(context.lead.estimated_value);
  const latestNote = context.notes[0];
  const latestQuote = context.quotations[0];
  const nextAction = context.follow_ups.open[0];
  const latestRfq = context.rfqs[0];
  const activeRfqCount = context.rfq_summary?.active_count ?? 0;
  const sentences = [
    `${company} is an ${industry} customer, and the current discussion is with ${contact}.`,
    `The deal is in ${stage} stage and has stayed there for ${inStage} days${value != null ? ` with current value ${value}` : ""}.`,
    latestNote ? `Most recent interaction (${toDate(latestNote.interaction_date ?? latestNote.created_at)}) was a ${latestNote.note_type} note: ${String(latestNote.body ?? "").slice(0, 140)}.` : "Recent interaction details are limited.",
    latestRfq
      ? `RFQ context: ${activeRfqCount} active RFQ(s), latest is ${latestRfq.title}${latestRfq.submission_deadline ? ` with deadline ${latestRfq.submission_deadline}` : ""}.`
      : "No RFQ is currently linked to this lead.",
    latestQuote ? `Latest quotation is ${latestQuote.quote_number} Rev${latestQuote.version} at value ${numberOrNull(latestQuote.total_amount) ?? 0}${latestQuote.valid_until ? `, valid until ${latestQuote.valid_until}` : ""}.` : "No quotation is currently available on this lead.",
    nextAction ? `Top open action is ${nextAction.title} due on ${toDate(nextAction.due_date)}.` : "No open follow-up is scheduled, so create one immediately."
  ];
  return normalizeAiOutputText(sentences.join(" "));
}

export async function generateLeadSummary(leadId, options = {}) {
  try {
    const context = await buildLeadContext(leadId);
    if (!context) return { error: { code: "LEAD_NOT_FOUND", message: "Lead not found" } };
    if (context.notes.length === 0 && context.follow_ups.completed_last_5.length === 0) {
      return { error: { code: "INSUFFICIENT_CONTEXT", message: "Add notes or follow-up outcomes first." } };
    }

    const hashPayload = buildSummaryHashInput(context);
    const inputHash = hashInput(hashPayload);
    const cached = await getCachedAiOutput(leadId, "lead_summary");
    if (!options.forceRefresh && cached && cached.input_hash === inputHash) {
      const normalizedCached = normalizeAiOutputText(cached.output_text);
      if (!isLowQualitySummary(normalizedCached)) {
        return { result: { output_text: normalizedCached, generated_at: cached.generated_at, cached: true, input_hash: inputHash, context_used: contextFootprint(context) } };
      }
    }

    const system = withGuardrail("You are an industrial B2B sales intelligence assistant. You receive structured CRM data about a sales deal and write a concise briefing for the sales rep. Critical rules: respond in exactly 5 to 7 sentences of plain prose, no markdown, no bullet points, no headers. Sentence 1: identify the customer - company name, industry, what they do, and who the rep is dealing with by name and title. Sentence 2: state the current deal stage, how long it has been in this stage, and the deal value including whether this is an estimate or a confirmed quotation figure. Sentence 3: summarise the most recent customer interaction - what was discussed, any requirements or objections mentioned. Sentence 4: describe the quotation status - what was quoted, at what value, what version, how many days until expiry if sent, or what the customer's response was if rejected. Sentence 5: mention the most important open action - the next scheduled follow-up or the most urgent overdue item. If any of the following risk signals are present, add a sentence for each: the latest note is an objection type, the sent quotation expires in 3 days or less, the lead has 3 or more overdue follow-ups, the deal has been in the same stage for more than 21 days, the quotation has gone through 3 or more revisions. Use only the information provided. Do not invent names, amounts, dates, or product details. If a data point is null or missing, omit that sentence rather than guessing.");

    const aiResult = await callGemini({ system, userText: serializeLeadSummaryContext(context), temperature: 0.1, maxOutputTokens: 300 });
    if (aiResult.error) return aiResult;

    let outputText = normalizeAiOutputText(aiResult.result.outputText);
    if (isLowQualitySummary(outputText)) {
      const retry = await callGemini({ system, userText: serializeLeadSummaryContext(context), temperature: 0.2, maxOutputTokens: 360 });
      if (!retry.error) {
        outputText = normalizeAiOutputText(retry.result.outputText);
      }
      if (isLowQualitySummary(outputText)) {
        outputText = deterministicLeadSummary(context);
      }
    }
    const generatedAt = await upsertAiOutput({ leadId, featureType: "lead_summary", outputText, inputHash, modelUsed: MODEL, tokensUsed: aiResult.result.tokensUsed });
    const qualityWarning = !hasQualityAnchors(outputText, context);

    return { result: { output_text: outputText, generated_at: generatedAt, cached: false, quality_warning: qualityWarning, input_hash: inputHash, context_used: contextFootprint(context) } };
  } catch {
    return { error: { code: "AI_UNAVAILABLE", message: "AI service unavailable" } };
  }
}

function serializeFollowupContext(context, channel, tone) {
  const latestNote = context.notes[0] ?? null;
  const latestCompleted = context.follow_ups.completed_last_5[0] ?? null;
  const latestQuote = context.quotations.find((q) => q.status === "sent" || q.status === "draft") ?? null;
  const latestRfq = context.rfqs[0] ?? null;
  return `CHANNEL: ${channel}\nTONE: ${tone}\nCONTACT: ${(context.primary_contact?.name ?? context.meta.legacy_contact?.name ?? "")}, ${(context.primary_contact?.title ?? "")}\nCOMPANY: ${context.company.company_name ?? ""}\nRFQ TITLE: ${latestRfq?.title ?? ""}\nLATEST NOTE TYPE: ${latestNote?.note_type ?? ""}\nLATEST NOTE BODY: ${latestNote?.body ?? ""}\nLAST COMPLETED FOLLOW-UP OUTCOME: ${latestCompleted?.outcome ?? ""}\nLATEST QUOTATION: ${latestQuote?.quote_number ?? ""}, value ${numberOrNull(latestQuote?.total_amount) ?? ""}, valid_until ${toDate(latestQuote?.valid_until)}\nEXPIRY URGENCY DAYS: ${latestQuote?.days_until_expiry ?? ""}`;
}

export async function generateFollowupMessage(leadId, channel, tone) {
  try {
    const context = await buildLeadContext(leadId);
    if (!context) return { error: { code: "LEAD_NOT_FOUND", message: "Lead not found" } };
    if (context.notes.length === 0 && context.follow_ups.completed_last_5.length === 0) {
      return { error: { code: "INSUFFICIENT_CONTEXT", message: "Add last conversation context first" } };
    }

    const baseSystem = "You are writing a follow-up message on behalf of an industrial B2B sales rep. The message must feel like it was written by a human who just reviewed the full deal file, not a generic template. For WhatsApp: write 3 to 5 sentences maximum, conversational but professional, no formal salutation, start with the contact's first name directly, reference the specific product or RFQ discussed, reference the specific quotation number and value if one was sent, end with one clear question or requested action. For email: first line is Subject: [specific subject referencing quote number or product], then 5 to 7 sentences, open with Dear [contact name], reference the last conversation topic specifically, mention the quotation number and value and validity date, propose a concrete next step. Tone modifier: if friendly, use warmer phrasing while staying professional. Critical rules: use only the data provided, never invent product names or prices not in the data, if no quotation exists do not reference one, if the last note shows an objection address it directly and empathetically.";
    let aiResult = await callGemini({
      system: withGuardrail(baseSystem),
      userText: serializeFollowupContext(context, channel, tone),
      temperature: 0.3,
      maxOutputTokens: 300
    });
    if (aiResult.error) return aiResult;
    let outputText = normalizeAiOutputText(aiResult.result.outputText);
    if (hasGenericFollowupOpener(outputText)) {
      const retry = await callGemini({
        system: withGuardrail(`${baseSystem} Do not use generic greetings or pleasantries such as 'hope you are doing well' or 'hope you had a good week'. Start directly with deal context.`),
        userText: serializeFollowupContext(context, channel, tone),
        temperature: 0.2,
        maxOutputTokens: 320
      });
      if (!retry.error) {
        aiResult = retry;
        outputText = normalizeAiOutputText(retry.result.outputText);
      }
      if (hasGenericFollowupOpener(outputText)) {
        outputText = deterministicFollowupMessage(context, channel, tone);
      }
    }
    return { result: { output_text: outputText } };
  } catch {
    return { error: { code: "AI_UNAVAILABLE", message: "AI service unavailable" } };
  }
}

function compactComposeContext(context) {
  const latestQuote = context.quotations.find((q) => q.status === "sent") ?? context.quotations[0] ?? null;
  const latestRfq = context.rfqs[0] ?? null;
  const timelineRecent = [
    ...context.notes.slice(0, 5).map((n) => ({ type: "note", at: n.created_at, text: `${n.note_type}: ${String(n.body ?? "").slice(0, 90)}` })),
    ...context.follow_ups.open.slice(0, 5).map((f) => ({ type: "followup_open", at: f.due_date, text: `${f.title} due ${f.due_date}` })),
    ...context.follow_ups.completed_last_5.slice(0, 5).map((f) => ({ type: "followup_done", at: f.completed_at, text: `${f.title} outcome ${String(f.outcome ?? "").slice(0, 80)}` }))
  ]
    .filter((x) => x.at)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 8);
  return {
    lead: {
      title: context.lead.title,
      stage: context.lead.stage,
      priority: context.lead.priority,
      estimated_value: numberOrNull(context.lead.estimated_value),
      health_score: context.lead.health_score
    },
    company: context.company,
    contact: context.primary_contact ?? context.meta.legacy_contact ?? null,
    notes: context.notes.slice(0, 8).map((n) => ({
      note_type: n.note_type,
      interaction_date: n.interaction_date,
      body: String(n.body ?? "").slice(0, 220)
    })),
    followups: {
      pending_or_overdue: context.follow_ups.open.slice(0, 8),
      completed: context.follow_ups.completed_last_5.slice(0, 5)
    },
    rfqs: context.rfqs.slice(0, 6),
    quotations: context.quotations.slice(0, 8),
    latest_sent_quotation: latestQuote,
    latest_rfq: latestRfq,
    documents: context.documents,
    timeline_recent: timelineRecent
  };
}

function fallbackComposer(context, req) {
  const contactName = context.primary_contact?.name ?? context.meta.legacy_contact?.name ?? "there";
  const firstName = String(contactName).split(/\s+/)[0] || "there";
  const latestQuote = context.quotations.find((q) => q.status === "sent") ?? context.quotations[0] ?? null;
  const latestRfq = context.rfqs[0] ?? null;
  const goalRaw = String(req.goal ?? "follow-up").trim();
  const goal = normalizeGoalText(goalRaw);
  const quotePart = latestQuote ? `${latestQuote.quote_number}${latestQuote.total_amount != null ? ` (value ${numberOrNull(latestQuote.total_amount)})` : ""}${latestQuote.valid_until ? ` valid till ${latestQuote.valid_until}` : ""}` : null;
  const rfqPart = latestRfq ? `${latestRfq.title}${latestRfq.rfq_number ? ` (${latestRfq.rfq_number})` : ""}` : null;

  const isHinglish = req.language === "hinglish";
  if (req.channel === "email") {
    const subject = latestQuote?.quote_number
      ? `Follow-up on quotation ${latestQuote.quote_number}`
      : latestRfq?.rfq_number
        ? `Follow-up on RFQ ${latestRfq.rfq_number}`
        : "Follow-up on next steps";
    const body = isHinglish
      ? `Dear ${contactName},\n\n${goal}${rfqPart ? ` for ${rfqPart}` : ""}${quotePart ? ` aur quotation ${quotePart}` : ""} par ek quick follow-up kar raha hoon. Agar aapne review kar liya ho, to kindly next step ya expected timeline bata dein.\n\nRegards,\nIndusFlow Sales Team`
      : `Dear ${contactName},\n\nJust checking in on ${goal}${rfqPart ? ` for ${rfqPart}` : ""}${quotePart ? ` and quotation ${quotePart}` : ""}. If you've had a chance to review it, could you please share the next step or expected timeline?\n\nRegards,\nIndusFlow Sales Team`;
    return { channel: "email", subject, body, usedContext: ["company", "contact", latestQuote ? "latest quotation" : null, latestRfq ? "RFQ" : null].filter(Boolean) };
  }

  const message = isHinglish
    ? `${firstName}, ${goal}${rfqPart ? ` for ${rfqPart}` : ""}${quotePart ? ` aur quotation ${quotePart}` : ""} par quick check kar raha tha. Agar review ho gaya ho to next step batayenge?`
    : `${firstName}, just checking in on ${goal}${rfqPart ? ` for ${rfqPart}` : ""}${quotePart ? ` and quotation ${quotePart}` : ""}. If you've reviewed it, what would be the best next step from your side?`;
  return { channel: "whatsapp", message, usedContext: ["company", "contact", latestQuote ? "latest quotation" : null, latestRfq ? "RFQ" : null].filter(Boolean) };
}

function normalizeGoalText(goal) {
  const g = String(goal ?? "").trim().replace(/\?+$/, "").toLowerCase();
  if (g.includes("checked the quote")) return "whether you were able to review the quotation";
  if (g.includes("next step") || g.includes("next move")) return "the next step from your side";
  if (g.includes("po status")) return "the PO status update";
  if (g.includes("revised quote")) return "confirmation on the revised quotation";
  if (g.includes("pending rfq")) return "the pending RFQ response";
  return goal;
}

function humanizeComposerText(text) {
  return String(text ?? "")
    .replace(/please share an update from your side/gi, "could you share an update")
    .replace(/please share your update and the next step from your side/gi, "could you share your update and next step")
    .replace(/following up regarding/gi, "just checking in on")
    .replace(/\s+/g, " ")
    .trim();
}

function looksGenericComposerOutput(payload, req) {
  const text = req.channel === "email" ? `${payload?.subject ?? ""} ${payload?.body ?? ""}` : String(payload?.message ?? "");
  const v = text.toLowerCase();
  if (!text.trim()) return true;
  if (v.includes("according to crm")) return true;
  if (v.includes("hope this message finds you well")) return true;
  if (text.trim().length < 40) return true;
  return false;
}

function hasHallucinatedQuote(payload, context, req) {
  const text = req.channel === "email" ? `${payload?.subject ?? ""} ${payload?.body ?? ""}` : String(payload?.message ?? "");
  const matches = text.match(/QT\d{3,}|(?:ENCON|INDUSFLOW)-\d{4}-\d{3,}/gi) ?? [];
  if (!matches.length) return false;
  const known = new Set(context.quotations.map((q) => String(q.quote_number ?? "").toUpperCase()));
  return matches.some((m) => !known.has(String(m).toUpperCase()));
}

export async function composeMessageFromGoal(leadId, req) {
  try {
    const context = await buildLeadContext(leadId);
    if (!context) return { error: { code: "LEAD_NOT_FOUND", message: "Lead not found" } };
    const compact = compactComposeContext(context);
    const system = withGuardrail("You are an expert industrial B2B sales assistant for IndusFlow AI Sales OS. You write concise, professional WhatsApp messages and emails for follow-ups with customer contacts. Write in natural human business language, not robotic template language. Avoid phrases like 'please share an update from your side' and avoid repeating the goal text verbatim if it sounds unnatural; rewrite it naturally. Generate only the requested message or email. Keep WhatsApp short and natural. Keep email professional with subject and body. Mention quote number/value/validity or RFQ reference only when relevant and available. Do not overexplain internal details. Output strict JSON only. If channel is whatsapp return exactly {\"channel\":\"whatsapp\",\"message\":\"...\",\"usedContext\":[\"...\"]}. If channel is email return exactly {\"channel\":\"email\",\"subject\":\"...\",\"body\":\"...\",\"usedContext\":[\"...\"]}. No markdown, no extra keys.");
    const userText = `REQUEST:\n${JSON.stringify(req)}\n\nCRM_CONTEXT:\n${JSON.stringify(compact)}`;
    const aiResult = await callGemini({ system, userText, temperature: 0.2, maxOutputTokens: 350 });
    if (aiResult.error) return { result: fallbackComposer(context, req), error: aiResult.error };

    let parsed = null;
    try {
      parsed = JSON.parse(aiResult.result.outputText);
    } catch {
      parsed = null;
    }

    if (!parsed || looksGenericComposerOutput(parsed, req) || hasHallucinatedQuote(parsed, context, req)) {
      return { result: fallbackComposer(context, req), error: { code: "LOW_QUALITY", message: "Fallback used due to quality guard" } };
    }

    if (req.channel === "email") {
      return {
        result: {
          channel: "email",
          subject: normalizeAiOutputText(parsed.subject ?? ""),
          body: humanizeComposerText(String(parsed.body ?? "").trim()),
          usedContext: Array.isArray(parsed.usedContext) ? parsed.usedContext.slice(0, 6) : fallbackComposer(context, req).usedContext
        }
      };
    }

    return {
      result: {
        channel: "whatsapp",
        message: humanizeComposerText(normalizeAiOutputText(parsed.message ?? "")),
        usedContext: Array.isArray(parsed.usedContext) ? parsed.usedContext.slice(0, 6) : fallbackComposer(context, req).usedContext
      }
    };
  } catch {
    return { error: { code: "AI_UNAVAILABLE", message: "AI service unavailable" } };
  }
}

function computeDeterministicHealth(context) {
  let score = 100;
  const factors = [];
  const daysSince = context.lead.days_since_activity ?? 0;
  if (daysSince > 7) {
    const deduction = Math.min(30, (daysSince - 7) * 2);
    score -= deduction;
    factors.push({ type: "deduction", label: `No customer activity for ${daysSince} days`, points: -deduction });
  }
  if (context.follow_ups.open.length === 0) {
    score -= 15;
    factors.push({ type: "deduction", label: "No open follow-up scheduled", points: -15 });
  }
  if (context.follow_ups.overdue_count > 0) {
    score -= 10;
    factors.push({ type: "deduction", label: `${context.follow_ups.overdue_count} overdue follow-up(s)`, points: -10 });
  }
  const expiredSent = context.quotations.some((q) => q.status === "sent" && (q.days_until_expiry ?? 1) < 0);
  if (expiredSent) {
    score -= 20;
    factors.push({ type: "deduction", label: "Sent quotation expired", points: -20 });
  }
  const recentNote = context.notes.some((n) => {
    const d = new Date(n.created_at);
    return !Number.isNaN(d.getTime()) && (Date.now() - d.getTime()) / 86400000 <= 3;
  });
  if (recentNote) {
    score += 10;
    factors.push({ type: "bonus", label: "Recent note in last 3 days", points: 10 });
  }
  if (context.quotations.some((q) => q.status === "sent" && (q.days_until_expiry ?? -1) >= 0)) {
    score += 10;
    factors.push({ type: "bonus", label: "Valid sent quotation exists", points: 10 });
  }
  if (context.lead.stage === "won") score = 100;
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, factors };
}

export async function computeHealthScore(leadId) {
  try {
    const context = await buildLeadContext(leadId);
    if (!context) return { error: { code: "LEAD_NOT_FOUND", message: "Lead not found" } };

    const computed = computeDeterministicHealth(context);
    await pool.query("UPDATE leads SET health_score = $2 WHERE id = $1", [leadId, computed.score]);

    const cached = await getCachedAiOutput(leadId, "health_score_reasoning");
    const prevScore = cached?.output_text ? Number(String(cached.output_text).split("|")[0]) : null;
    const delta = prevScore == null ? 999 : Math.abs(computed.score - prevScore);

    const reasoningHash = hashInput({
      score: computed.score,
      factors: computed.factors,
      stage: context.lead.stage,
      latest_note_type: context.notes[0]?.note_type ?? null,
      latest_note_body: String(context.notes[0]?.body ?? "").slice(0, 80),
      next_action: context.follow_ups.open[0]?.title ?? null
    });

    if (cached && cached.input_hash === reasoningHash && delta <= 5) {
      const [, ...rest] = String(cached.output_text).split("|");
      return { result: { score: computed.score, reasoning: rest.join("|").trim() } };
    }

    const userText = `score: ${computed.score}\nstage: ${context.lead.stage}\ndeductions_and_bonuses: ${JSON.stringify(computed.factors)}\nprimary_contact_name: ${context.primary_contact?.name ?? context.meta.legacy_contact?.name ?? "Customer"}\nlatest_quotation_number: ${context.quotations[0]?.quote_number ?? ""}\nnext_open_followup_title: ${context.follow_ups.open[0]?.title ?? ""}`;
    const system = withGuardrail("You are explaining a deal health score to a sales rep in exactly 2 sentences. Sentence 1: state the main 1 or 2 factors that are dragging the score down, using specific numbers and dates from the context - never vague language like 'lack of activity'. Sentence 2: state the single most important action the rep should take right now, as a specific instruction - 'Call [contact name] today about the expiring quotation [quote number]' not 'follow up with the customer'. Critical: if the score is above 75 do not frame sentence 1 negatively - instead confirm what is going well. Use only data provided.");

    const aiResult = await callGemini({ system, userText, temperature: 0.1, maxOutputTokens: 150 });
    const reasoning = aiResult.error
      ? "Health is computed from activity recency, follow-up discipline, and quotation validity. Schedule or execute your next follow-up now."
      : normalizeAiOutputText(aiResult.result.outputText);

    await upsertAiOutput({ leadId, featureType: "health_score_reasoning", outputText: `${computed.score}|${reasoning}`, inputHash: reasoningHash, modelUsed: MODEL, tokensUsed: aiResult.result?.tokensUsed ?? null });

    return { result: { score: computed.score, reasoning } };
  } catch {
    return { error: { code: "SCORE_FAILED", message: "Score computation failed" } };
  }
}

async function fetchRfqAccessRow(rfqId, userId) {
  const result = await pool.query(
    `SELECT r.id, r.scope_description, r.lead_id, r.title, c.company_name, cc.name AS contact_name
     FROM rfqs r
     JOIN leads l ON l.id = r.lead_id
     LEFT JOIN companies c ON c.id = l.company_id
     LEFT JOIN company_contacts cc ON cc.id = l.contact_id
     WHERE r.id = $1 AND l.is_archived = FALSE`,
    [rfqId]
  );
  return result.rows[0] ?? null;
}

export async function parseRFQScope(rfqId, userId) {
  const rfq = await fetchRfqAccessRow(rfqId, userId);
  if (!rfq) return { error: { code: "RFQ_NOT_FOUND", message: "RFQ not found" } };
  if (!rfq.scope_description || String(rfq.scope_description).trim().length < 50) {
    return { error: { code: "INSUFFICIENT_SCOPE", message: "Add a detailed scope description first." } };
  }

  const system = withGuardrail("You are parsing an industrial procurement RFQ scope description into structured line items for a quotation. Extract each distinct item or service mentioned. For each item return: description (clean product name, max 80 chars), estimated_quantity (numeric if stated, null if not), unit (Nos/Kg/Mtrs/Sets/Ltrs as appropriate, null if unclear), notes (any specifications, grades, standards mentioned for this item, max 100 chars). Return a JSON array only. No explanation, no markdown, no code fences, just the raw JSON array. If no specific items can be identified, return an empty array. Never invent items not mentioned in the scope.");
  const userText = `RFQ TITLE: ${rfq.title}\nCOMPANY: ${rfq.company_name ?? ""}\nCONTACT: ${rfq.contact_name ?? ""}\nSCOPE:\n${rfq.scope_description}`;

  const aiResult = await callGemini({ system, userText, temperature: 0, maxOutputTokens: 500 });
  if (aiResult.error) return aiResult;
  try {
    const parsed = JSON.parse(aiResult.result.outputText);
    return { result: { line_items: Array.isArray(parsed) ? parsed : [] } };
  } catch {
    return { error: { code: "PARSE_FAILED", message: "Failed to parse AI output" } };
  }
}

async function getNoteForSummary(noteId) {
  const result = await pool.query(
    `SELECT n.id, n.body, n.note_type, n.ai_summary, l.title AS lead_title, c.company_name
     FROM notes n
     JOIN leads l ON l.id = n.lead_id
     LEFT JOIN companies c ON c.id = l.company_id
     WHERE n.id = $1`,
    [noteId]
  );
  return result.rows[0] ?? null;
}

export async function summariseNote(noteId, userId) {
  const note = await getNoteForSummary(noteId);
  if (!note) return { error: { code: "NOTE_NOT_FOUND", message: "Note not found" } };
  if (String(note.body ?? "").trim().length < 150) return { error: { code: "NOTE_TOO_SHORT", message: "Note is too short to summarise." } };
  if (note.ai_summary) return { result: { ai_summary: note.ai_summary, cached: true } };

  const system = withGuardrail("You are extracting structured intelligence from a raw sales note written by an industrial B2B sales rep. The note may be a WhatsApp conversation dump, a call summary, or a meeting record. Extract and return in this exact format - four labelled lines only: KEY POINTS: [2 to 3 sentence summary of what was discussed]; REQUIREMENTS: [specific products, quantities, specs mentioned, or 'None stated']; OBJECTIONS: [any price, delivery, spec concerns raised, or 'None raised']; NEXT STEPS: [any commitments or actions agreed, or 'None mentioned']. Use only information in the note. Do not invent details.");
  const userText = `COMPANY: ${note.company_name ?? ""}\nLEAD: ${note.lead_title ?? ""}\nNOTE_TYPE: ${note.note_type ?? ""}\nNOTE_BODY:\n${note.body}`;

  const aiResult = await callGemini({ system, userText, temperature: 0.1, maxOutputTokens: 250 });
  if (aiResult.error) return aiResult;
  const aiSummary = normalizeAiOutputText(aiResult.result.outputText);

  await pool.query("UPDATE notes SET ai_summary = $2 WHERE id = $1", [noteId, aiSummary]);
  return { result: { ai_summary: aiSummary, cached: false } };
}

function serializeEmailThreadContext({ companyName, subject, messages }) {
  const header = `COMPANY: ${companyName ?? "Unknown"}\nTHREAD SUBJECT: ${subject ?? "-"}`;
  const thread = (messages ?? []).slice(0, 20).map((message, index) => {
    const body = cleanEmailThreadText(message.content || message.snippet || "", { truncate: 1800 });
    const attachments = Array.isArray(message.attachment_filenames) && message.attachment_filenames.length
      ? message.attachment_filenames.join(", ")
      : "None";
    return `MESSAGE ${index + 1}
DATE: ${toDate(message.received_at)}
FROM: ${message.sender_name || "-"} <${message.sender_email || "-"}>
SUBJECT: ${message.subject || "-"}
ATTACHMENTS: ${attachments}
BODY: ${body || "-"}`;
  }).join("\n\n");
  return `${header}\n\n${thread}`;
}

export async function summariseEmailThread({ companyName, subject, messages }) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return { error: { code: "THREAD_NOT_FOUND", message: "Thread messages not found" } };
  }

  const fallback = buildDeterministicThreadSummary({ companyName, subject, messages });
  const system = withGuardrail("You are an industrial B2B sales copilot summarising a customer RFQ email thread. Read the original email plus all replies and produce a practical summary for a sales user. Write plain text only, no markdown table, no JSON. Use exactly 5 short sections with these labels: OVERVIEW:, CUSTOMER REQUIREMENT:, FOLLOW-UP HISTORY:, DEADLINES / URGENCY:, SALES TAKEAWAY:. Keep each section concise but specific. Mention any attachments, deadline pressure, reminders, changes in customer ask, and whether the customer is waiting for our quotation or response. If a detail is missing, say 'Not clearly stated' rather than guessing.");
  const aiResult = await callGemini({
    system,
    userText: serializeEmailThreadContext({ companyName, subject, messages }),
    temperature: 0.1,
    maxOutputTokens: 450
  });
  if (aiResult.error) {
    return { result: { summary: fallback }, error: aiResult.error };
  }
  let summary = String(aiResult.result.outputText ?? "").trim();
  if (!isUsableThreadSummary(summary)) {
    const retry = await callGemini({
      system: `${system} Do not stop early. Make sure all 5 required section labels are present.`,
      userText: serializeEmailThreadContext({ companyName, subject, messages }),
      temperature: 0.2,
      maxOutputTokens: 650
    });
    if (!retry.error) {
      summary = String(retry.result.outputText ?? "").trim();
    }
  }
  if (!isUsableThreadSummary(summary)) {
    summary = fallback;
  }
  return { result: { summary } };
}

export async function generateThreadReplyDraft({ companyName, subject, messages, userInstruction }) {
  const ordered = [...(messages || [])]
    .filter((message) => message && (message.content || message.snippet || message.subject))
    .sort((a, b) => new Date(a.received_at || 0).getTime() - new Date(b.received_at || 0).getTime());
  if (!ordered.length) {
    return { error: { code: "THREAD_NOT_FOUND", message: "Thread messages not found" } };
  }
  const latest = ordered[ordered.length - 1];
  const latestBody = cleanEmailThreadText(latest.content || latest.snippet || "", { truncate: 1500 });
  const system = withGuardrail("You are an industrial B2B sales assistant writing a professional email reply for a sales rep. Return plain text email body only, no subject line, no markdown. Keep it concise, clear, and action-oriented. Acknowledge the customer's latest message, answer based on provided instruction, and close with a professional sign-off. Never invent pricing, technical specs, timelines, or commitments not explicitly provided.");
  const userText = `COMPANY: ${companyName ?? "Customer"}\nTHREAD SUBJECT: ${subject ?? "-"}\nLATEST CUSTOMER MESSAGE:\n${latestBody}\n\nUSER INSTRUCTION:\n${String(userInstruction ?? "").trim() || "Send a polite professional follow-up response."}`;
  const aiResult = await callGemini({ system, userText, temperature: 0.2, maxOutputTokens: 320 });
  if (aiResult.error) return aiResult;
  const body = String(aiResult.result.outputText ?? "").trim();
  if (!body) return { error: { code: "AI_UNAVAILABLE", message: "Empty AI response" } };
  return { result: { body } };
}

export async function generateQuotationEmailDraft({ companyName, quotationNumber, subject, userInstruction }) {
  const system = withGuardrail("You are an industrial B2B sales assistant writing a professional quotation email. Return plain text email body only, no markdown. Mention that the quotation is being shared for the referenced requirement, keep it concise and polite, and close professionally.");
  const userText = `COMPANY: ${companyName ?? "Customer"}\nQUOTATION: ${quotationNumber ?? "-"}\nSUBJECT: ${subject ?? "-"}\nUSER INSTRUCTION: ${String(userInstruction ?? "").trim() || "Write a professional quotation sharing email."}`;
  const aiResult = await callGemini({ system, userText, temperature: 0.2, maxOutputTokens: 260 });
  if (aiResult.error) return aiResult;
  const body = String(aiResult.result.outputText ?? "").trim();
  if (!body) return { error: { code: "AI_UNAVAILABLE", message: "Empty AI response" } };
  return { result: { body } };
}

export async function generateQuotationNextBestAction(input) {
  const payload = {
    companyName: input?.companyName ?? "Customer",
    quotationNumber: input?.quotationNumber ?? "-",
    quotationStatus: input?.quotationStatus ?? "-",
    validUntil: toDate(input?.validUntil),
    sentAt: toDate(input?.sentAt),
    totalAmount: input?.totalAmount ?? null,
    revisionNote: input?.revisionNote ?? null,
    approvalComment: input?.approvalComment ?? null,
    customerObjections: input?.customerObjections ?? null,
    internalNegotiationNote: input?.internalNegotiationNote ?? null,
    outgoingEmails: Array.isArray(input?.outgoingEmails) ? input.outgoingEmails.slice(0, 5) : [],
    incomingEmails: Array.isArray(input?.incomingEmails) ? input.incomingEmails.slice(0, 5) : []
  };

  const system = withGuardrail("You are an industrial B2B sales copilot advising a sales rep on a stalled quotation. Return plain text only with exactly 3 lines using these labels: STATUS:, RISKS:, NEXT ACTION:. The NEXT ACTION line must be one very specific action the rep should take now. Use the provided quotation, negotiation, and email context only.");
  const userText = JSON.stringify(payload);
  const aiResult = await callGemini({ system, userText, temperature: 0.2, maxOutputTokens: 220 });

  const fallbackRisk = payload.customerObjections
    ? `Customer objections are logged: ${String(payload.customerObjections).slice(0, 120)}`
    : payload.validUntil !== "-"
      ? `Quotation validity closes on ${payload.validUntil}`
      : "Customer response status is unclear";
  const fallbackAction = payload.customerObjections
    ? "Address the latest customer objections with a revised commercial or technical response today."
    : payload.outgoingEmails.length > 0
      ? "Call the customer contact now and confirm review status of the sent quotation."
      : "Send the quotation email and schedule a follow-up immediately.";
  const fallback = `STATUS: Quotation ${payload.quotationNumber} is currently ${payload.quotationStatus} for ${payload.companyName}.\nRISKS: ${fallbackRisk}.\nNEXT ACTION: ${fallbackAction}`;

  if (aiResult.error) {
    return { result: { guidance: fallback }, error: aiResult.error };
  }

  const guidance = String(aiResult.result.outputText ?? "").trim();
  if (!guidance || !guidance.includes("NEXT ACTION:")) {
    return { result: { guidance: fallback } };
  }
  return { result: { guidance } };
}

export async function generateRfqCompanyAnalysis({ companyName, rows }) {
  const detections = Array.isArray(rows) ? rows : [];
  const total = detections.length;
  const fresh = detections.filter((r) => !/^(re|fw|fwd)\s*:/i.test(String(r.subject ?? "").trim()));
  const followups = Math.max(0, total - fresh.length);
  const urgentRows = detections
    .filter((r) => {
      const hay = `${String(r.subject ?? "").toLowerCase()} ${String(r.snippet ?? "").toLowerCase()} ${(r.detected_reasons || []).join(" ").toLowerCase()}`;
      return hay.includes("deadline") || hay.includes("today") || hay.includes("urgent") || hay.includes("reminder");
    })
    .slice(0, 8)
    .map((r) => ({
      subject: r.subject,
      sender: r.sender_email,
      received_at: r.received_at,
      status: r.status,
      confidence: r.confidence_label
    }));
  const base = {
    company_name: companyName || "Unknown company",
    totals: {
      total_threads: total,
      fresh_rfq_threads: fresh.length,
      followup_threads: followups,
      converted_or_linked: detections.filter((r) => ["converted", "linked"].includes(r.status)).length,
      ignored: detections.filter((r) => r.status === "ignored").length,
      high_confidence: detections.filter((r) => r.confidence_label === "high").length,
      attachment_threads: detections.filter((r) => r.has_attachments).length
    },
    urgency_list: urgentRows
  };
  if (total === 0) return { result: { ...base, analysis: "No RFQ thread data available for this company yet." } };

  const system = withGuardrail("You are an AI sales operations analyst. Analyze RFQ email inbox patterns for one customer company and produce concise actionable output. Return plain text only with these sections and labels exactly: OVERVIEW:, URGENCY WATCHLIST:, RFQ VS FOLLOW-UP:, CONVERSION SIGNALS:, NEXT ACTIONS:. Mention concrete dates/subjects where useful. Keep practical and no fluff.");
  const userText = JSON.stringify(base);
  const aiResult = await callGemini({ system, userText, temperature: 0.2, maxOutputTokens: 420 });
  if (aiResult.error) {
    return {
      result: {
        ...base,
        analysis: `OVERVIEW: ${base.company_name} has ${base.totals.total_threads} tracked threads.\n\nURGENCY WATCHLIST: ${urgentRows.length ? urgentRows.map((r) => `${r.subject} (${toDate(r.received_at)})`).join("; ") : "No explicit urgency phrases found."}\n\nRFQ VS FOLLOW-UP: Fresh RFQ threads ${base.totals.fresh_rfq_threads}, follow-up/reply threads ${base.totals.followup_threads}.\n\nCONVERSION SIGNALS: Converted/linked ${base.totals.converted_or_linked}, high-confidence ${base.totals.high_confidence}, ignored ${base.totals.ignored}.\n\nNEXT ACTIONS: Prioritize urgent reminders first, then convert high-confidence fresh RFQs with attachments.`
      },
      error: aiResult.error
    };
  }
  return { result: { ...base, analysis: String(aiResult.result.outputText ?? "").trim() } };
}

export async function generateVendorInsights({ vendor }) {
  const companyName = String(vendor?.vendor_name ?? vendor?.display_name ?? "Vendor").trim();
  const otherDetails = cleanVendorOtherDetails(String(vendor?.notes ?? "").trim());
  const website = String(vendor?.website ?? "").trim();
  const websiteSnapshot = website ? await fetchWebsiteSnapshot(website) : { ok: false, reason: "No website provided", text: "" };
  const intelligence = buildValidatedVendorIntelligence({
    vendor,
    websiteSnapshot,
    otherDetails
  });
  const insights = buildVendorInsightsFromIntelligence({
    vendor: { ...vendor, vendor_name: companyName },
    website,
    websiteSnapshot,
    intelligence
  });
  const aiProductTypes = intelligence.productTypes;
  const aiBrands = intelligence.brands;
  const aiServices = intelligence.services;

  return {
    result: {
      insights,
      ai_product_types: aiProductTypes,
      ai_brands: aiBrands,
      ai_services: aiServices,
      source: websiteSnapshot.ok ? "other_details+website" : "other_details_only",
      website_fetch_status: websiteSnapshot.ok ? "fetched" : websiteSnapshot.reason
    }
  };
}

function isUsableThreadSummary(text) {
  const value = String(text ?? "").trim();
  if (value.length < 160) return false;
  const labels = [
    "OVERVIEW:",
    "CUSTOMER REQUIREMENT:",
    "FOLLOW-UP HISTORY:",
    "DEADLINES / URGENCY:",
    "SALES TAKEAWAY:"
  ];
  return labels.every((label) => value.includes(label));
}

function buildDeterministicThreadSummary({ companyName, subject, messages }) {
  const ordered = [...(messages || [])]
    .filter((message) => message && (message.content || message.snippet || message.subject))
    .sort((a, b) => new Date(a.received_at || 0).getTime() - new Date(b.received_at || 0).getTime());
  const first = ordered[0] ?? {};
  const last = ordered[ordered.length - 1] ?? {};
  const attachmentNames = Array.from(new Set(ordered.flatMap((message) => message.attachment_filenames || [])));
  const cleanedBodies = ordered.map((message) => cleanEmailThreadText(message.content || message.snippet || ""));
  const bodies = cleanedBodies.map((body) => body.toLowerCase()).join(" ");
  const deadlineSignals = [];
  if (/\btoday\b/.test(bodies)) deadlineSignals.push("customer mentioned today as a response target");
  if (/\btomorrow\b/.test(bodies)) deadlineSignals.push("customer mentioned tomorrow as a response target");
  if (/\bbefore eod\b/.test(bodies)) deadlineSignals.push("customer asked for response before EOD");
  const deadlineText = cleanedBodies
    .filter((body) => /\b(today|tomorrow|submit|quote|before|deadline|last date|due date|eod)\b/i.test(body))
    .join(" ");
  const explicitTimes = deadlineText.match(/\b\d{1,2}:\d{2}\s?(am|pm)?\b/gi) ?? [];
  if (explicitTimes.length) {
    deadlineSignals.push(`time references found in deadline context: ${Array.from(new Set(explicitTimes)).slice(0, 3).join(", ")}`);
  }
  const waitingSignals = /\bawaiting reply\b|\bkind reminder\b|\bsubmit your quotation\b|\bsubmit an offer\b|\bwaiting for your\b/.test(bodies);
  const latestSnippet = cleanEmailThreadText(last.content || last.snippet || "", { truncate: 260 });

  return [
    `OVERVIEW: This thread is from ${companyName || "the customer"} regarding "${subject || first.subject || "-"}". The visible conversation currently includes ${ordered.length} email(s), starting on ${toDate(first.received_at)} and latest on ${toDate(last.received_at)}.`,
    `CUSTOMER REQUIREMENT: The customer appears to be requesting a quotation or offer for the items referenced in the thread. Attachments seen in this thread: ${attachmentNames.length ? attachmentNames.join(", ") : "No attachment names available"}.`,
    `FOLLOW-UP HISTORY: The thread begins with the original request and later replies continue the same requirement discussion. Latest visible customer message summary: ${latestSnippet || "Not clearly stated"}.`,
    `DEADLINES / URGENCY: ${deadlineSignals.length ? deadlineSignals.join("; ") : "No explicit deadline phrase was clearly captured from the visible messages."}${waitingSignals ? " The tone of the replies suggests the customer is actively waiting for our response." : ""}`,
    `SALES TAKEAWAY: Review the full thread and attachment, confirm the exact items and quantities, and respond with the quotation if still pending. ${waitingSignals ? "This thread should be treated as active follow-up." : "Use the latest reply to decide the next commercial action."}`
  ].join("\n\n");
}
