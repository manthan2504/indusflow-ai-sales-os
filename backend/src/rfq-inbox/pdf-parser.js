import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseBodyTableItems } from "./body-table-parser.js";

function getBundledPythonPath() {
  const homeDir = os.homedir();
  return path.join(
    homeDir,
    ".cache",
    "codex-runtimes",
    "codex-primary-runtime",
    "dependencies",
    "python",
    "python.exe"
  );
}

function extractPdfText(buffer) {
  return new Promise((resolve, reject) => {
    const pythonPath = getBundledPythonPath();
    const scriptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "pdf_extract.py");
    const child = spawn(pythonPath, [scriptPath], {
      stdio: ["pipe", "pipe", "pipe"]
    });

    const stdout = [];
    const stderr = [];

    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(Buffer.concat(stderr).toString("utf8") || "PDF extraction failed"));
        return;
      }
      resolve(Buffer.concat(stdout).toString("utf8"));
    });

    child.stdin.write(buffer);
    child.stdin.end();
  });
}

export async function parsePdfBuffer(buffer) {
  const text = await extractPdfText(buffer);
  return parseBodyTableItems(text, text);
}
