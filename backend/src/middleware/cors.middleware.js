import { env } from "../config/env.js";

function allowedOrigins() {
  return env.corsOrigin
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function resolveAllowOrigin(req) {
  const allowed = allowedOrigins();
  const requestOrigin = req.headers.origin;
  if (
    typeof requestOrigin === "string" &&
    allowed.includes(requestOrigin)
  ) {
    return requestOrigin;
  }
  return allowed[0] ?? "*";
}

export function corsMiddleware(req, res, next) {
  res.setHeader("Access-Control-Allow-Origin", resolveAllowOrigin(req));
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
}
