import { toast } from "sonner";
import { clearStoredToken } from "./auth-storage";

export function getApiBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  if (raw && String(raw).trim()) {
    return String(raw).trim();
  }
  return "http://localhost:4000";
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiJson(path, init) {
  const url = `${getApiBaseUrl()}${path}`;
  const headers = new Headers(init?.headers);
  const method = String(init?.method ?? "GET").toUpperCase();
  const hasBody = init?.body !== undefined && init?.body !== null;
  if (hasBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = init?.token;
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res;
  try {
    res = await fetch(url, { ...init, method, headers });
  } catch {
    toast.error("Connection failed - check your internet connection and try again.");
    throw new ApiError(0, `Network request failed (${method} ${url})`);
  }

  const text = await res.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      throw new ApiError(res.status, text || res.statusText);
    }
  }

  if (!res.ok) {
    const message =
      typeof body === "object" &&
      body !== null &&
      typeof body.message === "string"
        ? body.message
        : typeof body === "object" &&
            body !== null &&
            "error" in body &&
            body.error &&
            typeof body.error === "object" &&
            "message" in body.error &&
            typeof body.error.message === "string"
          ? body.error.message
        : res.statusText;

    if (res.status === 401) {
      clearStoredToken();
      toast.error("Your session has expired - please log in again");
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    } else if (res.status === 403) {
      toast.error("You do not have permission to do this.");
    } else if (res.status >= 500) {
      toast.error("Server error - please try again. If this persists, contact support.");
    }
    throw new ApiError(res.status, `${message} (${method} ${url})`);
  }

  if (body && typeof body === "object" && "data" in body) {
    return body.data;
  }
  return body ?? {};
}
