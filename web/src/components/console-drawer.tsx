"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import type { Execution } from "@/lib/types";
import { cn } from "@/lib/utils";

export type ConsoleTab = "input" | "output";

const STATUS_LABEL: Record<Execution["status"], string> = {
  ok: "finished",
  compile_error: "compile error",
  runtime_error: "runtime error",
  timeout: "timed out",
};

const STATUS_TONE: Record<Execution["status"], string> = {
  ok: "text-[#7cc29c] border-[#7cc29c]/40",
  compile_error: "text-[#e0675d] border-[#e0675d]/40",
  runtime_error: "text-[#e0675d] border-[#e0675d]/40",
  timeout: "text-[#dba63f] border-[#dba63f]/40",
};

const RUNNER_LABEL: Record<Execution["runner"], string> = {
  local: "local gcc / g++ / javac",
  jdoodle: "JDoodle",
};

interface ConsoleDrawerProps {
  tab: ConsoleTab;
  onTab: (tab: ConsoleTab) => void;
  stdin: string;
  onStdin: (value: string) => void;
  execution: Execution | null;
  running: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function ConsoleDrawer({ tab, onTab, stdin, onStdin, execution, running, collapsed, onToggleCollapsed }: ConsoleDrawerProps) {
  return (
    <section className="flex h-full min-h-0 flex-col bg-term text-term-ink" aria-label="Console">
      <div className="flex h-9 shrink-0 items-stretch border-b border-term-line pr-2 pl-1">
        {(["input", "output"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              onTab(t);
              if (collapsed) onToggleCollapsed();
            }}
            className={cn(
              "relative px-3 font-mono text-[12px] tracking-wide transition-colors",
              tab === t ? "text-term-ink" : "text-term-dim hover:text-term-ink",
            )}
          >
            {t === "input" ? "Input" : "Output"}
            {t === "input" && stdin.length > 0 && <span className="ml-1.5 text-term-dim">·{stdin.split("\n").filter(Boolean).length}</span>}
            {tab === t && <span className="absolute inset-x-2 bottom-0 h-0.5 bg-[#4f9a74]" />}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-3 font-mono text-[11px] text-term-dim">
          {running && <span className="animate-pulse">running…</span>}
          {!running && execution && (
            <>
              <span
                className={cn(
                  "rounded-[3px] border px-1.5 py-px uppercase tracking-wider",
                  execution.unavailable ? "border-[#dba63f]/40 text-[#dba63f]" : STATUS_TONE[execution.status],
                )}
              >
                {execution.unavailable ? "not run" : STATUS_LABEL[execution.status]}
              </span>
              <span className="hidden sm:inline">runner: {RUNNER_LABEL[execution.runner]}</span>
            </>
          )}
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expand console" : "Collapse console"}
            className="grid size-6 place-items-center rounded-[4px] text-term-dim hover:bg-term-line hover:text-term-ink"
          >
            {collapsed ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="min-h-0 flex-1">
          {tab === "input" ? (
            <textarea
              value={stdin}
              onChange={(e) => onStdin(e.target.value)}
              spellCheck={false}
              placeholder="Type the program's input here (stdin). Each line is sent as typed."
              className="hf-term-scroll h-full w-full resize-none bg-transparent px-4 py-3 font-mono text-[13px] leading-[1.6] text-term-ink outline-none placeholder:text-term-dim"
            />
          ) : (
            <div className="hf-term-scroll h-full overflow-auto px-4 py-3 font-mono text-[13px] leading-[1.6]">
              {!execution && !running && <p className="text-term-dim">$ press Run to compile and execute the program</p>}
              {running && !execution && <p className="text-term-dim">$ compiling…</p>}
              {execution && (
                <>
                  {execution.note && <p className="mb-1 text-[#dba63f]">{execution.note}</p>}
                  {execution.stdout && <pre className="whitespace-pre-wrap break-words">{execution.stdout}</pre>}
                  {execution.stderr && <pre className="whitespace-pre-wrap break-words text-[#e0675d]">{execution.stderr}</pre>}
                  {!execution.stdout && !execution.stderr && !execution.unavailable && <p className="text-term-dim">(no output)</p>}
                  <p className="mt-2 border-t border-term-line pt-2 text-[11.5px] text-term-dim">
                    exit code {execution.exitCode ?? "—"} · {execution.timeMs} ms
                    {execution.runner === "jdoodle" ? " round trip" : ""}
                    {execution.cpuMs ? ` · ${execution.cpuMs} ms CPU` : ""} · {RUNNER_LABEL[execution.runner]}
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
