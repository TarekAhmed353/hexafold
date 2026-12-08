import path from "node:path";
import type { Execution, Language } from "@/lib/types";
import { runProcess } from "./process";

const COMPILE_TIMEOUT = 10000;
const RUN_TIMEOUT = 5000;

export async function runLocal(
  language: Language,
  dir: string,
  sourceFile: string,
  className: string,
  stdin: string,
): Promise<Execution> {
  const exe = path.join(dir, process.platform === "win32" ? "prog.exe" : "prog");
  let compiler: string;
  let compileArgs: string[];
  let runCommand: string;
  let runArgs: string[];

  if (language === "java") {
    compiler = "javac";
    compileArgs = ["-encoding", "UTF-8", "-d", dir, sourceFile];
    runCommand = "java";
    runArgs = ["-cp", dir, className];
  } else {
    compiler = language === "c" ? "gcc" : "g++";
    compileArgs = [sourceFile, "-o", exe];
    runCommand = exe;
    runArgs = [];
  }

  const compiled = await runProcess(compiler, compileArgs, { cwd: dir, timeoutMs: COMPILE_TIMEOUT });
  if (compiled.spawnError) {
    return {
      status: "compile_error",
      stdout: "",
      stderr: `Could not start ${compiler}: ${compiled.spawnError}. Is it installed and on PATH?`,
      exitCode: null,
      timeMs: compiled.timeMs,
      runner: "local",
    };
  }
  if (compiled.timedOut) {
    return {
      status: "timeout",
      stdout: "",
      stderr: `Compilation took longer than ${COMPILE_TIMEOUT / 1000} seconds and was stopped.`,
      exitCode: null,
      timeMs: compiled.timeMs,
      runner: "local",
    };
  }
  if (compiled.exitCode !== 0) {
    return {
      status: "compile_error",
      stdout: compiled.stdout,
      stderr: cleanPaths(compiled.stderr, dir),
      exitCode: compiled.exitCode,
      timeMs: compiled.timeMs,
      runner: "local",
    };
  }

  const ran = await runProcess(runCommand, runArgs, { cwd: dir, stdin, timeoutMs: RUN_TIMEOUT });
  if (ran.timedOut) {
    return {
      status: "timeout",
      stdout: ran.stdout,
      stderr: `${ran.stderr}${ran.stderr ? "\n" : ""}Time limit exceeded: the program ran longer than ${RUN_TIMEOUT / 1000} seconds and was stopped.`,
      exitCode: null,
      timeMs: ran.timeMs,
      runner: "local",
    };
  }
  let stderr = ran.stderr;
  if (ran.truncated) stderr += `${stderr ? "\n" : ""}Output was cut at 64 KB.`;
  if (ran.spawnError) stderr += `${stderr ? "\n" : ""}Could not start the program: ${ran.spawnError}`;
  return {
    status: ran.exitCode === 0 && !ran.spawnError ? "ok" : "runtime_error",
    stdout: ran.stdout,
    stderr,
    exitCode: ran.exitCode,
    timeMs: ran.timeMs,
    runner: "local",
  };
}

function cleanPaths(text: string, dir: string) {
  return text.split(dir + path.sep).join("").split(dir).join("");
}
