import { HttpError } from "../utils/http-error.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { signAccessToken } from "../utils/jwt.js";
import { toAuthUser } from "../models/user.model.js";
import * as userService from "./user.service.js";

const DEFAULT_REGISTER_ROLE = "sales_rep";

export async function register(input) {
  const passwordHash = await hashPassword(input.password);
  try {
    const row = await userService.createUser({
      fullName: input.fullName,
      email: input.email,
      passwordHash,
      role: DEFAULT_REGISTER_ROLE
    });
    const user = toAuthUser(row);
    const token = signAccessToken({
      sub: row.id,
      email: row.email,
      role: row.role
    });
    return { token, user };
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      err.code === "23505"
    ) {
      throw new HttpError(409, "An account with this email already exists");
    }
    throw err;
  }
}

export async function login(input) {
  const row = await userService.findUserByEmail(input.email);
  if (!row) {
    throw new HttpError(401, "Invalid email or password");
  }
  const ok = await verifyPassword(input.password, row.password_hash);
  if (!ok) {
    throw new HttpError(401, "Invalid email or password");
  }
  const user = toAuthUser(row);
  const token = signAccessToken({
    sub: row.id,
    email: row.email,
    role: row.role
  });
  return { token, user };
}

export async function getUserForMe(userId) {
  const row = await userService.findUserById(userId);
  if (!row) {
    throw new HttpError(401, "User not found");
  }
  return toAuthUser(row);
}
