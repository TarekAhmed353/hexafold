import type { Execution, ExecutionStatus, Language } from "@/lib/types";
import { javaClassName, renameJavaClass } from "./java";

const LANGUAGE_IDS: Record<Language, number> = {
  c: 50,
  cpp: 54,
  java: 62,
};

interface Judge0Result {
  token?: string;
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  exit_code?: number | null;
  time?: string | null;
  status?: { id: number; description: string };
}

const encode = (text: string) => Buffer.from(text, "utf8").toString("base64");
const decode = (text?: string | null) => (text ? Buffer.from(text, "base64").toString("utf8") : "");

function mapStatus(id: number): ExecutionStatus {
  if (id === 3 || id === 4) return "ok";
  if (id === 5) return "timeout";
  if (id === 6) return "compile_error";
  return "runtime_error";
}

function failure(message: string, timeMs = 0): Execution {
  return { status: "runtime_error", stdout: "", stderr: message, exitCode: null, timeMs, runner: "judge0" };
}

export async function runJudge0(language: Language, code: string, stdin: string): Promise<Execution> {
  const key = process.env.JUDGE0_API_KEY;
  const host = process.env.JUDGE0_HOST || "judge0-ce.p.rapidapi.com";
  if (!key) {
    return failure("Online runner is not configured: JUDGE0_API_KEY is missing. The compiler phases above still work.");
  }

  let source = code;
  let note: string | undefined;
  if (language === "java") {
    const name = javaClassName(code);
    if (name !== "Main") {
      source = renameJavaClass(code, name, "Main");
      note = `Note: Judge0 runs Java as class Main, so class ${name} was renamed to Main for this run.`;
    }
  }

  const headers = {
    "content-type": "application/json",
    "x-rapidapi-key": key,
    "x-rapidapi-host": host,
  };
  const started = Date.now();
  try {
    const response = await fetch(`https://${host}/submissions?base64_encoded=true&wait=true`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        source_code: encode(source),
        language_id: LANGUAGE_IDS[language],
        stdin: encode(stdin),
        cpu_time_limit: 5,
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) {
      const body = await response.text();
      const hint =
        response.status === 429
          ? "The daily Judge0 limit was reached. Try again tomorrow."
          : response.status === 401 || response.status === 403
            ? "The Judge0 API key was rejected."
            : `Judge0 returned HTTP ${response.status}.`;
      return failure(`${hint}\n${body.slice(0, 300)}`.trim(), Date.now() - started);
    }
    let result = (await response.json()) as Judge0Result;

    for (let i = 0; i < 10 && result.token && result.status && result.status.id <= 2; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const poll = await fetch(`https://${host}/submissions/${result.token}?base64_encoded=true`, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (!poll.ok) break;
      result = (await poll.json()) as Judge0Result;
    }

    const statusId = result.status?.id ?? 13;
    const status = mapStatus(statusId);
    let stderr = decode(result.stderr);
    const compileOutput = decode(result.compile_output);
    if (status === "compile_error") stderr = compileOutput || stderr;
    const message = decode(result.message);
    if (status === "timeout") stderr = `${stderr}${stderr ? "\n" : ""}Time limit exceeded: the program ran longer than 5 seconds and was stopped.`;
    else if (status === "runtime_error" && message) stderr = `${stderr}${stderr ? "\n" : ""}${message}`;
    if (status === "runtime_error" && !stderr && result.status) stderr = result.status.description;

    return {
      status,
      stdout: decode(result.stdout),
      stderr,
      exitCode: result.exit_code ?? (status === "ok" ? 0 : null),
      timeMs: result.time ? Math.round(parseFloat(result.time) * 1000) : Date.now() - started,
      runner: "judge0",
      note,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return failure(`Could not reach Judge0 (${reason}). The compiler phases above still work.`, Date.now() - started);
  }
}
