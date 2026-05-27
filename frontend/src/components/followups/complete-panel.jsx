"use client";

import { useMemo, useState } from "react";
import { FOLLOWUP_PRIORITIES, FOLLOWUP_TYPES } from "./followup-utils";

function dateAfterDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function CompletePanel({ onDone }) {
  const [outcome, setOutcome] = useState("");
  const [scheduleNext, setScheduleNext] = useState(true);
  const [next, setNext] = useState({ type: "call", due_date: dateAfterDays(3), priority: "medium", title: "" });
  const canSubmit = useMemo(() => !scheduleNext || Boolean(next.due_date), [next.due_date, scheduleNext]);

  return (
    <div className="panel mt-2 bg-[var(--background)] p-3">
      <label className="text-xs font-medium">What happened? (optional)</label>
      <textarea className="input-ui mt-1 w-full px-3 py-2 text-sm" rows={3} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
      <label className="mt-2 flex items-center gap-2 text-xs">
        <input type="checkbox" checked={scheduleNext} onChange={(e) => setScheduleNext(e.target.checked)} />
        Schedule next follow-up
      </label>
      {scheduleNext ? (
        <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-4">
          <input className="input-ui px-3 py-2 text-sm" placeholder="Next title (optional)" value={next.title} onChange={(e) => setNext((prev) => ({ ...prev, title: e.target.value }))} />
          <select className="input-ui px-3 py-2 text-sm" value={next.type} onChange={(e) => setNext((prev) => ({ ...prev, type: e.target.value }))}>
            {FOLLOWUP_TYPES.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
          </select>
          <input type="date" className="input-ui px-3 py-2 text-sm" value={next.due_date} onChange={(e) => setNext((prev) => ({ ...prev, due_date: e.target.value }))} />
          <select className="input-ui px-3 py-2 text-sm" value={next.priority} onChange={(e) => setNext((prev) => ({ ...prev, priority: e.target.value }))}>
            {FOLLOWUP_PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
          </select>
        </div>
      ) : null}
      <button type="button" disabled={!canSubmit} className="btn-primary mt-3 px-4 py-2 text-sm font-medium disabled:opacity-60" onClick={() => onDone({ outcome, scheduleNext, next })}>Done</button>
    </div>
  );
}