import { getHealthStatus } from "../services/health.service.js";
import { sendSuccess } from "../utils/api-response.js";

export function healthCheckController(_req, res) {
  sendSuccess(res, getHealthStatus());
}
