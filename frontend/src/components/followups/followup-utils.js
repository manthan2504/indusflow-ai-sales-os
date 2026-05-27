export const FOLLOWUP_TYPES = ["call", "email", "whatsapp", "meeting", "send_quote", "send_document", "site_visit", "other"];
export const FOLLOWUP_PRIORITIES = ["low", "medium", "high", "urgent"];

export function getPriorityWeight(priority) {
  if (priority === "urgent") return 4;
  if (priority === "high") return 3;
  if (priority === "medium") return 2;
  return 1;
}

export function formatDueLabel(dueDate) {
  const target = new Date(dueDate);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  if (targetDay.getTime() === today.getTime()) return "Today";
  if (targetDay.getTime() === tomorrow.getTime()) return "Tomorrow";
  return target.toLocaleDateString();
}

export function getInitials(name) {
  if (!name) return "?";
  return name.split(" ").map((part) => part.trim()[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}

export function isOverdue(item) {
  return item.effective_status === "overdue";
}