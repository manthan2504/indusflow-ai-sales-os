import { pool } from "../config/database.js";

const MODEL = "gemini-2.5-flash";
const MAX_GEMINI_CANDIDATES = 20;
const MAX_STORED_RECOMMENDATIONS = 12;
const VENDOR_SCORE_EMPTY_PENALTY = 10;
const WEBSITE_LINE_MAX = 100;
const MIN_RECOMMENDATION_SCORE = 55;

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "if", "in", "into", "is", "it", "of", "on", "or", "that", "the", "their",
  "this", "to", "with", "your", "our", "we", "you", "will", "can", "not", "no", "yet", "than", "per", "via", "use", "used", "using", "have",
  "has", "had", "was", "were", "shall", "should", "would", "could", "may", "might", "about", "after", "before", "below", "above", "under",
  "over", "more", "less", "very", "into", "onto", "there", "here", "also", "only", "same", "such", "any", "all", "each", "other", "details",
  "detail", "item", "items", "quote", "quotation", "rfq", "requirement", "requirements", "required", "supply", "sourcing", "industrial"
]);

const GENERIC_SITE_LINE_PATTERNS = [
  /watch inquiry/i,
  /comparison/i,
  /contact and support/i,
  /career/i,
  /creating tomorrow/i,
  /products solutions and services/i,
  /international en/i,
  /home$/i,
  /\b(?:australia|austria|belgium|brazil|china|denmark|france|germany|india|italy|japan|mexico|netherlands|poland|singapore|south korea|spain|sweden|switzerland|turkey|usa|united kingdom)\b.*\b(?:en|de|fr|it|ja|es|pt|nl|ko|zh)\b/i
];

function normalizeText(value) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/[_/\\|]+/g, " ")
    .replace(/(^|[^\d])-(?=[^\d]|$)/g, "$1 ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[^\p{L}\p{N}\s.-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isUsefulWebsiteLine(value) {
  const line = normalizeText(value);
  if (!line) return false;
  if (line.length < 4 || line.length > WEBSITE_LINE_MAX) return false;
  if (GENERIC_SITE_LINE_PATTERNS.some((pattern) => pattern.test(line))) return false;
  const tokenCount = tokenize(line).length;
  return tokenCount >= 1 && tokenCount <= 12;
}

