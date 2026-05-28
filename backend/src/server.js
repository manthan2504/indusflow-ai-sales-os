import { createApp } from "./app.js";
import { assertDatabaseUrl, assertGeminiApiKey, assertJwtSecret, env } from "./config/env.js";

assertDatabaseUrl();
assertJwtSecret();
const hasGeminiApiKey = assertGeminiApiKey();

const app = createApp();

app.listen(env.port, () => {
  // Minimal startup log for deployment observability.
  console.log(`API listening on port ${env.port}`);
  if (!hasGeminiApiKey) {
    console.log("GEMINI_API_KEY not set; AI routes will use demo-safe fallback responses where supported.");
  }
});
