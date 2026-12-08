"use client";

import { ChevronDown } from "lucide-react";
import type { PhaseKey, Phases, PhaseStatus, TreeNode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CodegenView, IntermediateView, LexicalView, OptimizationView, SemanticView, SyntaxView } from "./phase-views";

export const PHASES: { key: PhaseKey; name: string; tool: string }[] = [
  { key: "lexical", name: "Lexical analysis", tool: "lexer.l · Flex" },
  { key: "syntax", name: "Syntax analysis", tool: "parser.y · Bison" },
  { key: "semantic", name: "Semantic analysis", tool: "semantic.c · symtab.c" },
  { key: "intermediate", name: "Intermediate code", tool: "tac.c" },
  { key: "optimization", name: "Optimization", tool: "optimizer.c" },
  { key: "codegen", name: "Code generation", tool: "codegen.c · x86-64" },
];

function countNodes(node: TreeNode | null): number {
  if (!node) return 0;
  return 1 + node.children.reduce((n, c) => n + countNodes(c), 0);
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function metric(key: PhaseKey, phases: Phases): string {
  switch (key) {
    case "lexical": {
      const p = phases.lexical;
      return p.errors.length ? plural(p.errors.length, "error") : plural(p.tokens.length, "token");
    }
    case "syntax": {
      const p = phases.syntax;
      if (p.status === "skipped") return "—";
      return p.errors.length ? plural(p.errors.length, "error") : plural(countNodes(p.tree), "node");
    }
    case "semantic": {
      const p = phases.semantic;
      if (p.status === "skipped") return "—";
      return p.errors.length ? plural(p.errors.length, "error") : plural(p.symbols.length, "symbol");
    }
    case "intermediate":
      return phases.intermediate.status === "skipped" ? "—" : plural(phases.intermediate.tac.length, "instruction");
    case "optimization":
      return phases.optimization.status === "skipped" ? "—" : plural(phases.optimization.changes.length, "change");
    case "codegen":
      return phases.codegen.status === "skipped" ? "—" : plural(phases.codegen.asm.length, "line");
  }
}

const PILL: Record<PhaseStatus | "idle", string> = {
  passed: "border-leaf/40 bg-leaf-wash text-leaf",
  failed: "border-rust/40 bg-rust-wash text-rust",
  skipped: "border-line-strong bg-transparent text-muted-ink",
  idle: "border-line bg-transparent text-muted-ink",
};

const DOT: Record<PhaseStatus | "idle", string> = {
  passed: "border-leaf bg-leaf",
  failed: "border-rust bg-rust",
  skipped: "border-line-strong bg-sheet",
  idle: "border-line-strong bg-sheet",
};

interface PhaseRailProps {
  phases: Phases | null;
  phasesError?: string;
  open: PhaseKey | null;
  onToggle: (key: PhaseKey) => void;
  running: boolean;
  animKey: number;
}

export function PhaseRail({ phases, phasesError, open, onToggle, running, animKey }: PhaseRailProps) {
  return (
    <div className="hf-scroll h-full overflow-y-auto bg-paper">
      <div className="flex items-baseline justify-between border-b border-line px-4 pt-3 pb-2">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-muted-ink">Phase rail</h2>
        <span className="font-mono text-[11px] text-muted-ink">
          {running ? "folding…" : phases ? `${PHASES.filter((p) => phases[p.key].status === "passed").length}/6 passed` : "not run yet"}
        </span>
      </div>
      {phasesError && (
        <div className="mx-4 mt-3 rounded-md border border-amber/50 bg-amber-wash px-3 py-2 text-[13px] text-ink">{phasesError}</div>
      )}
      <ol className="relative px-4 py-2" key={animKey}>
        <span aria-hidden className="absolute top-6 bottom-6 left-[62px] w-px bg-line-strong" />
        {PHASES.map((p, i) => {
          const status: PhaseStatus | "idle" = phases ? phases[p.key].status : "idle";
          const isOpen = open === p.key;
          return (
            <li key={p.key} className="relative">
              <button
                type="button"
                onClick={() => onToggle(p.key)}
                aria-expanded={isOpen}
                className={cn(
                  "group flex w-full items-center gap-3 rounded-md py-2.5 pr-2 pl-1 text-left transition-colors hover:bg-sheet focus-visible:outline-2 focus-visible:outline-leaf",
                  isOpen && "bg-sheet",
                )}
              >
                <span className="w-6 shrink-0 text-right font-mono text-[12px] text-muted-ink tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <span
                  className={cn("hf-dot relative z-[1] size-3 shrink-0 rounded-full border-2", running ? "border-line-strong bg-sheet" : DOT[status])}
                  data-running={running}
                  style={{ ["--i" as string]: i }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-ink">{p.name}</span>
                  <span className="block truncate font-mono text-[11px] text-muted-ink">{p.tool}</span>
                </span>
                <span className="hidden shrink-0 font-mono text-[11.5px] text-ink-soft tabular-nums sm:inline">
                  {phases && !running ? metric(p.key, phases) : ""}
                </span>
                <span className={cn("w-16 shrink-0 rounded-[4px] border px-1.5 py-px text-center font-mono text-[10.5px] uppercase tracking-wider", PILL[running ? "idle" : status])}>
                  {running ? "···" : status === "idle" ? "idle" : status}
                </span>
                <ChevronDown className={cn("size-4 shrink-0 text-muted-ink transition-transform", isOpen && "rotate-180")} />
              </button>
              {isOpen && (
                <div className="pt-1 pb-4 pl-16">
                  {!phases ? (
                    <p className="text-[13px] text-muted-ink">{running ? "Folding the program…" : "Press Run to fold the program through this phase."}</p>
                  ) : (
                    <PhaseBody phaseKey={p.key} phases={phases} />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function PhaseBody({ phaseKey, phases }: { phaseKey: PhaseKey; phases: Phases }) {
  switch (phaseKey) {
    case "lexical":
      return <LexicalView data={phases.lexical} />;
    case "syntax":
      return <SyntaxView data={phases.syntax} />;
    case "semantic":
      return <SemanticView data={phases.semantic} />;
    case "intermediate":
      return <IntermediateView data={phases.intermediate} />;
    case "optimization":
      return <OptimizationView data={phases.optimization} />;
    case "codegen":
      return <CodegenView data={phases.codegen} />;
  }
}
