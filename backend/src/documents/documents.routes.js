import { Router } from "express";
import multer from "multer";
import path from "path";
import { HttpError } from "../utils/http-error.js";
import { ALLOWED_EXTENSIONS, MAX_FILE_SIZE_BYTES } from "./documents.constants.js";
import { deleteDocument, downloadDocument, listDocuments, uploadDocuments } from "./documents.controller.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 20
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").slice(1).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new HttpError(400, `Unsupported file type: ${ext || "unknown"}`, "INVALID_FILE_TYPE"));
      return;
    }
    cb(null, true);
  }
});

router.get("/:id/download", downloadDocument);
router.post(
  "/:entityType/:entityId",
  (req, res, next) => {
    upload.array("files", 20)(req, res, (err) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        next(new HttpError(400, "File exceeds 25MB limit", "FILE_TOO_LARGE"));
        return;
      }
      next(err);
    });
  },
  uploadDocuments
);
router.get("/:entityType/:entityId", listDocuments);
router.delete("/:id", deleteDocument);

export default router;
