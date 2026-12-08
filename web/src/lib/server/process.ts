import { spawn } from "node:child_process";

export const OUTPUT_CAP = 64 * 1024;

export interface ProcessResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  truncated: boolean;
  timeMs: number;
  spawnError?: string;
}

function killTree(pid: number | undefined) {
  if (!pid) return;
  if (process.platform === "win32") {
    try {
      spawn("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
    } catch {}
  } else {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
  }
}

export function runProcess(
  command: string,
  args: string[],
  options: { cwd?: string; stdin?: string; timeoutMs: number; cap?: number },
): Promise<ProcessResult> {
  const cap = options.cap ?? OUTPUT_CAP;
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = "";
    let stderr = "";
    let truncated = false;
    let timedOut = false;
    let settled = false;

    const child = spawn(command, args, {
      cwd: options.cwd,
      windowsHide: true,
      detached: process.platform !== "win32",
    });

    const finish = (exitCode: number | null, spawnError?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode, timedOut, truncated, timeMs: Date.now() - started, spawnError });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child.pid);
      setTimeout(() => finish(null), 500);
    }, options.timeoutMs);

    const append = (which: "out" | "err", chunk: Buffer) => {
      const text = chunk.toString("utf8").replace(/\r\n/g, "\n");
      const current = which === "out" ? stdout : stderr;
      if (current.length >= cap) {
        if (!truncated) {
          truncated = true;
          killTree(child.pid);
        }
        return;
      }
      const next = (current + text).slice(0, cap);
      if (current.length + text.length > cap && !truncated) {
        truncated = true;
        killTree(child.pid);
      }
      if (which === "out") stdout = next;
      else stderr = next;
    };

    child.stdout.on("data", (c: Buffer) => append("out", c));
    child.stderr.on("data", (c: Buffer) => append("err", c));
    child.on("error", (err) => finish(null, err.message));
    child.on("close", (code) => finish(code));

    child.stdin.on("error", () => {});
    if (options.stdin) child.stdin.write(options.stdin);
    child.stdin.end();
  });
}
