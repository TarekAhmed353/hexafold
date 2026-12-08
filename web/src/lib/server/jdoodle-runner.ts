import type { Execution, ExecutionStatus, Language } from "@/lib/types";

export const JDOODLE_URL = "https://api.jdoodle.com/v1/execute";

export const JDOODLE_LANGUAGES: Record<Language, { language: string; versionIndex: string; version: string }> = {
  c: { language: "c", versionIndex: "7", version: "GCC 15.2.1" },
  cpp: { language: "cpp", versionIndex: "7", version: "GCC 15.2.1" },
  java: { language: "java", versionIndex: "6", version: "JDK 26.0.2" },
};

export const LIMIT_MESSAGE = "Daily online run limit reached. Phases still work; run locally for unlimited output.";

export interface JdoodleBody {
  output?: string | null;
  statusCode?: number;
  memory?: string | number | null;
  cpuTime?: string | number | null;
  error?: string | null;
  isCompiled?: boolean;
  isExecutionSuccess?: boolean;
}

const TIMEOUT_LINE = /JDoodle\s*-\s*Timeout|^\s*Timeout|time limit exceeded|execution timed out/i;
const C_COMPILE_ERROR = /^\S*\.(?:c|cpp|cc|cxx|h|hpp)(?::\d+)+: (?:fatal )?error:|undefined reference to|ld returned \d+ exit status|collect2: error/m;
const JAVA_COMPILE_ERROR = /^\S*\.java:\d+: error:|^error: (?:class|cannot|no source|invalid)|could not find or load main class|^\d+ errors?$/im;
const RUNTIME_ERROR_LINE = /Exception in thread "|^\s*Exception in |Segmentation fault|core dumped|Command terminated by signal|terminate called after|Floating point exception|^Aborted|non-zero exit status|Caused by: /;

function unavailable(message: string, timeMs = 0): Execution {
  return { status: "runtime_error", stdout: "", stderr: "", exitCode: null, timeMs, runner: "jdoodle", note: message, unavailable: true };
}

function isLimitText(text: string) {
  return /daily limit|credit|quota|limit (?:has been )?reached|too many requests/i.test(text);
}

function splitAtFirst(lines: string[], pattern: RegExp) {
  const index = lines.findIndex((l) => pattern.test(l));
  if (index < 0) return null;
  return { before: lines.slice(0, index).join("\n"), after: lines.slice(index).join("\n") };
}

export function classifyOutput(language: Language, raw: string, flags: Pick<JdoodleBody, "isCompiled" | "isExecutionSuccess"> = {}) {
  const output = raw.replace(/\r\n/g, "\n");
  const lines = output.split("\n");
  const compileError = language === "java" ? JAVA_COMPILE_ERROR : C_COMPILE_ERROR;

  if (flags.isCompiled === false || compileError.test(output)) {
    return { status: "compile_error" as ExecutionStatus, stdout: "", stderr: output.trim() };
  }
  const timeout = splitAtFirst(lines, TIMEOUT_LINE);
  if (timeout) {
    return {
      status: "timeout" as ExecutionStatus,
      stdout: timeout.before,
      stderr: `${timeout.after.trim()}\nTime limit exceeded: JDoodle stopped the program.`.trim(),
    };
  }
  const runtime = splitAtFirst(lines, RUNTIME_ERROR_LINE);
  if (runtime) {
    return { status: "runtime_error" as ExecutionStatus, stdout: runtime.before, stderr: runtime.after.trim() };
  }
  if (flags.isExecutionSuccess === false) {
    return { status: "runtime_error" as ExecutionStatus, stdout: output, stderr: "The program did not finish successfully." };
  }
  return { status: "ok" as ExecutionStatus, stdout: output, stderr: "" };
}

export function cpuMs(value: JdoodleBody["cpuTime"]) {
  const seconds = typeof value === "number" ? value : parseFloat(value ?? "");
  const ms = Number.isFinite(seconds) ? Math.round(seconds * 1000) : 0;
  return ms > 0 ? ms : undefined;
}

export function mapJdoodleResponse(language: Language, httpStatus: number, body: JdoodleBody | null, elapsedMs: number): Execution {
  const errorText = body?.error ?? "";
  if (httpStatus === 429 || body?.statusCode === 429 || (errorText && isLimitText(errorText))) {
    return unavailable(LIMIT_MESSAGE, elapsedMs);
  }
  if (httpStatus === 401 || httpStatus === 403 || body?.statusCode === 401) {
    return unavailable("JDoodle did not accept the client ID or secret. Check JDOODLE_CLIENT_ID and JDOODLE_CLIENT_SECRET in the Vercel project settings.", elapsedMs);
  }
  if (httpStatus < 200 || httpStatus >= 300 || errorText || !body) {
    const detail = errorText || `HTTP ${httpStatus}`;
    return unavailable(`JDoodle could not run the program (${detail}). The compiler phases above still work.`, elapsedMs);
  }
  const result = classifyOutput(language, body.output ?? "", body);
  const cpu = cpuMs(body.cpuTime);
  return {
    ...result,
    exitCode: result.status === "ok" ? 0 : null,
    timeMs: elapsedMs,
    ...(cpu === undefined ? {} : { cpuMs: cpu }),
    runner: "jdoodle",
  };
}

export async function runJdoodle(
  language: Language,
  code: string,
  stdin: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Execution> {
  const clientId = process.env.JDOODLE_CLIENT_ID;
  const clientSecret = process.env.JDOODLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return unavailable("Online runner is not configured: JDOODLE_CLIENT_ID and JDOODLE_CLIENT_SECRET are missing. The compiler phases above still work.");
  }
  const target = JDOODLE_LANGUAGES[language];
  const started = Date.now();
  try {
    const response = await fetchImpl(JDOODLE_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clientId,
        clientSecret,
        script: code,
        stdin,
        language: target.language,
        versionIndex: target.versionIndex,
      }),
      signal: AbortSignal.timeout(25000),
    });
    const text = await response.text();
    let body: JdoodleBody | null = null;
    try {
      body = JSON.parse(text) as JdoodleBody;
    } catch {
      body = text ? { error: text.slice(0, 200) } : null;
    }
    return mapJdoodleResponse(language, response.status, body, Date.now() - started);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return unavailable(`Could not reach JDoodle (${reason}). The compiler phases above still work.`, Date.now() - started);
  }
}
