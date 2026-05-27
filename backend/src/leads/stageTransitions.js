import { HttpError } from "../utils/http-error.js";

const ALLOWED_TRANSITIONS = {
  new: ["qualified", "lost"],
  qualified: ["proposal_sent", "lost"],
  proposal_sent: ["negotiation", "qualified", "lost"],
  negotiation: ["won", "lost", "proposal_sent"],
  won: [],
  lost: ["new"]
};

export function getAllowedTransitions(stage) {
  return ALLOWED_TRANSITIONS[stage] ?? [];
}

export function validateTransition(from, to) {
  const allowed = getAllowedTransitions(from);
  if (!allowed.includes(to)) {
    throw new HttpError(422, "INVALID_TRANSITION", "INVALID_TRANSITION");
  }
}
