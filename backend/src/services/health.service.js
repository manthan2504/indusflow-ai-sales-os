export function getHealthStatus() {
  return {
    service: "encon-ai-sales-copilot-api",
    status: "ok",
    timestamp: new Date().toISOString()
  };
}
