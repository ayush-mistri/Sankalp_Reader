import fs from "node:fs";
import path from "node:path";

if (process.platform !== "win32") {
  process.exit(0);
}

const targetPath = path.join(
  process.cwd(),
  "node_modules",
  "next",
  "dist",
  "lib",
  "fs",
  "rename.js"
);

if (!fs.existsSync(targetPath)) {
  process.exit(0);
}

const content = fs.readFileSync(targetPath, "utf8");
if (content.includes("Atomics.wait")) {
  process.exit(0);
}

const anchor = "        // Attempt again\n        return renameSyncWithRetry(source, target, startTime, retryTimeout, attempt + 1);";
const crlfAnchor = anchor.replace(/\n/g, "\r\n");

const matched = content.includes(crlfAnchor)
  ? crlfAnchor
  : content.includes(anchor)
    ? anchor
    : null;

if (!matched) {
  process.exit(0);
}

const eol = matched.includes("\r\n") ? "\r\n" : "\n";
const replacement = [
  "        // Yield briefly on Windows so Defender / file-watcher locks clear between retries",
  "        try {",
  "            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(25, attempt + 5));",
  "        } catch {}",
  matched,
].join(eol);

fs.writeFileSync(targetPath, content.replace(matched, replacement), "utf8");
