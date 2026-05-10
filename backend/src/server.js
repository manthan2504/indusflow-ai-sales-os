import { createApp } from "./app.js";
import { assertJwtSecret, env } from "./config/env.js";

assertJwtSecret();

const app = createApp();

app.listen(env.port, () => {
  // Minimal startup log for deployment observability.
  console.log(`API listening on port ${env.port}`);
});
