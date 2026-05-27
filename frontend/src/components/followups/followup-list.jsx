"use client";

import { useMemo, useState } from "react";
import { CompletePanel } from "./complete-panel";
import { FollowupCard } from "./followup-card";
import { FOLLOWUP_TYPES, getPriorityWeight } from "./followup-utils";

function activeSort(a, b) {
  const aOver = a.effective_status === "overdue" ? 1 : 0;
  const bOver = b.effective_status === "overdue" ? 1 : 0;
  if (aOver !== bOver) return bOver - aOver;
  if (a.due_date !== b.due_date) return String(a.due_date).localeCompare(String(b.due_date));
  return getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
}

export function FollowupList({ items, onComplete, onCancel, onDelete }) {
  const [filter, setFilter] = useState("active");
  const [typeFilter, setTypeFilter] = useState("all");
  const [expandedCompleted, setExpandedCompleted] = useState(false);
  const [activeCompleteId, setActiveCompleteId] = useState("");
  const [activeCancelId, setActiveCancelId] = useState("");
  const [activeDeleteId, setActiveDeleteId] = useState("");

  const typedItems = useMemo(() => {
    let list = [...items];
    if (typeFilter !== "all") list = list.filter((item) => item.type === typeFilter);
    return list;
  }, [items, typeFilter]);

  const activePool = typedItems.filter((item) => ["pending", "overdue"].includes(item.effective_status)).sort(activeSort);
  const completedPool = typedItems.filter((item) => item.status === "completed").sort((a, b) => String(b.completed_at ?? "").localeCompare(String(a.completed_at ?? "")));
  const cancelledPool = typedItems.filter((item) => item.status === "cancelled").sort((a, b) => String(b.updated_at ?? b.created_at ?? "").localeCompare(String(a.updated_at ?? a.created_at ?? "")));

  const activeItems = filter === "overdue"
    ? activePool.filter((item) => item.effective_status === "overdue")
    : filter === "completed" || filter === "cancelled"
      ? []
      : activePool;
  const completedItems = filter === "completed" ? completedPool : completedPool.slice(0, 5);
  const cancelledItems = filter === "cancelled" ? cancelledPool : filter === "all" ? cancelledPool : [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[
          ["all", "All"],
          ["active", "Active"],
          ["overdue", "Overdue"],
          ["completed", "Completed"],
          ["cancelled", "Cancelled"]
        ].map(([value, label]) => (
          <button key={value} type="button" className={`rounded-full px-3 py-1 text-xs ${filter === value ? "bg-[var(--anchor)] text-white" : "bg-[var(--background)]"}`} onClick={() => setFilter(value)}>{label}</button>
        ))}
        <select className="input-ui px-2 py-1 text-xs" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">All types</option>
          {FOLLOWUP_TYPES.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
        </select>
      </div>

      <div className="space-y-2">
        {activeItems.map((item) => (
          <div key={item.id} className="group">
            <FollowupCard item={item} checked={activeCompleteId === item.id || item.status === "completed"} onCompleteClick={() => setActiveCompleteId((prev) => prev === item.id ? "" : item.id)} onCancel={() => setActiveCancelId((prev) => prev === item.id ? "" : item.id)} onDelete={() => setActiveDeleteId((prev) => prev === item.id ? "" : item.id)} />
            {activeCancelId === item.id ? (
              <div className="panel mt-2 bg-[var(--background)] p-2 text-sm">
                <p>Cancel this follow-up?</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setActiveCancelId("")}>No</button>
                  <button type="button" className="btn-secondary px-2 py-1 text-xs text-[var(--critical)]" onClick={() => { void onCancel(item); setActiveCancelId(""); }}>Yes, cancel</button>
                </div>
              </div>
            ) : null}
            {activeCompleteId === item.id ? (
              <CompletePanel onDone={(payload) => {
                void onComplete(item, payload);
                setActiveCompleteId("");
              }} />
            ) : null}
            {activeDeleteId === item.id ? (
              <div className="panel mt-2 bg-[var(--background)] p-2 text-sm">
                <p>Delete this follow-up permanently?</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setActiveDeleteId("")}>No</button>
                  <button type="button" className="btn-secondary px-2 py-1 text-xs text-[var(--critical)]" onClick={() => { void onDelete?.(item); setActiveDeleteId(""); }}>Yes, delete</button>
                </div>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      {filter !== "completed" ? (
        <div className="pt-2">
          <button type="button" className="text-sm text-[var(--primary)]" onClick={() => setExpandedCompleted((prev) => !prev)}>{expandedCompleted ? "Hide completed" : "Show completed"} ({completedPool.length})</button>
          {expandedCompleted ? (
            <div className="mt-2 space-y-2">
              {completedItems.map((item) => <FollowupCard key={item.id} item={item} checked onCompleteClick={() => {}} onCancel={() => {}} onDelete={() => onDelete?.(item)} />)}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="pt-2 text-xs text-[var(--text-secondary)]">Showing completed follow-ups ({completedPool.length})</div>
      )}

      {filter === "completed" ? (
        <div className="space-y-2">
          {completedItems.map((item) => <FollowupCard key={item.id} item={item} checked onCompleteClick={() => {}} onCancel={() => {}} onDelete={() => onDelete?.(item)} />)}
        </div>
      ) : null}

      {cancelledItems.length ? (
        <div className="space-y-2">
          {cancelledItems.map((item) => <FollowupCard key={item.id} item={item} checked={false} onCompleteClick={() => {}} onCancel={() => {}} onDelete={() => onDelete?.(item)} />)}
        </div>
      ) : null}
    </div>
  );
}
