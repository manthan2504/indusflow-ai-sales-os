import { DocumentCard } from "./DocumentCard";

export function DocumentList({ items, currentUserId, currentUserRole, onDownload, onDelete }) {
  if (!items.length) {
    return <p className="text-sm text-[var(--text-secondary)]">No documents uploaded yet</p>;
  }
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <DocumentCard
          key={item.id}
          item={item}
          canDelete={item.uploaded_by === currentUserId || currentUserRole === "admin"}
          onDownload={onDownload}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
