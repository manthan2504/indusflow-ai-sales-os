export const ALLOWED_ENTITY_TYPES = ["company", "lead", "rfq", "quotation"];

export const ALLOWED_EXTENSIONS = new Set([
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "xlsx",
  "docx",
  "dwg",
  "dxf",
  "zip"
]);

export const ALLOWED_CATEGORIES = new Set([
  "rfq_document",
  "technical_spec",
  "drawing",
  "certificate",
  "datasheet",
  "purchase_order",
  "contract",
  "photo",
  "other"
]);

export const MAX_FILES_PER_ENTITY = 20;
export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
