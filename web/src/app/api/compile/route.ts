import { NextRequest, NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CompileResult, SourceLanguage } from "@/lib/types";
import { compileInTypeScript } from "@/lib/compiler";
import { AstNode } from "@/lib/compiler/parser";
import { interpretAst } from "@/lib/compiler/interpreter";

const execFileAsync = promisify(execFile);
const ALLOWED_LANGS = new Set<SourceLanguage>(["c", "cpp", "java", "minicc"]);

function getRepoRoot(): string {
  return path.resolve(process.cwd(), "..");
}

function getCompilerBinaryPath(): string {
  const binaryName = process.platform === "win32" ? "hexafold.exe" : "hexafold";
  return path.join(getRepoRoot(), binaryName);
}

async function getNewestMtimeMs(dir: string): Promise<number> {
  let newest = 0;
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const sub = await getNewestMtimeMs(full);
        if (sub > newest) newest = sub;
      } else if (/\.(l|y|c|h)$/.test(entry.name)) {
        const st = await fs.stat(full);
        if (st.mtimeMs > newest) newest = st.mtimeMs;
      }
    }
  } catch {
    return 0;
  }
  return newest;
}

async function runFirstAvailable(
  candidates: string[],
  args: string[],
  cwd: string
): Promise<{ missing: boolean; error?: string }> {
  for (const cmd of candidates) {
    try {
      await execFileAsync(cmd, args, { cwd, timeout: 20000 });
      return { missing: false };
    } catch (err) {
      const e = err as { code?: string; stderr?: string; stdout?: string; message?: string };
      if (e.code === "ENOENT") continue;
      const detail = (e.stderr || e.stdout || e.message || `${cmd} failed`).trim();
      return { missing: false, error: detail };
    }
  }
  return { missing: true };
}

/* Automatically rebuild hexafold whenever lexer.l, parser.y, or any C source file was saved */
let activeBuild: Promise<{ ok: boolean; error?: string }> | null = null;

async function ensureCompilerUpToDate(): Promise<{
  available: boolean;
  rebuildError?: string;
}> {
  if (process.env.VERCEL || process.env.FORCE_TS_COMPILER === "1") {
    return { available: false };
  }

  const repoRoot = getRepoRoot();
  const compilerPath = getCompilerBinaryPath();
  const srcDir = path.join(repoRoot, "src");

  let binMtime = 0;
  try {
    binMtime = (await fs.stat(compilerPath)).mtimeMs;
  } catch {
    binMtime = 0;
  }

  const srcMtime = await getNewestMtimeMs(srcDir);
  if (binMtime > 0 && srcMtime <= binMtime) {
    return { available: true };
  }

  if (!activeBuild) {
    activeBuild = (async () => {
      try {
        await fs.mkdir(path.join(repoRoot, "build"), { recursive: true });

        /* 1. Run regular bison (fallback to win_bison) */
        const bisonRes = await runFirstAvailable(
          ["bison", "win_bison"],
          ["-d", "-o", "build/parser.tab.c", "src/parser/parser.y"],
          repoRoot
        );
        if (bisonRes.missing) return { ok: false };
        if (bisonRes.error) return { ok: false, error: `Bison error:\n${bisonRes.error}` };

        /* 2. Run regular flex (fallback to win_flex) */
        const flexRes = await runFirstAvailable(
          ["flex", "win_flex"],
          ["-obuild/lex.yy.c", "src/lexer/lexer.l"],
          repoRoot
        );
        if (flexRes.missing) return { ok: false };
        if (flexRes.error) return { ok: false, error: `Flex error:\n${flexRes.error}` };

        /* 3. Compile with gcc (no make/mingw32-make required) */
        const gccRes = await runFirstAvailable(
          ["gcc"],
          [
            "-std=c11",
            "-D_POSIX_C_SOURCE=200809L",
            "-Isrc",
            "-Isrc/ast",
            "-Isrc/symbol_table",
            "-Isrc/semantic",
            "-Isrc/tac",
            "-Isrc/optimizer",
            "-Isrc/codegen",
            "-Ibuild",
            "-o",
            compilerPath,
            "src/main.c",
            "src/ast/ast.c",
            "src/symbol_table/symbol_table.c",
            "src/semantic/semantic.c",
            "src/tac/tac.c",
            "src/optimizer/optimizer.c",
            "src/codegen/codegen.c",
            "build/parser.tab.c",
            "build/lex.yy.c",
            "-lm",
          ],
          repoRoot
        );
        if (gccRes.missing) return { ok: false };
        if (gccRes.error) return { ok: false, error: `GCC error:\n${gccRes.error}` };

        return { ok: true };
      } finally {
        activeBuild = null;
      }
    })();
  }

  const res = await activeBuild;
  if (res.ok) return { available: true };
  if (res.error) return { available: false, rebuildError: res.error };

  /* Tools not installed on this PC — use prebuilt binary if present, else TS fallback */
  return { available: binMtime > 0 };
}

export async function POST(req: NextRequest) {
  let tmpDir: string | null = null;

  try {
    const body = await req.json();
    const code = typeof body?.code === "string" ? body.code : "";
    const stdinText = typeof body?.stdin === "string" ? body.stdin : "";
    const langRaw = typeof body?.language === "string" ? body.language : "c";
    const language: SourceLanguage = ALLOWED_LANGS.has(langRaw as SourceLanguage)
      ? (langRaw as SourceLanguage)
      : "c";

    if (!code.trim()) {
      return NextResponse.json({ error: "Source code cannot be empty." }, { status: 400 });
    }
    if (code.length > 64 * 1024) {
      return NextResponse.json({ error: "Source code exceeds 64 KB limit." }, { status: 400 });
    }

    const status = await ensureCompilerUpToDate();
    if (status.rebuildError) {
      return NextResponse.json({ error: status.rebuildError }, { status: 500 });
    }

    if (!status.available) {
      const result = compileInTypeScript(code, language, stdinText);
      return NextResponse.json(result);
    }

    const extMap: Record<SourceLanguage, string> = {
      c: ".c",
      cpp: ".cpp",
      java: ".java",
      minicc: ".mc",
    };

    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "hexafold_"));
    const phaseInputPath = path.join(tmpDir, `phase_input${extMap[language]}`);
    await fs.writeFile(phaseInputPath, code, "utf8");

    const start = performance.now();
    const phaseOutput = await execFileAsync(
      getCompilerBinaryPath(),
      ["--json", "--lang", language, phaseInputPath],
      { timeout: 8000, maxBuffer: 4 * 1024 * 1024 }
    );

    const parsed = JSON.parse(phaseOutput.stdout) as CompileResult & {
      phases: { syntax: { ast: AstNode | null } };
    };

    /* Execute the AST produced directly by your Flex/Bison compiler so grammar edits change stdout too */
    const execution =
      parsed.success && parsed.phases.syntax.ast
        ? interpretAst(parsed.phases.syntax.ast, stdinText, language)
        : {
            status: "compile_error" as const,
            stdout: "",
            stderr:
              parsed.phases.lexical.errors[0]?.message ||
              parsed.phases.syntax.errors[0]?.message ||
              parsed.phases.semantic.errors[0]?.message ||
              "Compilation failed.",
            exitCode: 1,
          };

    const durationMs = Math.round((performance.now() - start) * 10) / 10;
    return NextResponse.json({ ...parsed, durationMs, execution });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to run compiler engine.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
