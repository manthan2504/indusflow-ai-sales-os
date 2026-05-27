import { ZodError } from "zod";
import { HttpError } from "../utils/http-error.js";
import { sendError } from "../utils/api-response.js";

export function notFoundHandler(_req, res) {
  sendError(res, 404, "NOT_FOUND", "Resource not found");
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    const message = err.errors.map((e) => e.message).join("; ");
    sendError(res, 400, "VALIDATION_ERROR", message);
    return;
  }
  if (err instanceof HttpError) {
    sendError(res, err.statusCode, err.code ?? "HTTP_ERROR", err.message);
    return;
  }
  const isProd = process.env.NODE_ENV === "production";
  const message = isProd ? "Internal server error" : err instanceof Error ? err.message : "Internal server error";
  sendError(res, 500, "INTERNAL_SERVER_ERROR", message);
}
