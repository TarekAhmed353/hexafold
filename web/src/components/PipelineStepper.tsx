"use client";

import React from "react";
import { CompileResult, PhaseId } from "@/lib/types";
import { HexMark, SegmentState } from "./HexMark";

interface PipelineStepperProps {
  activePhase: PhaseId;
  onSelectPhase: (phase: PhaseId) => void;
  result: CompileResult | null;
}

export const PHASES: { id: PhaseId; label: string; full: string }[] = [
  { id: "lexical", label: "Lexical", full: "Lexical analysis" },
  { id: "syntax", label: "Syntax", full: "Syntax analysis" },
  { id: "semantic", label: "Semantic", full: "Semantic analysis" },
  { id: "intermediate", label: "TAC", full: "Three-address code" },
  { id: "optimization", label: "Optimize", full: "Code optimization" },
  { id: "codegen", label: "Code gen", full: "Target code generation" },
];

function getBadge(id: PhaseId, result: CompileResult | null): { value: string; hint: string } | null {
  if (!result) return null;
  const p = result.phases;
  switch (id) {
    case "lexical":
      return { value: String(p.lexical.tokenCount), hint: "tokens" };
    case "syntax":
      return p.syntax.status === "passed"
        ? { value: "AST", hint: "syntax tree built" }
        : { value: String(p.syntax.errors.length), hint: "syntax errors" };
    case "semantic":
      if (p.semantic.status === "passed")
        return { value: String(p.semantic.symbolTable.length), hint: "symbols" };
      if (p.semantic.status === "failed")
        return { value: String(p.semantic.errors.length), hint: "semantic errors" };
      return null;
    case "intermediate":
      return p.intermediate.status === "passed"
        ? { value: String(p.intermediate.instructionCount), hint: "instructions" }
        : null;
    case "optimization":
      return p.optimization.status === "passed"
        ? { value: String(p.optimization.afterCount), hint: "instructions after optimization" }
        : null;
    case "codegen":
      return p.codegen.status === "passed"
        ? { value: String(p.codegen.lineCount), hint: "assembly lines" }
        : null;
  }
}

export function PipelineStepper({ activePhase, onSelectPhase, result }: PipelineStepperProps) {
  return (
    <nav
      aria-label="Compiler phases"
      className="flex items-stretch overflow-x-auto border-b border-line bg-surface-2 shrink-0"
    >
      {PHASES.map((phase, index) => {
        const isActive = activePhase === phase.id;
        const status = result?.phases[phase.id].status;
        const badge = getBadge(phase.id, result);
        const states: SegmentState[] = PHASES.map((_, i) =>
          i === index ? (status ?? "on") : "dim"
        );

        return (
          <button
            key={phase.id}
            type="button"
            onClick={() => onSelectPhase(phase.id)}
            aria-current={isActive ? "page" : undefined}
            title={phase.full}
            className={`group relative flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 h-12 text-[13px] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
              isActive ? "text-ink bg-surface" : "text-muted hover:text-ink"
            }`}
          >
            <HexMark states={states} className="w-4 h-4 shrink-0" />
            <span className="tabular-nums text-faint">{index + 1}</span>
            <span className={isActive ? "font-semibold" : "font-medium"}>{phase.label}</span>
            {badge && (
              <span
                title={`${badge.value} ${badge.hint}`}
                className={`ml-0.5 text-[11px] font-mono px-1.5 py-px rounded-md tabular-nums ${
                  status === "failed" ? "bg-err/12 text-err" : "bg-primary/10 text-primary"
                }`}
              >
                {badge.value}
              </span>
            )}
            {isActive && <span className="absolute left-0 right-0 bottom-0 h-[3px] bg-primary" />}
          </button>
        );
      })}
    </nav>
  );
}
