import { loginSchema, registerSchema } from "../validation/auth.schemas.js";
import * as authService from "../services/auth.service.js";
import { sendError, sendSuccess } from "../utils/api-response.js";

export function registerController(req, res, next) {
  void (async () => {
    const body = registerSchema.parse(req.body);
    const { token, user } = await authService.register({
      fullName: body.fullName,
      email: body.email,
      password: body.password
    });
    sendSuccess(res, { token, user }, 201);
  })().catch(next);
}

export function loginController(req, res, next) {
  void (async () => {
    const body = loginSchema.parse(req.body);
    const { token, user } = await authService.login({
      email: body.email,
      password: body.password
    });
    sendSuccess(res, { token, user });
  })().catch(next);
}

export function meController(req, res, next) {
  void (async () => {
    const auth = req.auth;
    if (!auth) {
      sendError(res, 401, "UNAUTHORIZED", "Unauthorized");
      return;
    }
    const user = await authService.getUserForMe(auth.userId);
    sendSuccess(res, { user });
  })().catch(next);
}
