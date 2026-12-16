"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, Loader2, Eraser, ChevronDown } from "lucide-react";
import { CODE_PRESETS, LANGUAGE_META } from "@/lib/presets";
import { CompileResult, PhaseId, SourceLanguage } from "@/lib/types";
import { CodeEditor } from "./CodeEditor";
import { PipelineStepper, PHASES } from "./PipelineStepper";
import { PhasePanels } from "./PhasePanels";
import { HexMark } from "./HexMark";
import { ThemeToggle } from "./ThemeToggle";

const LANGUAGES: SourceLanguage[] = ["c", "cpp", "java"];

/* "C — With Input (scanf)" becomes "With Input (scanf)"; "Error — Semantic" becomes "Semantic errors" */
function presetDisplayName(label: string, id: string): string {
  const rest = label.split(" — ").slice(1).join(" — ") || label;
  return id.startsWith("error-") ? `${rest} errors` : rest;
}

const panel = "rounded-2xl border border-line bg-surface overflow-hidden";

export function CompilerStudio() {
  const [language, setLanguage] = useState<SourceLanguage>("c");
  const [presetId, setPresetId] = useState<string>(CODE_PRESETS[0].id);
  const [code, setCode] = useState<string>(CODE_PRESETS[0].code);
  const [stdinText, setStdinText] = useState<string>(CODE_PRESETS[0].stdin ?? "");
  const [activePhase, setActivePhase] = useState<PhaseId>("lexical");
  const [result, setResult] = useState<CompileResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const runCompile = useCallback(
    async (srcCode: string, srcLang: SourceLanguage, srcStdin: string) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setLoading(true);
      setApiError(null);
      setResult(null);

      try {
        const res = await fetch("/api/compile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            code: srcCode,
            language: srcLang,
            stdin: srcStdin,
          }),
        });
        const data = await res.json();
        if (controller.signal.aborted) return;

        if (!res.ok) {
          setApiError(data.error || "Compilation failed.");
          return;
        }
        const parsed = data as CompileResult;
        setResult(parsed);

        if (parsed.phases.lexical.status === "failed") setActivePhase("lexical");
        else if (parsed.phases.syntax.status === "failed") setActivePhase("syntax");
        else if (parsed.phases.semantic.status === "failed") setActivePhase("semantic");
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setApiError(err instanceof Error ? err.message : "Failed to reach /api/compile");
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  /* Stops any running compile and clears the previous result */
  const resetRun = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
    setResult(null);
    setApiError(null);
    setActivePhase("lexical");
  };

  const handleLanguageChange = (lang: SourceLanguage) => {
    if (lang === language) return;
    resetRun();
    setLanguage(lang);

    const preset = CODE_PRESETS.find((p) => p.id === LANGUAGE_META[lang].defaultPresetId);
    if (preset) {
      setPresetId(preset.id);
      setCode(preset.code);
      setStdinText(preset.stdin ?? "");
    }
  };

  const handlePresetChange = (id: string) => {
    const preset = CODE_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    resetRun();
    setPresetId(preset.id);
    setLanguage(preset.language);
    setCode(preset.code);
    setStdinText(preset.stdin ?? "");
  };

  const errorLines = useMemo<number[]>(
    () =>
      result
        ? [
            ...result.phases.lexical.errors.map((e) => e.line),
            ...result.phases.syntax.errors.map((e) => e.line),
            ...result.phases.semantic.errors.map((e) => e.line),
          ]
        : [],
    [result]
  );

  const exec = result?.execution;
  const hexStates = result ? PHASES.map((p) => result.phases[p.id].status) : undefined;
  const failedPhase = result ? PHASES.find((p) => result.phases[p.id].status === "failed") : undefined;

  let statusText: string | null = null;
  if (loading) statusText = "Compiling";
  else if (result?.success) statusText = "All 6 phases passed";
  else if (failedPhase) statusText = `Stopped at ${failedPhase.full.toLowerCase()}`;
  else if (result) statusText = "Compilation failed";

  const compile = () => runCompile(code, language, stdinText);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col p-3 sm:p-4 gap-3 sm:gap-4">
      {/* Top bar */}
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 shrink-0 px-1">
        <div className="flex items-center gap-2.5">
          <HexMark
            states={hexStates}
            folding={loading}
            className="w-8 h-8"
            gapClass="stroke-bg"
            title={statusText ?? "Hexafold"}
          />
          <h1 className="text-[22px] leading-none font-semibold tracking-[-0.02em] text-ink">hexafold</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Source language"
            className="inline-flex items-center rounded-lg p-0.5 bg-surface border border-line"
          >
            {LANGUAGES.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => handleLanguageChange(lang)}
                aria-pressed={language === lang}
                className={`px-3.5 h-8 text-[13px] font-medium rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  language === lang ? "bg-primary text-primary-ink" : "text-muted hover:text-ink"
                }`}
              >
                {LANGUAGE_META[lang].name}
              </button>
            ))}
          </div>

          <label className="relative inline-flex items-center">
            <span className="sr-only">Load an example program</span>
            <select
              value={presetId}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="appearance-none h-9 pl-3 pr-8 rounded-lg border border-line bg-surface text-[13px] text-ink cursor-pointer hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {LANGUAGES.map((lang) => (
                <optgroup key={lang} label={`${LANGUAGE_META[lang].name} examples`}>
                  {CODE_PRESETS.filter((p) => p.language === lang).map((p) => (
                    <option key={p.id} value={p.id}>
                      {presetDisplayName(p.label, p.id)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 w-4 h-4 text-faint" />
          </label>
        </div>

        <div className="flex items-center gap-3 ml-auto">
          {statusText && (
            <span
              aria-live="polite"
              className={`hidden sm:inline text-[13px] font-medium ${
                loading ? "text-muted" : result?.success ? "text-ok" : "text-err"
              }`}
            >
              {statusText}
              {!loading && result?.durationMs !== undefined && (
                <span className="text-faint font-normal tabular-nums"> in {result.durationMs} ms</span>
              )}
            </span>
          )}
          <ThemeToggle />
          <button
            type="button"
            disabled={loading}
            onClick={compile}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg text-[13px] font-semibold bg-primary text-primary-ink hover:brightness-110 disabled:opacity-60 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-bg focus-visible:ring-primary"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>Compile &amp; Run</span>
          </button>
        </div>
      </header>

      {apiError && (
        <div role="alert" className="px-4 py-2.5 rounded-xl text-[13px] text-err bg-err/8 border border-err/35">
          {apiError}
        </div>
      )}

      {/* Workspace */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 flex-1 min-h-0">
        {/* Left: editor, then input and output */}
        <section className="lg:col-span-5 flex flex-col gap-3 sm:gap-4 min-h-[540px] lg:min-h-0">
          <CodeEditor
            code={code}
            language={language}
            errorLines={errorLines}
            onChange={setCode}
            onCompile={compile}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 sm:h-[184px] shrink-0">
            {/* Input (stdin) */}
            <div className={`${panel} flex flex-col h-[150px] sm:h-auto`}>
              <div className="flex items-center justify-between h-10 px-4 border-b border-line shrink-0">
                <label htmlFor="stdin-input" className="text-[13px] font-semibold text-ink">
                  Input <span className="font-normal text-faint">stdin</span>
                </label>
                {stdinText.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStdinText("")}
                    aria-label="Clear input"
                    className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
              <textarea
                id="stdin-input"
                value={stdinText}
                onChange={(e) => setStdinText(e.target.value)}
                spellCheck={false}
                placeholder="Values for scanf, cin or Scanner, separated by spaces or new lines"
                className="code-font flex-1 w-full resize-none bg-sunken px-4 py-3 text-xs leading-5 text-ink placeholder:font-sans placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary overflow-auto"
              />
            </div>

            {/* Output (stdout / stderr) */}
            <div className={`${panel} flex flex-col h-[150px] sm:h-auto`}>
              <div className="flex items-center justify-between h-10 px-4 border-b border-line shrink-0">
                <span className="text-[13px] font-semibold text-ink">
                  Output <span className="font-normal text-faint">stdout</span>
                </span>
                {exec && exec.status !== "skipped" && (
                  <span
                    className={`text-[11px] font-medium px-2 py-px rounded-full tabular-nums ${
                      exec.status === "ok" ? "bg-ok/12 text-ok" : "bg-err/12 text-err"
                    }`}
                  >
                    {exec.status === "ok"
                      ? `exit 0${exec.execMs ? ` in ${exec.execMs} ms` : ""}`
                      : exec.status.replace("_", " ")}
                  </span>
                )}
              </div>
              <div aria-live="polite" className="flex-1 bg-sunken px-4 py-3 overflow-auto font-mono text-xs leading-5">
                {loading ? (
                  <span className="font-sans text-faint">Running</span>
                ) : !exec ? (
                  <span className="font-sans text-faint">Program output appears here after you compile.</span>
                ) : exec.stdout || exec.stderr ? (
                  <>
                    {exec.stdout && <pre className="text-ink whitespace-pre-wrap break-words">{exec.stdout}</pre>}
                    {exec.stderr && <pre className="text-err whitespace-pre-wrap break-words">{exec.stderr}</pre>}
                  </>
                ) : (
                  <span className="font-sans text-faint">The program ran but printed nothing.</span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Right: the six phases */}
        <section className={`${panel} lg:col-span-7 flex flex-col min-h-[460px]`}>
          <PipelineStepper activePhase={activePhase} onSelectPhase={setActivePhase} result={result} />
          <div className="flex-1 p-4 min-h-0 overflow-hidden">
            {result ? (
              <PhasePanels phase={activePhase} result={result} />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-6">
                <HexMark folding={loading} className="w-14 h-14" />
                <p className="text-sm text-muted max-w-[42ch]">
                  {loading
                    ? "Running the six phases"
                    : "Press Compile & Run to see what each of the six phases produces for this program."}
                </p>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
