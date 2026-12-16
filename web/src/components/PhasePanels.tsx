"use client";

import React, { useState } from "react";
import { AlertTriangle, Check, Copy, Download, Lock } from "lucide-react";
import { CompileResult, DiagnosticItem, PhaseId } from "@/lib/types";
import { AstTreeView } from "./AstTreeView";

const PHASE_INFO: Record<PhaseId, { n: number; title: string; blurb: string }> = {
  lexical: {
    n: 1,
    title: "Lexical analysis",
    blurb: "Flex splits the source into tokens and drops comments and whitespace.",
  },
  syntax: {
    n: 2,
    title: "Syntax analysis",
    blurb: "The Bison LALR(1) parser checks the grammar and builds the abstract syntax tree.",
  },
  semantic: {
    n: 3,
    title: "Semantic analysis",
    blurb: "Checks declarations, scopes and types, and records every symbol it finds.",
  },
  intermediate: {
    n: 4,
    title: "Three-address code",
    blurb: "Turns the tree into simple instructions with temporaries (t1, t2) and labels (L1, L2).",
  },
  optimization: {
    n: 5,
    title: "Code optimization",
    blurb: "Constant folding, algebraic simplification, copy propagation and dead code elimination.",
  },
  codegen: {
    n: 6,
    title: "Target code generation",
    blurb: "Translates the optimized code into x86-64 assembly in NASM syntax.",
  },
};

function PanelHeader({
  phase,
  stat,
  children,
}: {
  phase: PhaseId;
  stat?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const info = PHASE_INFO[phase];
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 pb-3">
      <div className="min-w-0">
        <h2 className="flex items-baseline gap-2 text-[15px] font-semibold text-ink tracking-tight">
          <span className="text-primary tabular-nums">{info.n}</span>
          {info.title}
        </h2>
        <p className="mt-0.5 text-[13px] text-muted max-w-[62ch]">{info.blurb}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {stat && <span className="text-xs text-muted tabular-nums">{stat}</span>}
        {children}
      </div>
    </div>
  );
}

