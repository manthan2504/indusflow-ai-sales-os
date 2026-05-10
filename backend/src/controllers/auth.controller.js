import { loginSchema, registerSchema } from "../validation/auth.schemas.js";
import * as authService from "../services/auth.service.js";

export function registerController(req, res, next) {
  void (async () => {
    const body = registerSchema.parse(req.body);
    const { token, user } = await authService.register({
      fullName: body.fullName,
      email: body.email,
      password: body.password
    });
    res.status(201).json({ token, user });
  })().catch(next);
}

export function loginController(req, res, next) {
  void (async () => {
    const body = loginSchema.parse(req.body);
    const { token, user } = await authService.login({
      email: body.email,
      password: body.password
    });
    res.status(200).json({ token, user });
  })().catch(next);
}

export function meController(req, res, next) {
  void (async () => {
    const auth = req.auth;
    if (!auth) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }
    const user = await authService.getUserForMe(auth.userId);
    res.status(200).json({ user });
  })().catch(next);
}
