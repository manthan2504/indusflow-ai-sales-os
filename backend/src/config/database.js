import pg from "pg";
import { assertDatabaseUrl, env } from "./env.js";

assertDatabaseUrl();

export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  max: 10
});
