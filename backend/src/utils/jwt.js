import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function signAccessToken(payload) {
  const options = {
    subject: payload.sub,
    expiresIn: env.jwtExpiresIn
  };
  return jwt.sign(
    { email: payload.email, role: payload.role },
    env.jwtSecret,
    options
  );
}

export function verifyAccessToken(token) {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (!decoded.sub) {
    throw new Error("Invalid token payload");
  }
  return {
    sub: decoded.sub,
    email: decoded.email,
    role: decoded.role
  };
}
