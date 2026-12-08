"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePanelRef } from "react-resizable-panels";
import type { CompileError, CompileResponse, Execution, Language, PhaseKey, PhaseStatus } from "@/lib/types";
import { DEFAULT_SAMPLE, SAMPLES } from "@/lib/samples";
import { AUTHOR, SITE_NAME } from "@/lib/site";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Header } from "./header";
import { CodeEditor } from "./code-editor";
import { PHASES, PhaseRail } from "./phase-rail";
import { ConsoleDrawer, type ConsoleTab } from "./console-drawer";

const MIN_ANIMATION_MS = 1100;
const CONSOLE_COLLAPSED_PX = 36;

function sampleById(language: Language, id: string) {
  return SAMPLES[language].find((s) => s.id === id) ?? SAMPLES[language][0];
}

function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function useWideLayout() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return wide;
}

export function Studio() {
  const [language, setLanguage] = useState<Language>("c");
  const [codes, setCodes] = useState<Record<Language, string>>(() => ({
    c: sampleById("c", DEFAULT_SAMPLE.c).code,
    cpp: sampleById("cpp", DEFAULT_SAMPLE.cpp).code,
    java: sampleById("java", DEFAULT_SAMPLE.java).code,
  }));
  const [sampleIds, setSampleIds] = useState<Record<Language, string | null>>({ ...DEFAULT_SAMPLE });
  const [stdin, setStdin] = useState("");
  const [result, setResult] = useState<CompileResponse | null>(null);
  const [resultLanguage, setResultLanguage] = useState<Language | null>(null);
  const [running, setRunning] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  const [openPhase, setOpenPhase] = useState<PhaseKey | null>("lexical");
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>("output");
  const [consoleCollapsed, setConsoleCollapsed] = useState(false);
  const dark = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
  const consoleRef = usePanelRef();
  const wide = useWideLayout();
  const runningRef = useRef(false);

  const toggleTheme = useCallback(() => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("hexafold-theme", next ? "dark" : "light");
    } catch {}
  }, []);

  const code = codes[language];
  const phases = result && resultLanguage === language ? result.phases : null;
  const execution: Execution | null = result && resultLanguage === language ? result.execution : null;

  const errors: CompileError[] = useMemo(() => {
    if (!phases) return [];
    return [...phases.lexical.errors, ...phases.syntax.errors, ...phases.semantic.errors];
  }, [phases]);

  const states: (PhaseStatus | "idle")[] | undefined = phases ? PHASES.map((p) => phases[p.key].status) : undefined;

  const run = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setAnimKey((k) => k + 1);
    setConsoleTab("output");
    const started = Date.now();
    const lang = language;
    let data: CompileResponse;
    try {
      const response = await fetch("/api/compile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ language: lang, code: codes[lang], stdin }),
      });
      const json = await response.json();
      if (!response.ok) {
        data = {
          phases: null,
          phasesError: json.error ?? `Request failed with HTTP ${response.status}`,
          execution: { status: "runtime_error", stdout: "", stderr: json.error ?? "Request failed", exitCode: null, timeMs: 0, runner: "local" },
        };
      } else {
        data = json as CompileResponse;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      data = {
        phases: null,
        phasesError: `Could not reach the server: ${message}`,
        execution: { status: "runtime_error", stdout: "", stderr: `Could not reach the server: ${message}`, exitCode: null, timeMs: 0, runner: "local" },
      };
    }
    const wait = MIN_ANIMATION_MS - (Date.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));

    setResult(data);
    setResultLanguage(lang);
    if (data.phases) {
      const failed = PHASES.find((p) => data.phases![p.key].status === "failed");
      setOpenPhase(failed ? failed.key : "lexical");
    }
    runningRef.current = false;
    setRunning(false);
  }, [codes, language, stdin]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run]);

  const chooseLanguage = (lang: Language) => {
    setLanguage(lang);
    const id = sampleIds[lang];
    if (id) {
      const sample = sampleById(lang, id);
      setStdin(sample.stdin ?? "");
    }
  };

  const chooseSample = (id: string) => {
    const sample = sampleById(language, id);
    setCodes((c) => ({ ...c, [language]: sample.code }));
    setSampleIds((s) => ({ ...s, [language]: id }));
    setStdin(sample.stdin ?? "");
    if (sample.stdin) setConsoleTab("input");
    if (resultLanguage === language) setResult(null);
  };

  const editCode = (value: string) => {
    setCodes((c) => ({ ...c, [language]: value }));
  };

  const toggleConsole = () => {
    if (wide && consoleRef.current) {
      if (consoleRef.current.isCollapsed()) consoleRef.current.expand();
      else consoleRef.current.collapse();
    } else {
      setConsoleCollapsed((c) => !c);
    }
  };

  const editor = (
    <div className="h-full min-h-0 bg-sheet">
      <CodeEditor language={language} value={code} onChange={editCode} dark={dark} errors={errors} onRun={run} />
    </div>
  );

  const rail = (
    <PhaseRail
      phases={phases}
      phasesError={result && resultLanguage === language ? result.phasesError : undefined}
      open={openPhase}
      onToggle={(k) => setOpenPhase((o) => (o === k ? null : k))}
      running={running}
      animKey={animKey}
    />
  );

  const consoleDrawer = (
    <ConsoleDrawer
      tab={consoleTab}
      onTab={setConsoleTab}
      stdin={stdin}
      onStdin={setStdin}
      execution={execution}
      running={running}
      collapsed={consoleCollapsed}
      onToggleCollapsed={toggleConsole}
    />
  );

  return (
    <div className="flex h-dvh min-h-0 flex-col">
      <Header
        language={language}
        onLanguage={chooseLanguage}
        sampleId={sampleIds[language]}
        onSample={chooseSample}
        dark={dark}
        onToggleTheme={toggleTheme}
        onRun={run}
        running={running}
        states={states}
      />

      <main className="min-h-0 flex-1">
        {wide ? (
          <ResizablePanelGroup orientation="vertical">
            <ResizablePanel id="top" defaultSize="70" minSize="25">
              <ResizablePanelGroup orientation="horizontal">
                <ResizablePanel id="editor" defaultSize="55" minSize="25">
                  {editor}
                </ResizablePanel>
                <ResizableHandle className="bg-line" />
                <ResizablePanel id="rail" defaultSize="45" minSize="25">
                  {rail}
                </ResizablePanel>
              </ResizablePanelGroup>
            </ResizablePanel>
            <ResizableHandle className="bg-line" />
            <ResizablePanel
              id="console"
              panelRef={consoleRef}
              defaultSize="30"
              minSize={120}
              collapsible
              collapsedSize={CONSOLE_COLLAPSED_PX}
              onResize={(size) => setConsoleCollapsed(size.inPixels <= CONSOLE_COLLAPSED_PX + 2)}
            >
              {consoleDrawer}
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : (
          <div className="hf-scroll flex h-full flex-col overflow-y-auto">
            <div className="h-[55vh] shrink-0 border-b border-line">{editor}</div>
            <div className={consoleCollapsed ? "h-9 shrink-0" : "h-64 shrink-0"}>{consoleDrawer}</div>
            <div className="min-h-[60vh] shrink-0">{rail}</div>
          </div>
        )}
      </main>

      <footer className="flex h-7 shrink-0 items-center justify-center border-t border-line bg-sheet px-3 font-mono text-[11px] text-muted-ink">
        {SITE_NAME} · Compiler Construction Project{AUTHOR ? ` · ${AUTHOR}` : ""}
      </footer>
    </div>
  );
}
