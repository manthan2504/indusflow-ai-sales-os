import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

function resolveUploadsRoot() {
  const cwd = process.cwd();
  if (path.basename(cwd) === "backend") {
    return path.resolve(cwd, "uploads/documents");
  }
  return path.resolve(cwd, "backend/uploads/documents");
}

const uploadsRoot = resolveUploadsRoot();

export function sanitizeFileName(originalName) {
  const cleaned = String(originalName ?? "file")
    .replace(/[^\w.\- ]+/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return cleaned || "file";
}

export async function saveDocumentFile({ entityType, entityId, originalName, buffer }) {
  const safeName = sanitizeFileName(originalName);
  const key = `${entityType}/${entityId}/${randomUUID()}-${safeName}`;
  const targetPath = path.join(uploadsRoot, key);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer);
  return { storageKey: key, fileName: safeName };
}

export async function readDocumentFile(storageKey) {
  return fs.readFile(path.join(uploadsRoot, storageKey));
}

export async function deleteDocumentFile(storageKey) {
  await fs.unlink(path.join(uploadsRoot, storageKey));
}
