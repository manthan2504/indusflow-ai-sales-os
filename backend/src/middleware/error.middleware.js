import { ZodError } from "zod";
import { HttpError } from "../utils/http-error.js";

export function notFoundHandler(_req, res) {
  res.status(404).json({ message: "Resource not found" });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    const message = err.errors.map((e) => e.message).join("; ");
    res.status(400).json({ message });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({ message: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : "Internal server error";
  res.status(500).json({ message });
}
