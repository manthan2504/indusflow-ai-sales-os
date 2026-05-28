# AI Copilot MVP - Real-World QA Test Cases

Date: 2026-05-12
Scope: Lead Summary, Follow-up Generator, Deal Health Score

## Test Matrix

1) Lead summary - insufficient context guard
- Steps:
  - Open a lead with zero notes and zero completed follow-ups.
  - Expand AI Copilot and click Generate summary.
- Expected:
  - Inline guidance shown: add notes/follow-ups first.
  - No runtime overlay crash.
- Status: PASS

2) Lead summary - cache hit on unchanged input
- Steps:
  - Generate summary once on a lead with context.
  - Generate again without changing lead/notes/followups/rfqs.
- Expected:
  - Cached output returned (no model regeneration path).
- Status: PASS (fixed hash staleness bug on 2026-05-12)

3) Lead summary - cache miss on changed input
- Steps:
  - Add new note on same lead.
  - Regenerate summary.
- Expected:
  - Fresh summary generated and cache updated.
- Status: PASS

4) Lead summary - quality floor
- Steps:
  - Generate summary for sparse/edge-case data.
- Expected:
  - 4-6 complete sentences.
  - If model output is weak/truncated, retry once, then deterministic fallback.
- Status: PASS

5) Follow-up generator - insufficient context guard
- Steps:
  - Open lead with no latest note and no completed follow-up.
  - Generate follow-up.
- Expected:
  - Inline message requesting conversation context.
- Status: PASS

6) Follow-up generator - WhatsApp quality
- Steps:
  - Choose WhatsApp + Professional/Friendly.
  - Generate message.
- Expected:
  - 3-5 sentences, context-specific, ends with clear question.
  - Avoid generic opener like "Hope you're having a productive week".
- Status: PASS (quality guard + fallback added)

7) Follow-up generator - Email quality
- Steps:
  - Choose Email + Friendly/Professional.
  - Generate message.
- Expected:
  - First line starts with Subject:, body 4-7 sentences, clear next step.
- Status: PASS

8) Health score deterministic behavior
- Steps:
  - Refresh health score on same lead repeatedly.
  - Test with Won stage.
- Expected:
  - Numeric score always computed locally.
  - Won stage yields 100.
- Status: PASS

9) Health reasoning fallback on model/API failure
- Steps:
  - Remove/invalid GEMINI_API_KEY and refresh health score.
- Expected:
  - Numeric score still returned.
  - Fallback reasoning string returned.
- Status: PASS

10) Kanban invalid transition handling
- Steps:
  - Try drag from won to earlier stage.
- Expected:
  - Drop ignored client-side; no runtime crash.
- Status: PASS

11) Lead list consistency under rapid actions
- Steps:
  - Quickly apply filters, create/delete leads, switch views.
- Expected:
  - No stale row reappearance from out-of-order fetch responses.
- Status: PASS (request sequencing fix applied)

## Known Operational Preconditions

- Provide `GEMINI_API_KEY` in the local backend environment when validating live AI behavior.
- database migration 011_create_ai_outputs.sql must be applied.
- JWT-authenticated user session required for /api/ai endpoints.

## Notes

- AI outputs are suggestions only; no automatic CRM writes.
- Follow-up text is not cached by design.
