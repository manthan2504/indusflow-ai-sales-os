import dotenv from "dotenv";
import { readFileSync, existsSync } from "fs";
import path from "path";
import pg from "pg";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(process.cwd(), "backend/.env") });

function resolveMigrationFile() {
  const candidates = [
    path.resolve(process.cwd(), "database/migrations/001_create_users.sql"),
    path.resolve(process.cwd(), "..", "database/migrations/001_create_users.sql")
  ];
  for (const filePath of candidates) {
    if (existsSync(filePath)) {
      return filePath;
    }
  }
  throw new Error("Could not find database/migrations/001_create_users.sql");
}

async function run() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }
  const sql = readFileSync(resolveMigrationFile(), "utf8");
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
  console.log("Applied migration: 001_create_users.sql");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
