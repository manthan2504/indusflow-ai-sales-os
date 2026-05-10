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
    "http://localhost:3000,http://localhost:3001"
};

export function assertDatabaseUrl() {
  requireEnv("DATABASE_URL");
}

export function assertJwtSecret() {
  requireEnv("JWT_SECRET");
}
