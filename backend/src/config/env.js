import dotenv from "dotenv";

dotenv.config();

function requireEnv(name) {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? "",
  jwtSecret: process.env.JWT_SECRET ?? "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "7d",
  corsOrigin:
    process.env.CORS_ORIGIN ??
    "http://localhost:3000,http://localhost:3001",
  tokenEncryptionSecret: process.env.TOKEN_ENCRYPTION_SECRET ?? process.env.JWT_SECRET ?? "",
  zohoClientId: process.env.ZOHO_CLIENT_ID ?? "",
  zohoClientSecret: process.env.ZOHO_CLIENT_SECRET ?? "",
  zohoRedirectUri: process.env.ZOHO_REDIRECT_URI ?? "",
  zohoAccountsBaseUrl: process.env.ZOHO_ACCOUNTS_BASE_URL ?? "https://accounts.zoho.in",
  zohoMailApiBaseUrl: process.env.ZOHO_MAIL_API_BASE_URL ?? process.env.ZOHO_MAIL_BASE_URL ?? "https://mail.zoho.in/api",
  zohoSheetApiBaseUrl: process.env.ZOHO_SHEET_API_BASE_URL ?? "https://sheet.zoho.com/api/v2",
  zohoVendorWorkbookName: process.env.ZOHO_VENDOR_WORKBOOK_NAME ?? "VendorList2",
  zohoVendorWorkbookId: process.env.ZOHO_VENDOR_WORKBOOK_ID ?? "",
  zohoVendorWorksheetName: process.env.ZOHO_VENDOR_WORKSHEET_NAME ?? ""
};

export function assertDatabaseUrl() {
  requireEnv("DATABASE_URL");
}

export function assertJwtSecret() {
  requireEnv("JWT_SECRET");
}

export function assertGeminiApiKey() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
}
