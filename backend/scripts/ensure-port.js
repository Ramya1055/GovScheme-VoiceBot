#!/usr/bin/env node
/**
 * Frees the API port before start (macOS/Linux) so npm start does not hit EADDRINUSE
 * when an old node process is still bound to the same port.
 */
const { execSync } = require("child_process");

const port = Number(process.env.PORT || 3001);
if (!Number.isFinite(port) || port < 1) process.exit(0);

if (process.platform === "win32") {
  process.exit(0);
}

try {
  const out = execSync(`lsof -ti :${port}`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const pids = [...new Set(out.trim().split(/\s+/).filter(Boolean))];
  for (const pid of pids) {
    const n = Number(pid);
    if (n > 0 && n !== process.pid) {
      try {
        process.kill(n, "SIGTERM");
      } catch (_) {
        /* ignore */
      }
    }
  }
} catch (_) {
  /* nothing listening */
}

process.exit(0);
