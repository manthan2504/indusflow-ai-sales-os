import { sendError } from "../utils/api-response.js";
import { countUsersByRole } from "../services/user.service.js";

export function requireAdmin(req, res, next) {
  if (!req.auth) {
    sendError(res, 401, "UNAUTHORIZED", "Unauthorized");
    return;
  }
  if (req.auth.role !== "admin") {
    sendError(res, 403, "FORBIDDEN", "Admin access is required");
    return;
  }
  next();
}

export function forbidRoles(...roles) {
  return function forbidRolesMiddleware(req, res, next) {
    if (!req.auth) {
      sendError(res, 401, "UNAUTHORIZED", "Unauthorized");
      return;
    }
    if (roles.includes(req.auth.role)) {
      sendError(res, 403, "FORBIDDEN", "You do not have access to this area");
      return;
    }
    next();
  };
}

export function requireWorkspaceSettingsManager(req, res, next) {
  if (!req.auth) {
    sendError(res, 401, "UNAUTHORIZED", "Unauthorized");
    return;
  }
  if (req.auth.role === "accountant") {
    sendError(res, 403, "FORBIDDEN", "You do not have access to this area");
    return;
  }
  void (async () => {
    const adminCount = await countUsersByRole("admin");
    if (adminCount === 0 || req.auth.role === "admin") {
      next();
      return;
    }
    sendError(res, 403, "FORBIDDEN", "Admin access is required");
  })().catch(next);
}
