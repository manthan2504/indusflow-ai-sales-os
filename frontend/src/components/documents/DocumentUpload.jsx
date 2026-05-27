"use client";

import { useState } from "react";
import { DocumentCategorySelect } from "./DocumentCategorySelect";
import { toast } from "sonner";

export function DocumentUpload({ disabled, blocked, onUpload }) {
  const [files, setFiles] = useState([]);
  const [category, setCategory] = useState("other");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  return (
    <div className="panel p-4">
      <h3 className="text-sm font-semibold">Upload Documents</h3>
      <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
        <DocumentCategorySelect value={category} onChange={setCategory} />
        <input
          className="input-ui p-2 text-sm md:col-span-2"
          placeholder="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <input
        type="file"
        multiple
        className="mt-3 block w-full text-sm text-[var(--text-secondary)]"
        onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
        disabled={disabled || blocked}
      />
      {error ? <p className="mt-2 text-xs text-[var(--critical)]">{error}</p> : null}
      {blocked ? <p className="mt-2 text-xs text-[var(--critical)]">Maximum 20 files reached for this entity.</p> : null}
      <button
        className="btn-primary mt-3 px-3 py-2 text-sm disabled:opacity-50"
        disabled={disabled || blocked || submitting || files.length === 0}
        onClick={async () => {
          setSubmitting(true);
          setError("");
          try {
            await onUpload({ files, category, description: description.trim() });
            setFiles([]);
            setDescription("");
            toast.success("File uploaded");
          } catch (err) {
            setError(err.message ?? "Upload failed");
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {submitting ? "Uploading..." : `Upload (${files.length})`}
      </button>
    </div>
  );
}