function ErrorList({ title, errors }: { title: string; errors: DiagnosticItem[] }) {
  if (!errors || errors.length === 0) return null;
  return (
    <div role="alert" className="mb-3 rounded-xl border border-err/35 bg-err/8 px-3.5 py-3">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-err mb-1.5">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>
          {title} ({errors.length})
        </span>
      </div>
      <ul className="space-y-1">
        {errors.map((err, idx) => (
          <li key={idx} className="text-xs font-mono text-ink flex items-baseline gap-3">
            <span className="text-err shrink-0 tabular-nums">line {err.line}</span>
            <span>{err.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BlockedState({ phase, message }: { phase: PhaseId; message: string }) {
  return (
    <div className="flex flex-col h-full">
      <PanelHeader phase={phase} />
      <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 rounded-xl border border-dashed border-line-strong">
        <Lock className="w-5 h-5 text-faint mb-2" />
        <p className="text-sm text-muted max-w-[40ch]">{message}</p>
      </div>
    </div>
  );
}

const toolButton =
  "inline-flex items-center gap-1.5 px-2.5 py-1 text-xs text-muted hover:text-ink border border-line hover:border-line-strong bg-surface rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function CopyAction({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <button type="button" onClick={copy} aria-label="Copy output" className={toolButton}>
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-ok" />
          <span className="text-ok">Copied</span>
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5" />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

function tokenTypeColor(type: string): string {
  if (type.startsWith("KW_") || type === "KEYWORD" || type === "TYPE") return "text-syn-kw";
  if (type === "ID" || type === "IDENTIFIER") return "text-syn-id";
  if (type.endsWith("_LIT")) return "text-syn-lit";
  if (type.startsWith("OP_") || type === "OPERATOR") return "text-syn-op";
  if (type === "PREPROC") return "text-syn-pre";
  return "text-muted";
}

const codeBox =
  "flex-1 overflow-auto font-mono text-xs leading-6 rounded-xl border border-line bg-sunken py-2";

function TacLines({ lines }: { lines: string[] }) {
  return (
    <div className={codeBox}>
      {lines.map((line, i) => {
        const t = line.trim();
        let color = "text-ink";
        if (t.startsWith("func ")) color = "text-syn-kw font-semibold";
        else if (t.endsWith(":")) color = "text-syn-lit font-semibold";
        else if (t.startsWith("goto ") || t.startsWith("ifFalse ") || t.startsWith("return"))
          color = "text-syn-op";
        else if (t.startsWith("print ") || t.startsWith("read ") || t.startsWith("param "))
          color = "text-syn-id";

        return (
          <div key={i} className="flex gap-4 px-3 hover:bg-primary/6">
            <span className="w-6 text-right text-faint select-none shrink-0 tabular-nums">{i + 1}</span>
            <span className={`whitespace-pre ${color}`}>{line.replace(/\n/g, "\\n")}</span>
          </div>
        );
      })}
    </div>
  );
}

function AsmLines({ lines }: { lines: string[] }) {
  return (
    <div className={codeBox}>
      {lines.map((line, i) => {
        const t = line.trim();
        let color = "text-ink";
        if (t.startsWith(";")) color = "text-faint italic";
        else if (t.startsWith("section ") || t.startsWith("global ") || t.startsWith("extern "))
          color = "text-syn-kw font-semibold";
        else if (t.endsWith(":")) color = "text-syn-lit font-semibold";
        else if (t.startsWith("j") || t.startsWith("call") || t === "ret") color = "text-syn-op";

        return (
          <div key={i} className="flex gap-4 px-3 hover:bg-primary/6">
            <span className="w-7 text-right text-faint select-none shrink-0 tabular-nums">{i + 1}</span>
            <span className={`whitespace-pre ${color}`}>{line.replace(/\n/g, "\\n")}</span>
          </div>
        );
      })}
    </div>
  );
}

function formatKindLabel(kind: string): string {
  switch (kind) {
    case "func":
      return "function";
    case "var":
      return "variable";
    case "param":
      return "parameter";
    case "array":
      return "array";
    case "class":
      return "class";
    default:
      return kind;
  }
}

function SemanticSymbols({
  symbols,
  errors,
}: {
  symbols: CompileResult["phases"]["semantic"]["symbolTable"];
  errors: DiagnosticItem[];
}) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  return (
    <div className="flex flex-col h-full">
      <PanelHeader
        phase="semantic"
        stat={`${symbols.length} ${symbols.length === 1 ? "symbol" : "symbols"}`}
      />
      <ErrorList title="Semantic and type errors" errors={errors} />

      <div className="flex-1 overflow-auto rounded-xl border border-line bg-sunken">
        {symbols.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No symbols declared.</p>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-surface-2 border-b border-line text-muted">
              <tr>
                <th className="py-2 px-3 font-medium">Name</th>
                <th className="py-2 px-3 font-medium">Kind</th>
                <th className="py-2 px-3 font-medium">Type</th>
                <th className="py-2 px-3 font-medium">Scope</th>
                <th className="py-2 px-3 font-medium text-right">Line</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {symbols.map((sym, i) => {
                const isSelected = selectedIdx === i;
                return (
                  <tr
                    key={`${sym.name}-${sym.scope}-${i}`}
                    onClick={() => setSelectedIdx(isSelected ? null : i)}
                    className={`border-b border-line last:border-b-0 cursor-pointer transition-colors ${
                      isSelected ? "bg-accent/12" : "hover:bg-primary/6"
                    }`}
                  >
                    <td className="py-1.5 px-3 font-semibold text-ink">{sym.name}</td>
                    <td className="py-1.5 px-3 font-sans text-muted">{formatKindLabel(sym.kind)}</td>
                    <td className="py-1.5 px-3">
                      <span className="px-1.5 py-px rounded-full bg-primary/10 text-primary">{sym.type}</span>
                    </td>
                    <td className="py-1.5 px-3 text-muted">{sym.scope}</td>
                    <td className="py-1.5 px-3 text-right text-faint tabular-nums">{sym.line}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function PhasePanels({ phase, result }: { phase: PhaseId; result: CompileResult }) {
  const { phases } = result;

  if (phase === "lexical") {
    const lex = phases.lexical;
    return (
      <div className="flex flex-col h-full">
        <PanelHeader
          phase="lexical"
          stat={`${lex.tokenCount} tokens from ${lex.lineCount} lines`}
        />
        <ErrorList title="Lexical errors" errors={lex.errors} />
        <div className="flex-1 overflow-auto rounded-xl border border-line bg-sunken">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-surface-2 border-b border-line text-muted">
              <tr>
                <th className="py-2 px-3 font-medium w-16">Line</th>
                <th className="py-2 px-3 font-medium">Token</th>
                <th className="py-2 px-3 font-medium">Lexeme</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {lex.tokens.map((tok) => (
                <tr key={tok.index} className="border-b border-line last:border-b-0 hover:bg-primary/6">
                  <td className="py-1.5 px-3 text-faint tabular-nums">{tok.line}</td>
                  <td className={`py-1.5 px-3 ${tokenTypeColor(tok.type)}`}>{tok.type}</td>
                  <td className="py-1.5 px-3 text-ink">{tok.lexeme}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (phase === "syntax") {
    const syn = phases.syntax;
    if (syn.status === "blocked") {
      return <BlockedState phase="syntax" message="Fix the lexical errors in phase 1 first." />;
    }
    return (
      <div className="flex flex-col h-full">
        <PanelHeader phase="syntax" stat={syn.ast ? "Tree built" : undefined} />
        <ErrorList title="Syntax errors" errors={syn.errors} />
        <div className="flex-1 overflow-hidden flex flex-col rounded-xl border border-line bg-sunken p-2">
          <AstTreeView root={syn.ast} />
        </div>
      </div>
    );
  }

  if (phase === "semantic") {
    const sem = phases.semantic;
    if (sem.status === "blocked") {
      return <BlockedState phase="semantic" message="Fix the syntax errors in phase 2 first." />;
    }
    return <SemanticSymbols symbols={sem.symbolTable} errors={sem.errors} />;
  }

  if (phase === "intermediate") {
    const tac = phases.intermediate;
    if (tac.status === "blocked") {
      return (
        <BlockedState phase="intermediate" message="Three-address code is generated once semantic analysis passes." />
      );
    }
    return (
      <div className="flex flex-col h-full">
        <PanelHeader phase="intermediate" stat={`${tac.instructionCount} instructions`}>
          <CopyAction text={tac.tac.join("\n")} />
        </PanelHeader>
        <TacLines lines={tac.tac} />
      </div>
    );
  }

  if (phase === "optimization") {
    const opt = phases.optimization;
    if (opt.status === "blocked") {
      return (
        <BlockedState phase="optimization" message="Optimization runs once three-address code has been generated." />
      );
    }
    return (
      <div className="flex flex-col h-full">
        <PanelHeader
          phase="optimization"
          stat={`${opt.beforeCount} to ${opt.afterCount} instructions, ${opt.reductionPct}% fewer`}
        >
          <CopyAction text={opt.tac.join("\n")} />
        </PanelHeader>

        {opt.passes.length > 0 && (
          <ul className="mb-3 rounded-xl border border-ok/30 bg-ok/8 px-3.5 py-2.5 max-h-28 overflow-auto space-y-1 text-xs">
            {opt.passes.map((pass, idx) => (
              <li key={idx} className="flex gap-2 text-ink">
                <Check className="w-3.5 h-3.5 mt-0.5 text-ok shrink-0" />
                <span className="font-mono">{pass}</span>
              </li>
            ))}
          </ul>
        )}

        <TacLines lines={opt.tac} />
      </div>
    );
  }

  const cg = phases.codegen;
  if (cg.status === "blocked") {
    return <BlockedState phase="codegen" message="Assembly is generated once optimization completes." />;
  }
  const asmText = cg.assembly.join("\n");
  const downloadAsm = () => {
    const blob = new Blob([asmText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "output.asm";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full">
      <PanelHeader phase="codegen" stat={`${cg.target}, ${cg.lineCount} lines`}>
        <CopyAction text={asmText} />
        <button type="button" onClick={downloadAsm} aria-label="Download assembly file" className={toolButton}>
          <Download className="w-3.5 h-3.5" />
          <span>Download .asm</span>
        </button>
      </PanelHeader>
      <AsmLines lines={cg.assembly} />
    </div>
  );
}
