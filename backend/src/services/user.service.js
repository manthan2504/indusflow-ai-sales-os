import { pool } from "../config/database.js";

function mapUserRow(row) {
  return {
    id: String(row.id),
    full_name: String(row.full_name),
    email: String(row.email),
    password_hash: String(row.password_hash),
    role: row.role,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export async function createUser(params) {
  const result = await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES ($1, LOWER($2), $3, $4)
     RETURNING id, full_name, email, password_hash, role, created_at, updated_at`,
    [params.fullName, params.email, params.passwordHash, params.role]
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error("Failed to create user");
  }
  return mapUserRow(row);
}

export async function findUserByEmail(email) {
  const result = await pool.query(
    `SELECT id, full_name, email, password_hash, role, created_at, updated_at
     FROM users WHERE email = LOWER($1)`,
    [email]
  );
  const row = result.rows[0];
  return row ? mapUserRow(row) : null;
}

export async function findUserById(id) {
  const result = await pool.query(
    `SELECT id, full_name, email, password_hash, role, created_at, updated_at
     FROM users WHERE id = $1`,
    [id]
  );
  const row = result.rows[0];
  return row ? mapUserRow(row) : null;
}

export async function countUsers() {
  const result = await pool.query("SELECT COUNT(*)::int AS total FROM users");
  return Number(result.rows[0]?.total ?? 0);
}

export async function countUsersByRole(role) {
  const result = await pool.query(
    "SELECT COUNT(*)::int AS total FROM users WHERE role = $1",
    [role]
  );
  return Number(result.rows[0]?.total ?? 0);
}

export async function updateUserRole(id, role) {
  const result = await pool.query(
    `UPDATE users
     SET role = $2,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, full_name, email, password_hash, role, created_at, updated_at`,
    [id, role]
  );
  const row = result.rows[0];
  return row ? mapUserRow(row) : null;
}
