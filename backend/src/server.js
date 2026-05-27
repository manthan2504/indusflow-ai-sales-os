import { createApp } from "./app.js";
import { assertDatabaseUrl, assertGeminiApiKey, assertJwtSecret, env } from "./config/env.js";

assertDatabaseUrl();
assertJwtSecret();
assertGeminiApiKey();

const app = createApp();

app.listen(env.port, () => {
  // Minimal startup log for deployment observability.
  console.log(`API listening on port ${env.port}`);
});