function tokenize(value) {
  return normalizeText(value)
    .toLowerCase()
    .split(/[\s,;:()[\]{}]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

function uniqueStrings(values, limit = 12) {
  const result = [];
  const seen = new Set();
  for (const raw of values ?? []) {
    const value = normalizeText(raw);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
    if (result.length >= limit) break;
  }
  return result;
}

function safeJsonParse(value, fallback) {
  if (value == null) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function splitStoredVendorValues(value) {
  return String(value ?? "")
    .split(/\r?\n|[,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getGeminiApiKey() {
  const key = process.env.GEMINI_API_KEY;
  return key && key.trim() ? key.trim() : null;
}

function getTextFromGeminiResponse(response) {
  const parts = response?.candidates?.[0]?.content?.parts ?? [];
  return parts.filter((part) => typeof part?.text === "string").map((part) => part.text).join("\n").trim();
}

function withGuardrail(systemPrompt) {
  return `${systemPrompt} Use only the information supplied below. Do not invent capabilities, quantities, products, certifications, or locations not explicitly present.`;
}

async function callGemini({ system, userText, temperature = 0.1, maxOutputTokens = 1800 }) {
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
        generationConfig: {
          temperature,
          maxOutputTokens,
          responseMimeType: "application/json"
        }
      })
    });
  } catch {
    return { error: { code: "AI_UNAVAILABLE", message: "AI service unavailable" } };
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      error: {
        code: "AI_UNAVAILABLE",
        message: json?.error?.message || "AI service unavailable"
      }
    };
  }

  const outputText = getTextFromGeminiResponse(json);
  if (!outputText) return { error: { code: "AI_UNAVAILABLE", message: "Empty AI response" } };
  return { result: { outputText } };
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

function extractWebsiteSignals(rawHtml) {
  const html = String(rawHtml ?? "");
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const metaDescription = (html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const headings = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((match) => stripHtmlForAi(match[1]))
    .filter(isUsefulWebsiteLine)
    .slice(0, 25);
  const listItems = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
    .map((match) => stripHtmlForAi(match[1]))
    .filter(isUsefulWebsiteLine)
    .slice(0, 40);
  return { title, metaDescription, headings, listItems };
}

function uniqueNormalizedLines(lines, limit = 20) {
  const seen = new Set();
  const result = [];
  for (const raw of lines ?? []) {
    const value = normalizeText(raw);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
    if (result.length >= limit) break;
  }
  return result;
}

function pickWebsiteSentences(text, pattern, limit = 5) {
  const sentences = String(text ?? "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => normalizeText(part))
    .filter(Boolean);
  return uniqueNormalizedLines(sentences.filter((sentence) => pattern.test(sentence)).slice(0, limit), limit);
}

function extractVendorWebsiteProfile(snapshot) {
  const text = String(snapshot?.text ?? "");
  const signals = snapshot?.signals ?? {};
  const productItems = (signals.listItems ?? []).filter((item) =>
    /(fitting|fittings|pipe|piping|tubing|flange|coupling|joint|saddle|electrofusion|polyethylene|hdpe|pe100|pe 100|valve|pump|sensor|transmitter|analyzer|gauge|motor|drive|panel|plc|hmi|scada|servo|compressor|conveyor|bearing)/i.test(item)
  );
  const expertiseItems = (signals.listItems ?? []).filter((item) =>
    /(process|assembly|inspection|packaging|converting|cutting|welding|forming|casting|machining|electrical|integration|pipeline|plastic welding|instrumentation|flow control)/i.test(item)
  );
  return {
    title: signals.title || null,
    metaDescription: signals.metaDescription || null,
    headings: uniqueNormalizedLines(signals.headings ?? [], 20),
    productItems: uniqueNormalizedLines(productItems, 20),
    expertiseItems: uniqueNormalizedLines(expertiseItems, 20),
    serviceSentences: pickWebsiteSentences(text, /(service|support|integration|installation|commissioning|maintenance|project|solution)/i, 6),
    aboutSentences: pickWebsiteSentences(text, /(manufacturer|supplier|distributor|automation|engineering|industrial|process|machine|equipment)/i, 6)
  };
}

async function fetchWebsiteSnapshot(url) {
  const target = String(url ?? "").trim();
  if (!target || !/^https?:\/\//i.test(target)) {
    return { ok: false, reason: target ? "Invalid website URL" : "No website provided", text: "", signals: {} };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(target, { method: "GET", signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, reason: `Website returned ${res.status}`, text: "", signals: {} };
    const html = await res.text();
    const text = stripHtmlForAi(html).slice(0, 18000);
    if (!text) return { ok: false, reason: "Website content was empty", text: "", signals: {} };
    return { ok: true, reason: null, text, signals: extractWebsiteSignals(html) };
  } catch {
    return { ok: false, reason: "Website could not be fetched right now", text: "", signals: {} };
  }
}

function buildKeywordListFromRequirement(requirements) {
  return uniqueStrings([
    ...(requirements?.products ?? []),
    ...(requirements?.category ?? []),
    ...(requirements?.process ?? []),
    ...(requirements?.machine_type ?? []),
    ...(requirements?.materials ?? []),
    ...(requirements?.technical_keywords ?? [])
  ], 30);
}

function parseRfqItemsFromScope(scopeDescription) {
  const text = String(scopeDescription ?? "");
  if (!text.includes("RFQ Items:")) return [];
  return text
    .split("RFQ Items:")[1]
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^\d+\.\s*/, ""))
    .slice(0, 40);
}

function buildStrongRequirementPhrases(rfqContext, requirementsDetected) {
  const text = normalizeText([
    rfqContext.title,
    rfqContext.scope_description,
    ...(rfqContext.parsed_items ?? [])
  ].join(" "));
  const phrases = [];
  const candidates = [
    "pump",
    "self priming pump",
    "self priming",
    "monoblock pump",
    "monoblock",
    "kirloskar",
    "damor",
    "jalraaj",
    "dew point",
    "dew point sensor",
    "sensor",
    "moisture sensor",
    "humidity sensor",
    "transmitter",
    "instrumentation",
    "pressure transmitter",
    "temperature transmitter",
    "gas analyzer",
    "level transmitter",
    "flow meter",
    "proximity sensor",
    "photoelectric sensor",
    "veridri"
  ];
  for (const phrase of candidates) {
    if (text.toLowerCase().includes(phrase)) phrases.push(phrase);
  }
  return uniqueStrings([
    ...phrases,
    ...(requirementsDetected?.products ?? []).filter((value) => value.split(/\s+/).length >= 2)
  ], 10);
}

function buildSpecificRequirementTerms(rfqContext, requirementsDetected) {
  const text = normalizeText([
    rfqContext?.title,
    rfqContext?.scope_description,
    ...(rfqContext?.parsed_items ?? []),
    ...(requirementsDetected?.products ?? []),
    ...(requirementsDetected?.technical_keywords ?? [])
  ].join(" ")).toLowerCase();
  const terms = new Set();
  const candidates = [
    "dew point",
    "veridri",
    "moisture",
    "humidity",
    "ge",
    "2 wire",
    "online dew point transmitter",
    "self priming",
    "monoblock",
    "single phase",
    "pure copper",
    "kirloskar",
    "damor",
    "jalraaj",
    "mini 58c",
    "ultra max",
    "1.5hp",
    "1 hp"
  ];
  for (const candidate of candidates) {
    if (text.includes(candidate)) terms.add(candidate);
  }
  return Array.from(terms);
}

function buildDomainConcepts(strongPhrases, rfqContext, requirementsDetected) {
  const concepts = new Set();
  const rfqText = normalizeText([
    rfqContext?.title,
    rfqContext?.scope_description,
    ...(rfqContext?.parsed_items ?? []),
    ...(requirementsDetected?.products ?? []),
    ...(requirementsDetected?.technical_keywords ?? [])
  ].join(" ")).toLowerCase();
  for (const phrase of strongPhrases) {
    const value = phrase.toLowerCase();
    if (value.includes("pump") || value.includes("monoblock") || value.includes("self priming")) {
      ["pump", "monoblock", "self priming", "centrifugal", "water pump", "impeller"].forEach((item) => concepts.add(item));
    }
    if (value.includes("kirloskar") || value.includes("damor") || value.includes("jalraaj")) {
      ["pump", "monoblock", "self priming", "centrifugal", "water pump"].forEach((item) => concepts.add(item));
    }
    if (value.includes("dew point") || value.includes("veridri")) {
      ["dew point", "moisture", "humidity", "compressed air", "dryer", "transmitter"].forEach((item) => concepts.add(item));
    }
    if (value.includes("sensor")) {
      ["sensor", "transmitter", "instrument", "instrumentation", "measurement", "monitoring"].forEach((item) => concepts.add(item));
    }
    if (value.includes("transmitter")) {
      ["transmitter", "sensor", "instrument", "instrumentation", "measurement"].forEach((item) => concepts.add(item));
    }
    if (value.includes("pressure")) ["pressure", "transmitter", "gauge"].forEach((item) => concepts.add(item));
    if (value.includes("temperature")) ["temperature", "rtd", "thermocouple", "transmitter"].forEach((item) => concepts.add(item));
    if (value.includes("gas analyzer")) ["gas analyzer", "analyzer", "instrumentation"].forEach((item) => concepts.add(item));
  }
  if (rfqText.includes("sensor")) {
    ["sensor", "transmitter", "instrument", "instrumentation", "measurement", "monitoring"].forEach((item) => concepts.add(item));
  }
  if (rfqText.includes("transmitter")) {
    ["transmitter", "sensor", "instrument", "instrumentation", "measurement"].forEach((item) => concepts.add(item));
  }
  if (rfqText.includes("pump") || rfqText.includes("monoblock") || rfqText.includes("self priming")) {
    ["pump", "monoblock", "self priming", "centrifugal", "water pump", "impeller"].forEach((item) => concepts.add(item));
  }
  return Array.from(concepts);
}

function buildCategoryGateTerms(rfqContext, requirementsDetected) {
  const text = normalizeText([
    rfqContext?.title,
    rfqContext?.scope_description,
    ...(rfqContext?.parsed_items ?? []),
    ...(requirementsDetected?.products ?? []),
    ...(requirementsDetected?.category ?? []),
    ...(requirementsDetected?.technical_keywords ?? [])
  ].join(" ")).toLowerCase();
  const terms = new Set();
  if (/(fitting|fittings|saddle|spigot|electrofusion|polyethylene|pe 100|pe100|hdpe|pipe|piping|tubing|flange|coupling|joint|plastic welding|welding)/i.test(text)) {
    [
      "fitting", "fittings", "saddle", "spigot", "electrofusion", "polyethylene", "pe100", "pe 100",
      "hdpe", "pipe", "piping", "tubing", "flange", "coupling", "joint", "plastic welding", "valve"
    ].forEach((item) => terms.add(item));
  }
  if (/(sensor|transmitter|instrument|instrumentation|analyzer|gauge|rtd|thermocouple|measurement)/i.test(text)) {
    [
      "sensor", "transmitter", "instrument", "instrumentation", "analyzer", "gauge",
      "rtd", "thermocouple", "measurement", "monitoring"
    ].forEach((item) => terms.add(item));
  }
  if (/(motor|drive|servo|plc|hmi|scada|panel|automation)/i.test(text)) {
    [
      "motor", "drive", "servo", "plc", "hmi", "scada", "panel", "automation"
    ].forEach((item) => terms.add(item));
  }
  if (/(pump|pumps|monoblock|self priming|centrifugal|impeller|water pump)/i.test(text)) {
    [
      "pump", "pumps", "monoblock", "self priming", "centrifugal", "impeller", "water pump"
    ].forEach((item) => terms.add(item));
  }
  return Array.from(terms);
}

function countPhraseMatches(text, phrases) {
  const hay = normalizeText(text).toLowerCase();
  return phrases.filter((phrase) => hay.includes(String(phrase).toLowerCase())).length;
}

function computeFamilyScoresFromText(values) {
  const scores = {
    sensor_instrument: 0,
    piping_valves: 0,
    pump_rotating: 0,
    automation_controls: 0,
    cooling_thermal: 0,
    lifting_hydraulic: 0
  };
  for (const [index, raw] of (values ?? []).entries()) {
    const text = normalizeText(raw).toLowerCase();
    if (!text) continue;
    const weight = index < 4 ? 3 : index < 8 ? 2 : 1;
    if (/(sensor|transmitter|analyzer|gauge|instrument|instrumentation|measurement|dew point|humidity|moisture|rtd|thermocouple)/i.test(text)) {
      scores.sensor_instrument += weight;
    }
    if (/(pipe|piping|tubing|fitting|fittings|valve|flange|coupling|joint|saddle|electrofusion|hdpe|pe100)/i.test(text)) {
      scores.piping_valves += weight;
    }
    if (/(pump|monoblock|self priming|centrifugal|impeller|water pump)/i.test(text)) {
      scores.pump_rotating += weight;
    }
    if (/(plc|hmi|scada|servo|drive|panel|automation|vfd|controller)/i.test(text)) {
      scores.automation_controls += weight;
    }
    if (/(chiller|cooling|heat pump|refrigeration)/i.test(text)) {
      scores.cooling_thermal += weight;
    }
    if (/(jack|hydraulic|lifting)/i.test(text)) {
      scores.lifting_hydraulic += weight;
    }
  }
  return scores;
}

function detectRfqFamilies(rfqContext, requirementsDetected) {
  const text = normalizeText([
    rfqContext?.title,
    rfqContext?.scope_description,
    ...(rfqContext?.parsed_items ?? []),
    ...(requirementsDetected?.products ?? []),
    ...(requirementsDetected?.technical_keywords ?? [])
  ].join(" ")).toLowerCase();
  const families = new Set();
  if (/(sensor|transmitter|analyzer|gauge|instrument|instrumentation|dew point|humidity|moisture|measurement)/i.test(text)) {
    families.add("sensor_instrument");
  }
  if (/(pipe|piping|tubing|fitting|fittings|valve|flange|coupling|joint|saddle|electrofusion|hdpe|pe100)/i.test(text)) {
    families.add("piping_valves");
  }
  if (/(pump|monoblock|self priming|centrifugal|impeller|water pump)/i.test(text)) {
    families.add("pump_rotating");
  }
  if (/(plc|hmi|scada|servo|drive|panel|automation|vfd|controller)/i.test(text)) {
    families.add("automation_controls");
  }
  if (/(chiller|cooling|heat pump|refrigeration)/i.test(text)) {
    families.add("cooling_thermal");
  }
  if (/(jack|hydraulic|lifting)/i.test(text)) {
    families.add("lifting_hydraulic");
  }
  return families;
}

function filterRelevantVendorLines(vendor, requirementsDetected, strongPhrases) {
  const targetTokens = new Set(buildKeywordListFromRequirement(requirementsDetected).flatMap((item) => tokenize(item)));
  const targetPhrases = strongPhrases.map((value) => value.toLowerCase());
  const candidates = [
    ...(vendor.website_profile?.productItems ?? []),
    ...(vendor.website_profile?.expertiseItems ?? []),
    ...(vendor.website_profile?.serviceSentences ?? []),
    ...(vendor.brands_dealt_in ? vendor.brands_dealt_in.split(/,|\n|\|/g) : [])
  ];
  return uniqueStrings(candidates.filter((line) => {
    const normalized = normalizeText(line);
    if (!normalized || normalized.length > WEBSITE_LINE_MAX) return false;
    const tokens = tokenize(normalized);
    const hasPhrase = targetPhrases.some((phrase) => normalized.toLowerCase().includes(phrase));
    const hasToken = tokens.some((token) => targetTokens.has(token));
    return hasPhrase || hasToken;
  }), 8);
}

function locationTokens(value) {
  return tokenize(value).filter((token) => token.length >= 4);
}

function countOverlap(leftTokens, rightTokens) {
  const left = new Set(leftTokens);
  const right = new Set(rightTokens);
  let hits = 0;
  for (const token of left) {
    if (right.has(token)) hits += 1;
  }
  return hits;
}

function computeConfidence(score) {
  if (score >= 80) return "high";
  if (score >= 55) return "medium";
  return "low";
}

function sourceUsedForVendor(vendor) {
  if (vendor.website_profile) {
    return vendor.other_details ? "website_and_other_details" : "website_only";
  }
  if (vendor.other_details) {
    return "other_details_only";
  }
  return "basic_vendor_data";
}

function deterministicReasons({ vendor, overlapCount, locationHit, coverageCount, strongPhraseMatches, domainConceptMatches }) {
  const reasons = [];
  if (strongPhraseMatches > 0) reasons.push(`Direct match on ${strongPhraseMatches} specific requirement phrase${strongPhraseMatches > 1 ? "s" : ""}`);
  if (domainConceptMatches > 0) reasons.push(`Vendor context aligns with ${domainConceptMatches} domain-specific requirement concept${domainConceptMatches > 1 ? "s" : ""}`);
  if (overlapCount > 0) reasons.push(`${overlapCount} requirement keyword${overlapCount > 1 ? "s" : ""} overlap with vendor profile`);
  if (coverageCount > 0) reasons.push(`Vendor context matches ${coverageCount} requirement signal group${coverageCount > 1 ? "s" : ""}`);
  if (vendor.website_profile) reasons.push("Website capability signals reviewed");
  else if (vendor.website) reasons.push("Website listed but live analysis was incomplete");
  if (vendor.other_details) reasons.push("Other Details contributed to the match");
  if (locationHit) reasons.push("Location or delivery region appears aligned");
  if (!reasons.length) reasons.push("Basic vendor data shows limited but relevant overlap");
  return uniqueStrings(reasons, 5);
}

function deterministicMissingInfo({ vendor }) {
  const missing = [];
  if (!vendor.website_profile && vendor.website) missing.push("Website analysis may be incomplete");
  if (!vendor.website) missing.push("No website available");
  if (!vendor.other_details) missing.push("Other Details are empty");
  if (!vendor.primary_offer_text) missing.push("Products or service capabilities are not clearly documented");
  return uniqueStrings(missing, 5);
}

function deterministicRiskFlags({ vendor, overlapCount, dataRichnessScore }) {
  const flags = [];
  if (dataRichnessScore <= 1) flags.push("Vendor profile has sparse capability data");
  if (vendor.website && !vendor.website_profile) flags.push("Website could not be analyzed live");
  if (overlapCount === 0) flags.push("No direct product keyword overlap found");
  return uniqueStrings(flags, 4);
}

function recommendedProductsFromVendor(vendor, fallbackKeywords) {
  return uniqueStrings([
    ...(vendor.relevant_vendor_lines ?? []),
    ...(vendor.brands_dealt_in ? vendor.brands_dealt_in.split(/,|\n|\|/g) : [])
  ], 8);
}

function buildDeterministicRecommendation({ rfqContext, rfqSummary, requirementsDetected, rfqKeywords, vendor, strongPhrases, specificTerms, domainConcepts, categoryGateTerms }) {
  const vendorSearchText = [
    vendor.vendor_name,
    vendor.display_name,
    vendor.other_details,
    vendor.brands_dealt_in,
    vendor.billing_address,
    vendor.shipping_address,
    vendor.contacts_summary,
    vendor.website,
    vendor.website_profile?.title,
    vendor.website_profile?.metaDescription,
    ...(vendor.website_profile?.headings ?? []),
    ...(vendor.website_profile?.productItems ?? []),
    ...(vendor.website_profile?.expertiseItems ?? []),
    ...(vendor.website_profile?.serviceSentences ?? []),
    ...(vendor.website_profile?.aboutSentences ?? [])
  ].join(" ");
  const vendorTokens = tokenize(vendorSearchText);
  const overlapCount = countOverlap(rfqKeywords, vendorTokens);
  const strongPhraseMatches = countPhraseMatches(vendorSearchText, strongPhrases);
  const specificTermMatches = countPhraseMatches(vendorSearchText, specificTerms);
  const domainConceptMatches = countPhraseMatches(vendorSearchText, domainConcepts);
  const categoryGateMatches = countPhraseMatches(vendorSearchText, categoryGateTerms);
  const websiteSearchText = [
    vendor.website_profile?.title,
    vendor.website_profile?.metaDescription,
    ...(vendor.website_profile?.headings ?? []),
    ...(vendor.website_profile?.productItems ?? []),
    ...(vendor.website_profile?.expertiseItems ?? []),
    ...(vendor.website_profile?.serviceSentences ?? []),
    ...(vendor.website_profile?.aboutSentences ?? [])
  ].join(" ");
  const websiteCategoryGateMatches = countPhraseMatches(websiteSearchText, categoryGateTerms);
  const websiteSpecificTermMatches = countPhraseMatches(websiteSearchText, specificTerms);
  const websiteDomainConceptMatches = countPhraseMatches(websiteSearchText, domainConcepts);
  const rfqFamilies = detectRfqFamilies(rfqContext, requirementsDetected);
  const specializedInstrumentTerms = specificTerms.filter((term) => /dew point|veridri|moisture|humidity|online dew point transmitter/i.test(term));
  const hasSpecializedInstrumentNeed = rfqFamilies.has("sensor_instrument") && specializedInstrumentTerms.length > 0;
  const vendorFamilyScores = computeFamilyScoresFromText([
    ...(vendor.website_profile?.productItems ?? []),
    ...(vendor.website_profile?.expertiseItems ?? []),
    ...(vendor.website_profile?.aboutSentences ?? [])
  ]);

  const coverageGroups = [
    requirementsDetected?.products ?? [],
    requirementsDetected?.category ?? [],
    requirementsDetected?.process ?? [],
    requirementsDetected?.machine_type ?? [],
    requirementsDetected?.materials ?? [],
    requirementsDetected?.technical_keywords ?? []
  ];
  const coverageCount = coverageGroups.filter((group) => countOverlap(tokenize(group.join(" ")), vendorTokens) > 0).length;

  const rfqLocationTokens = locationTokens(vendor.rfq_delivery_location ?? "");
  const vendorLocationTokens = locationTokens(`${vendor.billing_address ?? ""} ${vendor.shipping_address ?? ""}`);
  const locationHit = rfqLocationTokens.length > 0 && countOverlap(rfqLocationTokens, vendorLocationTokens) > 0;
  const dataRichnessScore =
    Number(Boolean(vendor.other_details)) +
    Number(Boolean(vendor.website_profile)) +
    Number(Boolean(vendor.contacts_summary)) +
    Number(Boolean(vendor.brands_dealt_in));

  let score = 20;
  score += Math.min(40, overlapCount * 8);
  score += Math.min(24, coverageCount * 6);
  score += Math.min(24, strongPhraseMatches * 12);
  score += Math.min(18, specificTermMatches * 9);
  score += Math.min(15, domainConceptMatches * 5);
  score += Math.min(12, categoryGateMatches * 3);
  score += Math.min(16, websiteCategoryGateMatches * 4);
  score += Math.min(10, websiteDomainConceptMatches * 5);
  if (locationHit) score += 6;
  if (vendor.other_details && !vendor.website_profile) score += 10;
  else if (vendor.other_details) score += 4;
  if (vendor.website_profile) score += 12;
  else if (!vendor.website && vendor.other_details) score += 4;
  if (!vendor.other_details && !vendor.website_profile) score -= VENDOR_SCORE_EMPTY_PENALTY;
  if (strongPhrases.length > 0 && strongPhraseMatches === 0 && domainConceptMatches === 0) {
    score -= 12;
  }
  if (strongPhrases.length > 0 && strongPhraseMatches === 0 && domainConceptMatches > 0) {
    score -= 2;
  }
  if (specificTerms.length > 0 && specificTermMatches === 0) {
    score -= 22;
  }
  if (vendor.website_profile && categoryGateTerms.length > 0 && websiteCategoryGateMatches === 0) {
    score -= 30;
  }
  if (vendor.website_profile && specificTerms.length > 0 && websiteSpecificTermMatches === 0) {
    score -= 18;
  }
  if (vendor.website_profile && domainConcepts.length > 0 && websiteDomainConceptMatches === 0) {
    score -= 10;
  }
  if (categoryGateTerms.length > 0 && categoryGateMatches === 0) {
    score = 0;
  }
  if (
    categoryGateTerms.includes("pump")
    && specificTerms.length > 0
    && specificTermMatches === 0
    && websiteSpecificTermMatches === 0
    && !/\b(centrifugal pump|self priming pump|monoblock pump|water pump|submersible pump|pump set)\b/i.test(websiteSearchText)
  ) {
    score = Math.min(score, 45);
  }
  if (/\bheat pump\b/i.test(websiteSearchText) && !/\b(self priming|monoblock|centrifugal pump|water pump|pump set)\b/i.test(websiteSearchText)) {
    score = Math.min(score, 35);
  }
  if (
    rfqFamilies.has("sensor_instrument")
    && vendorFamilyScores.piping_valves >= 6
    && vendorFamilyScores.sensor_instrument <= 3
    && specificTermMatches === 0
  ) {
    score = Math.min(score, 28);
  }
  if (
    hasSpecializedInstrumentNeed
    && countPhraseMatches(websiteSearchText, specializedInstrumentTerms) === 0
  ) {
    score = Math.min(score, 24);
  }
  if (
    rfqFamilies.has("sensor_instrument")
    && vendorFamilyScores.automation_controls >= 6
    && vendorFamilyScores.sensor_instrument <= 3
    && specificTermMatches === 0
  ) {
    score = Math.min(score, 42);
  }
  if (
    rfqFamilies.has("pump_rotating")
    && vendorFamilyScores.cooling_thermal >= 5
    && vendorFamilyScores.pump_rotating <= 2
    && specificTermMatches === 0
  ) {
    score = Math.min(score, 35);
  }
  if (
    hasSpecializedInstrumentNeed
    && countPhraseMatches(websiteSearchText, specializedInstrumentTerms) === 0
    && !/\b(moisture|humidity|dew point|process instrumentation|instrumentation|dew point transmitter)\b/i.test(websiteSearchText)
  ) {
    score = Math.min(score, 18);
  }
  score = Math.max(0, Math.min(100, score));

  vendor.relevant_vendor_lines = filterRelevantVendorLines(vendor, requirementsDetected, strongPhrases);
  return {
    vendor_id: vendor.id,
    vendor_name: vendor.display_name || vendor.vendor_name,
    score,
    confidence_label: computeConfidence(score),
    match_reasons: deterministicReasons({ vendor, overlapCount, locationHit, coverageCount, strongPhraseMatches, domainConceptMatches }),
    missing_info: deterministicMissingInfo({ vendor }),
    recommended_products: recommendedProductsFromVendor(vendor, buildKeywordListFromRequirement(requirementsDetected).slice(0, 4)),
    risk_flags: deterministicRiskFlags({ vendor, overlapCount, dataRichnessScore }),
    ai_summary: categoryGateTerms.length > 0 && categoryGateMatches === 0
      ? `${vendor.display_name || vendor.vendor_name} does not show concrete evidence for the RFQ's product family, so it is not considered a valid recommendation.`
      : `${vendor.display_name || vendor.vendor_name} shows ${overlapCount > 0 ? "relevant" : "limited"} keyword overlap for ${rfqSummary.toLowerCase()}. ${vendor.other_details ? "Manual Other Details added useful capability context." : "Manual capability notes are limited."}${vendor.website && !vendor.website_profile ? " Website exists but live analysis was incomplete." : ""}`,
    source_used: sourceUsedForVendor(vendor),
    rfq_summary: rfqSummary,
    requirements_detected: requirementsDetected,
    generation_method: "deterministic",
    category_gate_matches: categoryGateMatches
  };
}

function sanitizeArray(value, limit = 6) {
  if (!Array.isArray(value)) return [];
  return uniqueStrings(value, limit);
}

function sanitizeRecommendationFromAi(candidate, aiRecommendation, deterministicFallback) {
  const rawScore = Number(aiRecommendation?.score);
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : deterministicFallback.score;
  const confidence = ["high", "medium", "low"].includes(String(aiRecommendation?.confidence_label ?? "").toLowerCase())
    ? String(aiRecommendation.confidence_label).toLowerCase()
    : computeConfidence(score);
  const sourceUsed = ["website_and_other_details", "website_only", "other_details_only", "basic_vendor_data"].includes(String(aiRecommendation?.source_used ?? ""))
    ? String(aiRecommendation.source_used)
    : deterministicFallback.source_used;
  return {
    vendor_id: candidate.id,
    vendor_name: candidate.display_name || candidate.vendor_name,
    score,
    confidence_label: confidence,
    match_reasons: sanitizeArray(aiRecommendation?.match_reasons, 6).length ? sanitizeArray(aiRecommendation?.match_reasons, 6) : deterministicFallback.match_reasons,
    missing_info: sanitizeArray(aiRecommendation?.missing_info, 6),
    recommended_products: sanitizeArray(aiRecommendation?.recommended_products, 8).filter((item) => tokenize(item).length >= 2),
    risk_flags: sanitizeArray(aiRecommendation?.risk_flags, 5),
    ai_summary: normalizeText(aiRecommendation?.ai_summary) || deterministicFallback.ai_summary,
    source_used: sourceUsed,
    rfq_summary: deterministicFallback.rfq_summary,
    requirements_detected: deterministicFallback.requirements_detected,
    generation_method: "gemini"
  };
}

function createFallbackRequirementsFromRfq(rfqContext) {
  const tokenPool = tokenize([
    rfqContext.title,
    rfqContext.scope_description,
    rfqContext.lead_title,
    rfqContext.lead_description,
    rfqContext.company_name,
    rfqContext.customer_name,
    rfqContext.email_snippet,
    ...(rfqContext.attachment_names ?? []),
    ...(rfqContext.parsed_items ?? [])
  ].join(" "));
  const keywords = uniqueStrings(tokenPool, 20);
  const products = uniqueStrings(rfqContext.parsed_items.flatMap((item) => tokenize(item)).slice(0, 10), 10);
  const quantityMatches = Array.from(new Set(String(rfqContext.scope_description ?? "").match(/\b\d+(?:\.\d+)?\s?(?:nos|pcs|pieces|sets|kg|kgs|mt|mtr|ltr|ltrs|units)?\b/gi) ?? []));
  return {
    rfq_summary: normalizeText(rfqContext.title || rfqContext.scope_description || "RFQ requirement").slice(0, 180),
    requirements_detected: {
      products: products.slice(0, 8),
      category: keywords.slice(0, 6),
      process: keywords.filter((token) => /(cut|weld|forge|cast|machine|inspect|assemble|pack|coat|print|convey)/i.test(token)).slice(0, 6),
      machine_type: keywords.filter((token) => /(machine|press|pump|monoblock|motor|panel|conveyor|compressor|drive|plc|hmi)/i.test(token)).slice(0, 6),
      materials: keywords.filter((token) => /(steel|ss|stainless|alloy|copper|aluminium|rubber|plastic|brass|cast iron|ms)/i.test(token)).slice(0, 6),
      technical_keywords: uniqueStrings([...keywords.slice(0, 8), ...quantityMatches], 10)
    }
  };
}

async function buildRfqContext(rfqId) {
  const rfqRes = await pool.query(
    `SELECT r.*,
            l.title AS lead_title,
            l.product_category AS lead_product_category,
            c.company_name,
            c.website AS company_website,
            c.industry AS company_industry,
            cc.name AS customer_name,
            cc.email AS customer_email,
            d.subject AS detection_subject,
            d.snippet AS detection_snippet,
            d.attachment_filenames,
            d.extracted_line_items,
            d.detected_reasons,
            d.received_at AS detection_received_at
     FROM rfqs r
     LEFT JOIN leads l ON l.id = r.lead_id
     LEFT JOIN companies c ON c.id = l.company_id
     LEFT JOIN company_contacts cc ON cc.id = r.contact_id
     LEFT JOIN LATERAL (
       SELECT subject, snippet, attachment_filenames, extracted_line_items, detected_reasons, received_at
       FROM rfq_email_detections
       WHERE created_rfq_id = r.id
       ORDER BY received_at DESC NULLS LAST, created_at DESC
       LIMIT 1
     ) d ON TRUE
     WHERE r.id = $1`,
    [rfqId]
  );
  const rfq = rfqRes.rows[0];
  if (!rfq) return null;

  const docRes = await pool.query(
    `SELECT file_name
     FROM documents
     WHERE entity_type = 'rfq' AND entity_id = $1
     ORDER BY created_at DESC`,
    [rfqId]
  );

  const parsedItems = Array.isArray(rfq.extracted_line_items)
    ? rfq.extracted_line_items
    : safeJsonParse(rfq.extracted_line_items, []);
  return {
    id: rfq.id,
    title: rfq.title,
    rfq_number: rfq.rfq_number,
    scope_description: rfq.scope_description,
    status: rfq.status,
    submission_deadline: rfq.submission_deadline,
    delivery_required_by: rfq.delivery_required_by,
    delivery_location: rfq.delivery_location,
    lead_title: rfq.lead_title,
    lead_description: rfq.lead_product_category,
    company_name: rfq.company_name,
    customer_name: rfq.customer_name,
    customer_email: rfq.customer_email,
    company_website: rfq.company_website,
    company_industry: rfq.company_industry,
    email_subject: rfq.detection_subject,
    email_snippet: rfq.detection_snippet,
    attachment_names: uniqueStrings([
      ...(Array.isArray(rfq.attachment_filenames) ? rfq.attachment_filenames : []),
      ...docRes.rows.map((row) => row.file_name)
    ], 20),
    parsed_items: uniqueStrings([
      ...parseRfqItemsFromScope(rfq.scope_description),
      ...parsedItems.map((row) => [row.item_name, row.description, row.quantity, row.unit].filter(Boolean).join(" | "))
    ], 30),
    detected_reasons: Array.isArray(rfq.detected_reasons) ? rfq.detected_reasons : []
  };
}

async function buildVendorContexts() {
  const vendorRes = await pool.query(
    `SELECT v.*,
            COALESCE(
              json_agg(
                json_build_object(
                  'display_name', vc.display_name,
                  'email', vc.email,
                  'work_phone', vc.work_phone,
                  'mobile', vc.mobile,
                  'is_primary', vc.is_primary
                )
                ORDER BY vc.is_primary DESC, vc.created_at ASC
              ) FILTER (WHERE vc.id IS NOT NULL),
              '[]'::json
            ) AS contacts
     FROM vendors v
     LEFT JOIN vendor_contacts vc
       ON vc.vendor_id = v.id
      AND vc.is_active = TRUE
     WHERE v.is_archived = FALSE
     GROUP BY v.id
     ORDER BY v.created_at DESC`
  );

  return vendorRes.rows.map((vendor) => {
    const contacts = safeJsonParse(vendor.contacts, []);
    const contactsSummary = contacts
      .map((contact) => [contact.display_name, contact.email, contact.work_phone || contact.mobile].filter(Boolean).join(" "))
      .join(" | ");
    return {
      ...vendor,
      contacts,
      contacts_summary: contactsSummary,
      other_details: normalizeText([
        vendor.notes,
        vendor.manual_product_types,
        vendor.manual_brands,
        vendor.manual_services,
        vendor.ai_summary,
        vendor.ai_product_types,
        vendor.ai_brands,
        vendor.ai_services
      ].filter(Boolean).join("\n")),
      primary_offer_text: normalizeText([
        vendor.notes,
        vendor.manual_product_types,
        vendor.manual_brands,
        vendor.manual_services,
        vendor.ai_summary,
        vendor.ai_product_types,
        vendor.ai_brands,
        vendor.ai_services,
        vendor.brands_dealt_in
      ].filter(Boolean).join("\n"))
    };
  });
}

async function enrichTopVendorsWithWebsiteProfiles(vendors) {
  const next = [...vendors];
  await Promise.all(next.map(async (vendor) => {
    if (vendor.ai_last_analyzed_at && (vendor.ai_product_types || vendor.ai_brands || vendor.ai_services || vendor.ai_summary)) {
      vendor.website_fetch_status = "cached_ai";
      vendor.website_profile = {
        title: null,
        metaDescription: null,
        headings: [],
        aboutSentences: splitStoredVendorValues(vendor.ai_summary).slice(0, 4),
        productItems: splitStoredVendorValues(vendor.ai_product_types).slice(0, 20),
        expertiseItems: [],
        serviceSentences: splitStoredVendorValues(vendor.ai_services).slice(0, 20),
        brandHints: splitStoredVendorValues(vendor.ai_brands).slice(0, 20)
      };
      return;
    }
    if (!vendor.website) return;
    const snapshot = await fetchWebsiteSnapshot(vendor.website);
    vendor.website_fetch_status = snapshot.ok ? "fetched" : snapshot.reason;
    if (snapshot.ok) {
      vendor.website_profile = extractVendorWebsiteProfile(snapshot);
    } else {
      vendor.website_profile = null;
    }
  }));
  return next;
}

function serializeRfqContextForGemini(rfqContext) {
  return [
    `RFQ TITLE: ${rfqContext.title || "-"}`,
    `RFQ REFERENCE: ${rfqContext.rfq_number || "-"}`,
    `RFQ STATUS: ${rfqContext.status || "-"}`,
    `RFQ DEADLINE: ${rfqContext.submission_deadline || "-"}`,
    `DELIVERY REQUIRED BY: ${rfqContext.delivery_required_by || "-"}`,
    `DELIVERY LOCATION: ${rfqContext.delivery_location || "-"}`,
    `LEAD TITLE: ${rfqContext.lead_title || "-"}`,
    `LEAD DESCRIPTION: ${rfqContext.lead_description || "-"}`,
    `CUSTOMER COMPANY: ${rfqContext.company_name || "-"}`,
    `CUSTOMER INDUSTRY: ${rfqContext.company_industry || "-"}`,
    `CUSTOMER CONTACT: ${rfqContext.customer_name || rfqContext.customer_email || "-"}`,
    `RFQ SCOPE:\n${rfqContext.scope_description || "-"}`,
    `PARSED RFQ ITEMS:\n${(rfqContext.parsed_items ?? []).join("\n") || "-"}`,
    `EMAIL SUBJECT: ${rfqContext.email_subject || "-"}`,
    `EMAIL / THREAD SNIPPET:\n${rfqContext.email_snippet || "-"}`,
    `ATTACHMENT NAMES: ${(rfqContext.attachment_names ?? []).join(", ") || "-"}`,
    `DETECTION HINTS: ${(rfqContext.detected_reasons ?? []).join(", ") || "-"}`
  ].join("\n");
}

function serializeVendorCandidatesForGemini(candidates) {
  return candidates.map((vendor, index) => [
    `VENDOR ${index + 1}`,
    `vendor_id: ${vendor.id}`,
    `name: ${vendor.display_name || vendor.vendor_name}`,
    `website: ${vendor.website || "Not provided"}`,
    `website_fetch_status: ${vendor.website_fetch_status || (vendor.website ? "not_checked" : "no_website")}`,
    `other_details: ${vendor.other_details || "Not provided"}`,
    `brands_dealt_in: ${vendor.brands_dealt_in || "Not provided"}`,
    `billing_address: ${vendor.billing_address || "Not provided"}`,
    `shipping_address: ${vendor.shipping_address || "Not provided"}`,
    `contacts: ${vendor.contacts_summary || "Not provided"}`,
    `deterministic_score: ${vendor.deterministic_score ?? 0}`,
    `deterministic_match_reasons: ${(vendor.deterministic_match_reasons ?? []).join(" | ") || "None"}`,
    `website_profile_products: ${(vendor.website_profile?.productItems ?? []).join(" | ") || "Not available"}`,
    `website_profile_expertise: ${(vendor.website_profile?.expertiseItems ?? []).join(" | ") || "Not available"}`,
    `website_profile_services: ${(vendor.website_profile?.serviceSentences ?? []).join(" | ") || "Not available"}`,
    `website_profile_about: ${(vendor.website_profile?.aboutSentences ?? []).join(" | ") || "Not available"}`
  ].join("\n")).join("\n\n");
}

async function runGeminiRanking({ rfqContext, candidates, fallbackRequirements }) {
  const system = withGuardrail(
    "You are an industrial sourcing assistant. Match RFQ requirements to vendor capabilities. Use only the RFQ and vendor context provided. Do not invent capabilities. If website analysis indicates a matching domain, use it. If a vendor has a website and the website evidence points to a different product family, treat that mismatch seriously and do not let generic manual notes overpower the website. If Other Details mention relevant products or services, give them strong weight mainly when the website is absent, incomplete, or consistent with the same category. If website is absent but Other Details match strongly, you may still recommend confidently. Explain why each vendor is suitable, mention missing info clearly, keep reasons practical and business-focused, and do not suggest emailing vendors automatically. Score realistically: use 90-96 only for very strong evidence, 75-89 for good capability-family matches, 55-74 for broad possible matches, and below 55 for weak matches. Do not give the same score to many vendors unless the evidence is nearly identical. If a vendor is a poor or unrelated fit, include that vendor only if there is still some concrete capability-family evidence from the provided data. If no vendors are truly suitable, return an empty recommendations array. Recommended products must be concrete vendor capabilities, not RFQ words copied back. Return strict JSON only with this schema: {\"rfq_summary\":\"...\",\"requirements_detected\":{\"products\":[],\"category\":[],\"process\":[],\"machine_type\":[],\"materials\":[],\"technical_keywords\":[]},\"recommendations\":[{\"vendor_id\":\"...\",\"score\":0,\"confidence_label\":\"high|medium|low\",\"match_reasons\":[],\"missing_info\":[],\"recommended_products\":[],\"risk_flags\":[],\"ai_summary\":\"...\",\"source_used\":\"website_and_other_details|website_only|other_details_only|basic_vendor_data\"}]}"
  );
  const userText = `${serializeRfqContextForGemini(rfqContext)}\n\nVENDOR CANDIDATES:\n${serializeVendorCandidatesForGemini(candidates)}`;
  const aiResult = await callGemini({
    system,
    userText,
    temperature: 0.1,
    maxOutputTokens: 2200
  });
  if (aiResult.error) return { error: aiResult.error };

  let parsed;
  try {
    parsed = JSON.parse(aiResult.result.outputText);
  } catch {
    return { error: { code: "PARSE_FAILED", message: "Failed to parse AI output" } };
  }

  const requirements = {
    rfq_summary: normalizeText(parsed?.rfq_summary) || fallbackRequirements.rfq_summary,
    requirements_detected: {
      products: sanitizeArray(parsed?.requirements_detected?.products, 8),
      category: sanitizeArray(parsed?.requirements_detected?.category, 8),
      process: sanitizeArray(parsed?.requirements_detected?.process, 8),
      machine_type: sanitizeArray(parsed?.requirements_detected?.machine_type, 8),
      materials: sanitizeArray(parsed?.requirements_detected?.materials, 8),
      technical_keywords: sanitizeArray(parsed?.requirements_detected?.technical_keywords, 10)
    }
  };
  if (!requirements.rfq_summary) requirements.rfq_summary = fallbackRequirements.rfq_summary;

  return {
    result: {
      rfq_summary: requirements.rfq_summary,
      requirements_detected: requirements.requirements_detected,
      recommendations: Array.isArray(parsed?.recommendations) ? parsed.recommendations : []
    }
  };
}

function normalizeRecommendationSet(rows) {
  const sorted = [...rows].sort((left, right) => right.score - left.score);
  let previousScore = null;
  return sorted.map((row, index) => {
    let score = Number(row.score ?? 0);
    if (index === 0) {
      score = Math.min(score, 96);
    } else if (previousScore != null && score >= previousScore) {
      score = Math.max(0, previousScore - (index === 1 ? 4 : 3));
    }
    if (row.generation_method === "deterministic") {
      score = Math.min(score, 92);
    }
    previousScore = score;
    return {
      ...row,
      score,
      confidence_label: computeConfidence(score)
    };
  });
}

function hasRealRecommendationEvidence(row) {
  if (!row) return false;
  if (Number(row.score ?? 0) < MIN_RECOMMENDATION_SCORE) return false;
  const reasons = Array.isArray(row.match_reasons) ? row.match_reasons.map((item) => String(item).toLowerCase()) : [];
  const products = Array.isArray(row.recommended_products) ? row.recommended_products : [];
  const summary = String(row.ai_summary ?? "").toLowerCase();
  const reasonSignals = reasons.some((reason) =>
    reason.includes("direct match")
    || reason.includes("domain-specific")
    || reason.includes("requirement signal group")
    || reason.includes("keyword overlap")
  );
  const productSignals = products.length > 0;
  const negativeSummary = summary.includes("weak match")
    || summary.includes("poor match")
    || summary.includes("significant product category mismatch")
    || summary.includes("no indication")
    || summary.includes("no specific evidence");
  return (reasonSignals || productSignals) && !negativeSummary;
}

async function persistRecommendations(rfqId, recommendations) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existingRes = await client.query(
      "SELECT vendor_id, status, user_note FROM rfq_vendor_recommendations WHERE rfq_id = $1",
      [rfqId]
    );
    const existingByVendorId = new Map(existingRes.rows.map((row) => [row.vendor_id, row]));
    await client.query("DELETE FROM rfq_vendor_recommendations WHERE rfq_id = $1", [rfqId]);
    for (const row of recommendations) {
      const existing = existingByVendorId.get(row.vendor_id);
      await client.query(
        `INSERT INTO rfq_vendor_recommendations (
          rfq_id, vendor_id, score, confidence_label, match_reasons, missing_info, recommended_products, risk_flags,
          ai_summary, source_used, status, user_note, rfq_summary, requirements_detected, generation_method
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11,'suggested'),$12,$13,$14,$15)`,
        [
          rfqId,
          row.vendor_id,
          row.score,
          row.confidence_label,
          row.match_reasons ?? [],
          row.missing_info ?? [],
          row.recommended_products ?? [],
          row.risk_flags ?? [],
          row.ai_summary ?? null,
          row.source_used ?? "basic_vendor_data",
          row.status ?? existing?.status ?? "suggested",
          row.user_note ?? existing?.user_note ?? null,
          row.rfq_summary ?? null,
          JSON.stringify(row.requirements_detected ?? {}),
          row.generation_method ?? "deterministic"
        ]
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function generateRfqVendorRecommendations(rfqId) {
  const rfqContext = await buildRfqContext(rfqId);
  if (!rfqContext) return { error: { code: "RFQ_NOT_FOUND", message: "RFQ not found" } };

  const vendors = await buildVendorContexts();
  if (vendors.length === 0) {
    await persistRecommendations(rfqId, []);
    return {
      result: {
        rfq_summary: null,
        requirements_detected: null,
        last_generated_at: null,
        fallback_used: true,
        recommendations: []
      }
    };
  }

  const fallbackRequirements = createFallbackRequirementsFromRfq(rfqContext);
  const strongPhrases = buildStrongRequirementPhrases(rfqContext, fallbackRequirements.requirements_detected);
  const specificTerms = buildSpecificRequirementTerms(rfqContext, fallbackRequirements.requirements_detected);
  const domainConcepts = buildDomainConcepts(strongPhrases, rfqContext, fallbackRequirements.requirements_detected);
  const categoryGateTerms = buildCategoryGateTerms(rfqContext, fallbackRequirements.requirements_detected);
  const rfqKeywords = tokenize([
    fallbackRequirements.rfq_summary,
    serializeRfqContextForGemini(rfqContext),
    ...buildKeywordListFromRequirement(fallbackRequirements.requirements_detected)
  ].join(" "));

  const seedRecommendations = vendors.map((vendor) => {
    const recommendation = buildDeterministicRecommendation({
      rfqContext,
      rfqSummary: fallbackRequirements.rfq_summary,
      requirementsDetected: fallbackRequirements.requirements_detected,
      rfqKeywords,
      vendor: { ...vendor, rfq_delivery_location: rfqContext.delivery_location },
      strongPhrases,
      specificTerms,
      domainConcepts,
      categoryGateTerms
    });
    return { vendor, recommendation };
  }).sort((left, right) => right.recommendation.score - left.recommendation.score);

  const geminiCandidates = seedRecommendations
    .slice(0, Math.min(MAX_GEMINI_CANDIDATES, seedRecommendations.length))
    .map((item) => ({
      ...item.vendor,
      deterministic_score: item.recommendation.score,
      deterministic_match_reasons: item.recommendation.match_reasons
    }));
  await enrichTopVendorsWithWebsiteProfiles(geminiCandidates);

  const deterministicMap = new Map(
    seedRecommendations.map((item) => [item.vendor.id, buildDeterministicRecommendation({
      rfqContext,
      rfqSummary: fallbackRequirements.rfq_summary,
      requirementsDetected: fallbackRequirements.requirements_detected,
      rfqKeywords,
      vendor: {
        ...item.vendor,
        website_profile: geminiCandidates.find((candidate) => candidate.id === item.vendor.id)?.website_profile ?? null,
        website_fetch_status: geminiCandidates.find((candidate) => candidate.id === item.vendor.id)?.website_fetch_status ?? null,
        rfq_delivery_location: rfqContext.delivery_location
      },
      strongPhrases,
      specificTerms,
      domainConcepts,
      categoryGateTerms
    })])
  );

  const aiRanking = await runGeminiRanking({ rfqContext, candidates: geminiCandidates, fallbackRequirements });
  let finalRows;
  let rfqSummary = fallbackRequirements.rfq_summary;
  let requirementsDetected = fallbackRequirements.requirements_detected;
  let fallbackUsed = true;

  if (!aiRanking.error) {
    rfqSummary = aiRanking.result.rfq_summary || rfqSummary;
    requirementsDetected = aiRanking.result.requirements_detected || requirementsDetected;
    const aiByVendorId = new Map(
      (aiRanking.result.recommendations ?? [])
        .map((row) => [String(row?.vendor_id ?? ""), row])
        .filter(([vendorId]) => vendorId)
    );
    finalRows = geminiCandidates.map((candidate) => {
      const deterministicFallback = deterministicMap.get(candidate.id);
      const aiRecommendation = aiByVendorId.get(candidate.id);
      return aiRecommendation
        ? sanitizeRecommendationFromAi(candidate, aiRecommendation, { ...deterministicFallback, rfq_summary: rfqSummary, requirements_detected: requirementsDetected })
        : { ...deterministicFallback, rfq_summary: rfqSummary, requirements_detected: requirementsDetected };
    });
    fallbackUsed = false;
  } else {
    finalRows = geminiCandidates.map((candidate) => deterministicMap.get(candidate.id));
  }

  finalRows = normalizeRecommendationSet(finalRows
    .filter((row) => row && hasRealRecommendationEvidence(row))
    .sort((left, right) => right.score - left.score)
    .slice(0, MAX_STORED_RECOMMENDATIONS)
    .map((row) => ({
      ...row,
      rfq_summary: rfqSummary,
      requirements_detected: requirementsDetected,
      generation_method: fallbackUsed ? "deterministic" : row.generation_method
    })));

  try {
    await persistRecommendations(rfqId, finalRows);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "42P01") {
      return {
        result: {
          rfq_id: rfqId,
          rfq_summary: rfqSummary,
          requirements_detected: requirementsDetected,
          last_generated_at: null,
          fallback_used: true,
          recommendations: finalRows.map((row) => ({
            id: null,
            rfq_id: rfqId,
            vendor_id: row.vendor_id,
            vendor_name: row.vendor_name,
            vendor_legal_name: row.vendor_name,
            vendor_website: null,
            vendor_email: null,
            vendor_phone: null,
            vendor_address: null,
            score: row.score,
            confidence_label: row.confidence_label,
            match_reasons: row.match_reasons ?? [],
            missing_info: row.missing_info ?? [],
            recommended_products: row.recommended_products ?? [],
            risk_flags: row.risk_flags ?? [],
            ai_summary: row.ai_summary,
            source_used: row.source_used,
            status: row.status ?? "suggested",
            user_note: row.user_note ?? null,
            created_at: null,
            updated_at: null
          }))
        },
        error
      };
    }
    throw error;
  }

  const stored = await getRfqVendorRecommendations(rfqId);
  return {
    result: {
      ...stored.result,
      fallback_used: fallbackUsed
    },
    error: aiRanking.error ?? null
  };
}

export async function getRfqVendorRecommendations(rfqId) {
  const rfqRes = await pool.query("SELECT id FROM rfqs WHERE id = $1", [rfqId]);
  if (!rfqRes.rows[0]) return { error: { code: "RFQ_NOT_FOUND", message: "RFQ not found" } };
  let rows;
  try {
    rows = await pool.query(
      `SELECT rvr.*,
              v.vendor_name,
              v.display_name,
              v.website,
              v.email,
              v.phone,
              v.work_phone,
              v.mobile,
              v.billing_address,
              v.shipping_address,
              v.notes,
              v.brands_dealt_in
       FROM rfq_vendor_recommendations rvr
       JOIN vendors v ON v.id = rvr.vendor_id
       WHERE rvr.rfq_id = $1
       ORDER BY rvr.score DESC, rvr.created_at DESC`,
      [rfqId]
    );
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "42P01") {
      return {
        result: {
          rfq_id: rfqId,
          last_generated_at: null,
          rfq_summary: null,
          requirements_detected: null,
          fallback_used: true,
          recommendations: []
        }
      };
    }
    throw error;
  }

  const first = rows.rows[0] ?? null;
  return {
    result: {
      rfq_id: rfqId,
      last_generated_at: first?.updated_at ?? null,
      rfq_summary: first?.rfq_summary ?? null,
      requirements_detected: first?.requirements_detected ?? null,
      fallback_used: Boolean(first && first.generation_method === "deterministic"),
      recommendations: rows.rows.map((row) => ({
        id: row.id,
        rfq_id: row.rfq_id,
        vendor_id: row.vendor_id,
        vendor_name: row.display_name || row.vendor_name,
        vendor_legal_name: row.vendor_name,
        vendor_website: row.website,
        vendor_email: row.email,
        vendor_phone: row.phone || row.work_phone || row.mobile,
        vendor_address: row.shipping_address || row.billing_address,
        score: Number(row.score),
        confidence_label: row.confidence_label,
        match_reasons: row.match_reasons ?? [],
        missing_info: row.missing_info ?? [],
        recommended_products: row.recommended_products ?? [],
        risk_flags: row.risk_flags ?? [],
        ai_summary: row.ai_summary,
        source_used: row.source_used,
        status: row.status,
        user_note: row.user_note,
        created_at: row.created_at,
        updated_at: row.updated_at
      }))
    }
  };
}

export async function updateRfqVendorRecommendationStatus({ rfqId, recommendationId, status, userNote }) {
  const result = await pool.query(
    `UPDATE rfq_vendor_recommendations
     SET status = $3,
         user_note = $4,
         updated_at = NOW()
     WHERE id = $1 AND rfq_id = $2
     RETURNING *`,
    [recommendationId, rfqId, status, userNote ?? null]
  );
  if (!result.rows[0]) return { error: { code: "RECOMMENDATION_NOT_FOUND", message: "Vendor recommendation not found" } };
  return {
    result: {
      id: result.rows[0].id,
      rfq_id: result.rows[0].rfq_id,
      vendor_id: result.rows[0].vendor_id,
      status: result.rows[0].status,
      user_note: result.rows[0].user_note,
      updated_at: result.rows[0].updated_at
    }
  };
}
