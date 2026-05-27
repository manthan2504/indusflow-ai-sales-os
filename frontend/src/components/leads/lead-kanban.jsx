"use client";

import { StatusBadge } from "@/components/common/status-badge";

const STAGES = ["new", "qualified", "proposal_sent", "negotiation", "won", "lost"];
const ALLOWED_TRANSITIONS = {
  new: ["qualified", "lost"],
  qualified: ["proposal_sent", "lost"],
  proposal_sent: ["negotiation", "qualified", "lost"],
  negotiation: ["won", "lost", "proposal_sent"],
  won: [],
  lost: ["new"]
};

function canMove(fromStage, toStage) {
  if (!fromStage || !toStage) return false;
  if (fromStage === toStage) return false;
  return (ALLOWED_TRANSITIONS[fromStage] ?? []).includes(toStage);
}

export function LeadKanban({ leads, onMove }) {
  const buckets = STAGES.reduce((acc, stage) => {
    acc[stage] = leads.filter((lead) => lead.status === stage);
    return acc;
  }, {});

  function valueTotal(items) {
    return items.reduce((sum, item) => sum + Number(item.estimated_value ?? 0), 0);
  }

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-6">
      {STAGES.map((stage) => (
        <div
          key={stage}
          className="panel p-3"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const leadId = e.dataTransfer.getData("text/plain");
            const fromStage = e.dataTransfer.getData("application/x-lead-stage");
            if (!leadId || !canMove(fromStage, stage)) return;
            onMove(leadId, stage);
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <StatusBadge status={stage} />
            <span className="chip-mono text-[var(--text-secondary)]">{buckets[stage].length}</span>
          </div>
          <p className="chip-mono mb-2 text-[var(--text-secondary)]">Total: {valueTotal(buckets[stage])}</p>
          <div className="space-y-2">
            {buckets[stage].map((lead) => (
              <div
                key={lead.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", lead.id);
                  e.dataTransfer.setData("application/x-lead-stage", lead.status);
                }}
                className="panel cursor-move rounded-lg bg-[var(--background)] p-2"
              >
                <p className="text-sm font-medium">{lead.title}</p>
                <p className="text-xs text-[var(--text-secondary)]">{lead.company_name ?? "No company"}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
