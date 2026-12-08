import { access, chmod, copyFile, constants } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Language, Phases } from "@/lib/types";
import { runProcess } from "./process";

const BINARY = process.platform === "win32" ? "hexc.exe" : "hexc";

async function exists(file: string) {
  try {
    await access(file, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function findBinary(): Promise<string | null> {
  const candidates = [
    path.join(process.cwd(), "bin", BINARY),
    path.join(process.cwd(), "web", "bin", BINARY),
    path.join(process.cwd(), "..", "compiler", BINARY),
  ];
  for (const file of candidates) {
    if (await exists(file)) return file;
  }
  return null;
}

async function executableCopy(file: string): Promise<string> {
  const target = path.join(tmpdir(), `hexafold-${BINARY}`);
  if (!(await exists(target))) {
    await copyFile(file, target);
    await chmod(target, 0o755);
  }
  return target;
}

export async function runHexc(
  language: Language,
  file: string,
): Promise<{ phases: Phases | null; error?: string }> {
  const binary = await findBinary();
  if (!binary) {
    return { phases: null, error: "The hexc compiler binary was not found in web/bin. Run npm run dev or npm run build to build it." };
  }
  const args = ["--lang", language, "--json", file];
  let result = await runProcess(binary, args, { timeoutMs: 10000, cap: 32 * 1024 * 1024 });
  if (result.spawnError && process.platform !== "win32") {
    const copy = await executableCopy(binary);
    result = await runProcess(copy, args, { timeoutMs: 10000, cap: 32 * 1024 * 1024 });
  }
  if (result.spawnError) return { phases: null, error: `Could not start hexc: ${result.spawnError}` };
  if (result.timedOut) return { phases: null, error: "hexc took too long and was stopped." };
  try {
    const json = JSON.parse(result.stdout);
    if (!json.phases) return { phases: null, error: json.error ?? "hexc returned no phases." };
    return { phases: json.phases as Phases };
  } catch {
    return { phases: null, error: `hexc returned invalid output (exit code ${result.exitCode}). ${result.stderr}`.trim() };
  }
}
