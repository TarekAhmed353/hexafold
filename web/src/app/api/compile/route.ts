import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CompileResponse, Execution, Language } from "@/lib/types";
import { runHexc } from "@/lib/server/hexc";
import { javaClassName } from "@/lib/server/java";
import { runLocal } from "@/lib/server/local-runner";
import { runJdoodle } from "@/lib/server/jdoodle-runner";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_CODE_BYTES = 64 * 1024;
const LANGUAGES: Language[] = ["c", "cpp", "java"];

async function timedRoundTrip(run: () => Promise<Execution>): Promise<Execution> {
  const started = performance.now();
  const result = await run();
  return { ...result, timeMs: Math.round(performance.now() - started) };
}

function badRequest(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  let body: { language?: unknown; code?: unknown; stdin?: unknown };
  try {
    body = await request.json();
  } catch {
    return badRequest("Request body must be JSON.");
  }

  const language = body.language as Language;
  if (!LANGUAGES.includes(language)) return badRequest("language must be c, cpp or java.");
  if (typeof body.code !== "string") return badRequest("code must be a string.");
  const code = body.code;
  const stdin = typeof body.stdin === "string" ? body.stdin : "";
  if (Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) return badRequest("Code is larger than 64 KB.", 413);
  if (Buffer.byteLength(stdin, "utf8") > MAX_CODE_BYTES) return badRequest("Input is larger than 64 KB.", 413);

  const dir = await mkdtemp(path.join(tmpdir(), "hexafold-"));
  try {
    const className = language === "java" ? javaClassName(code) : "";
    const fileName = language === "java" ? `${className}.java` : language === "c" ? "main.c" : "main.cpp";
    const sourceFile = path.join(dir, fileName);
    await writeFile(sourceFile, code, "utf8");

    const useJdoodle = Boolean(process.env.VERCEL);
    const execution: Promise<Execution> = useJdoodle
      ? timedRoundTrip(() => runJdoodle(language, code, stdin))
      : runLocal(language, dir, sourceFile, className, stdin);

    const [hexc, result] = await Promise.all([runHexc(language, sourceFile), execution]);
    const response: CompileResponse = {
      phases: hexc.phases,
      phasesError: hexc.error,
      execution: result,
    };
    return Response.json(response);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
