import { verifyAccessToken } from "../utils/jwt.js";
import { sendError } from "../utils/api-response.js";

export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    sendError(res, 401, "UNAUTHORIZED", "Unauthorized");
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    sendError(res, 401, "UNAUTHORIZED", "Unauthorized");
    return;
  }
  try {
    const payload = verifyAccessToken(token);
    req.auth = {
      userId: payload.sub,
      email: payload.email,
      role: payload.role
    };
    next();
  } catch {
    sendError(res, 401, "INVALID_TOKEN", "Invalid or expired token");
  }
}
