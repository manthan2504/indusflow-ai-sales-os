"use client";

const MAP = {
  new: ["qualified", "lost"],
  qualified: ["proposal_sent", "lost"],
  proposal_sent: ["negotiation", "qualified", "lost"],
  negotiation: ["won", "lost", "proposal_sent"],
  won: [],
  lost: ["new"]
};

export function StageSelector({ currentStage, onSelect, disabled }) {
  const allowed = MAP[currentStage] ?? [];
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-[var(--text-secondary)]">Move to:</span>
      <select
        disabled={disabled || !allowed.length}
        className="input-ui px-3 py-2 text-sm"
        defaultValue=""
        onChange={(e) => {
          if (e.target.value) onSelect(e.target.value);
          e.target.value = "";
        }}
      >
        <option value="" disabled>Select stage</option>
        {allowed.map((stage) => (
          <option key={stage} value={stage}>{stage}</option>
        ))}
      </select>
    </div>
  );
}
