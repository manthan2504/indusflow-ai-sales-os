import dotenv from "dotenv";
import { readdirSync, readFileSync, existsSync } from "fs";
import path from "path";
import pg from "pg";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(process.cwd(), "backend/.env") });

function resolveMigrationsDir() {
  const candidates = [
    path.resolve(process.cwd(), "database/migrations"),
    path.resolve(process.cwd(), "..", "database/migrations")
  ];
  for (const dirPath of candidates) {
    if (existsSync(dirPath)) {
      return dirPath;
    }
  }
  throw new Error("Could not find database/migrations");
}

async function run() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }
  const migrationsDir = resolveMigrationsDir();
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const ignorableCodes = new Set(["42710", "42P07", "42701"]);
    for (const file of files) {
      const sql = readFileSync(path.join(migrationsDir, file), "utf8");
      try {
        await client.query(sql);
        console.log(`Applied migration: ${file}`);
      } catch (err) {
        if (err && typeof err === "object" && "code" in err && ignorableCodes.has(err.code)) {
          console.log(`Skipped migration (already exists): ${file} [${err.code}]`);
          continue;
        }
        throw err;
      }
    }
  } finally {
    await client.end();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
