"use client";

import { useMemo, useState } from "react";
import { Check, ChevronRight, Copy } from "lucide-react";
import type { CompileError, Phases, TreeNode } from "@/lib/types";
import { cn } from "@/lib/utils";

const TOKEN_COLORS: Record<string, string> = {
  KEYWORD: "text-leaf border-leaf/40 bg-leaf-wash",
  IDENTIFIER: "text-ink border-line-strong bg-paper",
  INT_LITERAL: "text-amber border-amber/40 bg-amber-wash",
  FLOAT_LITERAL: "text-amber border-amber/40 bg-amber-wash",
  CHAR_LITERAL: "text-[#8c4a2f] dark:text-[#d99a7c] border-[#8c4a2f]/30 bg-[#f3e6de] dark:bg-[#2a1c15]",
  STRING_LITERAL: "text-[#8c4a2f] dark:text-[#d99a7c] border-[#8c4a2f]/30 bg-[#f3e6de] dark:bg-[#2a1c15]",
  OPERATOR: "text-ink-soft border-line-strong bg-secondary",
  PUNCTUATOR: "text-muted-ink border-line bg-transparent",
  PREPROCESSOR: "text-[#6b4f8c] dark:text-[#b59ad6] border-[#6b4f8c]/30 bg-[#ece6f2] dark:bg-[#211b2a]",
};

export function ErrorList({ errors, tone = "error" }: { errors: CompileError[]; tone?: "error" | "warn" }) {
  if (!errors.length) return null;
  return (
    <ul className="mb-3 divide-y divide-rust/15 overflow-hidden rounded-md border border-rust/35 bg-rust-wash">
      {errors.map((e, i) => (
        <li key={i} className="flex gap-3 px-3 py-2 text-[13px]">
          <span className={cn("shrink-0 font-mono text-[12px]", tone === "error" ? "text-rust" : "text-amber")}>
            line {e.line}
          </span>
          <span className="text-ink">{e.message}</span>
        </li>
      ))}
    </ul>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-[13px] text-muted-ink">{children}</p>;
}

const th = "sticky top-0 z-[1] border-b border-line bg-sheet px-2.5 py-1.5 text-left font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-ink";
const td = "border-b border-line/70 px-2.5 py-1 align-top";

function TableShell({ children, maxHeight = "max-h-80" }: { children: React.ReactNode; maxHeight?: string }) {
  return (
    <div className={cn("hf-scroll overflow-auto rounded-md border border-line bg-sheet", maxHeight)}>
      <table className="w-full border-collapse text-[12.5px]">{children}</table>
    </div>
  );
}

const TOKEN_LIMIT = 2000;

export function LexicalView({ data }: { data: Phases["lexical"] }) {
  return (
    <div>
      <ErrorList errors={data.errors} />
      {data.tokens.length > TOKEN_LIMIT && (
        <p className="mb-2 text-[12px] text-amber">Showing the first {TOKEN_LIMIT} of {data.tokens.length} tokens.</p>
      )}
      {data.tokens.length === 0 ? (
        <Empty>No tokens.</Empty>
      ) : (
        <TableShell maxHeight="max-h-96">
          <thead>
            <tr>
              <th className={cn(th, "w-12")}>#</th>
              <th className={cn(th, "w-16")}>Line</th>
              <th className={th}>Type</th>
              <th className={th}>Lexeme</th>
            </tr>
          </thead>
          <tbody>
            {data.tokens.slice(0, TOKEN_LIMIT).map((t) => (
              <tr key={t.index} className="hover:bg-leaf-wash/50">
                <td className={cn(td, "font-mono text-muted-ink")}>{t.index}</td>
                <td className={cn(td, "font-mono text-muted-ink")}>
                  {t.line}:{t.col}
                </td>
                <td className={td}>
                  <span className={cn("inline-block rounded-[4px] border px-1.5 py-px font-mono text-[10.5px] tracking-wide", TOKEN_COLORS[t.type] ?? "")}>
                    {t.type}
                  </span>
                </td>
                <td className={cn(td, "font-mono break-all text-ink")}>{t.lexeme}</td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}

function TreeItem({ node, depth }: { node: TreeNode; depth: number }) {
  const [open, setOpen] = useState(depth < 4);
  const hasChildren = node.children.length > 0;
  const colon = node.label.indexOf(": ");
  const kind = colon >= 0 ? node.label.slice(0, colon) : node.label;
  const detail = colon >= 0 ? node.label.slice(colon + 2) : "";
  return (
    <li>
      <button
        type="button"
        onClick={() => hasChildren && setOpen(!open)}
        className={cn(
          "group flex w-full items-center gap-1 rounded-[4px] py-[3px] pr-2 text-left font-mono text-[12.5px] hover:bg-leaf-wash/60",
          !hasChildren && "cursor-default",
        )}
      >
        <ChevronRight
          className={cn("size-3.5 shrink-0 text-muted-ink transition-transform", open && "rotate-90", !hasChildren && "invisible")}
        />
        <span className="text-leaf">{kind}</span>
        {detail && <span className="truncate text-ink">{detail}</span>}
        <span className="ml-auto pl-3 text-[10.5px] text-muted-ink opacity-0 group-hover:opacity-100">L{node.line}</span>
      </button>
      {hasChildren && open && (
        <ul className="ml-[7px] border-l border-line pl-3">
          {node.children.map((c, i) => (
            <TreeItem key={i} node={c} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function SyntaxView({ data }: { data: Phases["syntax"] }) {
  return (
    <div>
      <ErrorList errors={data.errors} />
      {data.tree && data.status === "passed" ? (
        <div className="hf-scroll max-h-[28rem] overflow-auto rounded-md border border-line bg-sheet p-2">
          <ul>
            <TreeItem node={data.tree} depth={0} />
          </ul>
        </div>
      ) : data.status === "failed" ? (
        <Empty>Fix the syntax errors above to see the parse tree.</Empty>
      ) : (
        <Empty>Skipped because an earlier phase failed.</Empty>
      )}
    </div>
  );
}

export function SemanticView({ data }: { data: Phases["semantic"] }) {
  return (
    <div>
      <ErrorList errors={data.errors} />
      {data.symbols.length === 0 ? (
        <Empty>{data.status === "skipped" ? "Skipped because an earlier phase failed." : "No symbols."}</Empty>
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Type</th>
              <th className={th}>Kind</th>
              <th className={th}>Scope</th>
              <th className={cn(th, "w-14")}>Depth</th>
              <th className={cn(th, "w-14")}>Line</th>
            </tr>
          </thead>
          <tbody>
            {data.symbols.map((s, i) => (
              <tr key={i} className="hover:bg-leaf-wash/50">
                <td className={cn(td, "font-mono font-medium text-ink")}>{s.name}</td>
                <td className={cn(td, "font-mono text-leaf")}>{s.type}</td>
                <td className={cn(td, "text-ink-soft")}>{s.kind}</td>
                <td className={cn(td, "font-mono text-ink-soft")}>{s.scope}</td>
                <td className={cn(td, "font-mono text-muted-ink")}>{s.depth}</td>
                <td className={cn(td, "font-mono text-muted-ink")}>{s.line}</td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}

function CodeLines({ lines, marks, className }: { lines: string[]; marks?: ("added" | "removed" | null)[]; className?: string }) {
  return (
    <div className={cn("hf-scroll max-h-96 overflow-auto rounded-md border border-line bg-sheet py-1.5", className)}>
      <ol className="font-mono text-[12.5px] leading-[1.6]">
        {lines.map((line, i) => {
          const mark = marks?.[i];
          return (
            <li
              key={i}
              className={cn(
                "flex gap-3 px-2.5",
                mark === "added" && "bg-leaf-wash",
                mark === "removed" && "bg-rust-wash text-rust line-through decoration-rust/50",
              )}
            >
              <span className="w-6 shrink-0 select-none text-right text-muted-ink/80">{i + 1}</span>
              <span className="whitespace-pre text-ink">{line}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function IntermediateView({ data }: { data: Phases["intermediate"] }) {
  const [mode, setMode] = useState<"tac" | "quads">("tac");
  if (data.status === "skipped") return <Empty>Skipped because an earlier phase failed.</Empty>;
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <div className="flex h-7 overflow-hidden rounded-md border border-line-strong text-[12px]">
          {(["tac", "quads"] as const).map((m, i) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                "px-2.5 font-mono",
                i > 0 && "border-l border-line-strong",
                mode === m ? "bg-ink text-paper" : "text-ink-soft hover:bg-leaf-wash",
              )}
            >
              {m === "tac" ? "Three-address code" : "Quadruples"}
            </button>
          ))}
        </div>
      </div>
      {mode === "tac" ? (
        <CodeLines lines={data.tac} />
      ) : (
        <TableShell maxHeight="max-h-96">
          <thead>
            <tr>
              <th className={cn(th, "w-10")}>#</th>
              <th className={th}>Op</th>
              <th className={th}>Arg 1</th>
              <th className={th}>Arg 2</th>
              <th className={th}>Result</th>
            </tr>
          </thead>
          <tbody>
            {data.quads.map((q, i) => (
              <tr key={i} className="font-mono hover:bg-leaf-wash/50">
                <td className={cn(td, "text-muted-ink")}>{i}</td>
                <td className={cn(td, "text-leaf")}>{q.op}</td>
                <td className={cn(td, "break-all text-ink")}>{q.arg1}</td>
                <td className={cn(td, "break-all text-ink")}>{q.arg2}</td>
                <td className={cn(td, "text-ink")}>{q.result}</td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}

function diffMarks(base: string[], other: string[], mark: "added" | "removed") {
  const counts = new Map<string, number>();
  for (const l of base) counts.set(l, (counts.get(l) ?? 0) + 1);
  return other.map((l) => {
    const n = counts.get(l) ?? 0;
    if (n > 0) {
      counts.set(l, n - 1);
      return null;
    }
    return mark;
  });
}

export function OptimizationView({ data }: { data: Phases["optimization"] }) {
  const afterMarks = useMemo(() => diffMarks(data.before, data.after, "added"), [data]);
  const beforeMarks = useMemo(() => diffMarks(data.after, data.before, "removed"), [data]);
  if (data.status === "skipped") return <Empty>Skipped because an earlier phase failed.</Empty>;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 xl:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-1 flex items-baseline justify-between font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-ink">
            <span>Before</span>
            <span>{data.before.length} lines</span>
          </div>
          <CodeLines lines={data.before} marks={beforeMarks} />
        </div>
        <div className="min-w-0">
          <div className="mb-1 flex items-baseline justify-between font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-ink">
            <span>After</span>
            <span>{data.after.length} lines</span>
          </div>
          <CodeLines lines={data.after} marks={afterMarks} />
        </div>
      </div>
      <div>
        <div className="mb-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-ink">Changes</div>
        {data.changes.length === 0 ? (
          <Empty>Nothing to optimize. The code is already as simple as these passes can make it.</Empty>
        ) : (
          <ol className="divide-y divide-line overflow-hidden rounded-md border border-line bg-sheet">
            {data.changes.map((c, i) => {
              const colon = c.indexOf(": ");
              return (
                <li key={i} className="flex gap-3 px-3 py-1.5 text-[12.5px]">
                  <span className="w-5 shrink-0 text-right font-mono text-muted-ink">{i + 1}</span>
                  <span>
                    <span className="font-medium text-leaf">{c.slice(0, colon)}</span>
                    <span className="font-mono text-ink"> {c.slice(colon + 2)}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

function AsmLine({ line }: { line: string }) {
  const trimmed = line.trim();
  if (trimmed.startsWith(";")) return <span className="text-muted-ink italic">{line}</span>;
  if (/^[.\w]+:$/.test(trimmed)) return <span className="font-semibold text-leaf">{line}</span>;
  if (/^(section|global|extern|default)\b/.test(trimmed)) return <span className="text-[#6b4f8c] dark:text-[#b59ad6]">{line}</span>;
  const m = line.match(/^(\s*)(\S+)(.*)$/);
  if (!m) return <span>{line}</span>;
  return (
    <span>
      {m[1]}
      <span className="text-leaf">{m[2]}</span>
      <span className="text-ink">{m[3]}</span>
    </span>
  );
}

export function CodegenView({ data }: { data: Phases["codegen"] }) {
  const [copied, setCopied] = useState(false);
  if (data.status === "skipped") return <Empty>Skipped because an earlier phase failed.</Empty>;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.asm.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {}
  };
  return (
    <div className="relative">
      <button
        type="button"
        onClick={copy}
        className="absolute top-2 right-4 z-[2] flex h-7 items-center gap-1.5 rounded-md border border-line-strong bg-sheet px-2 text-[12px] text-ink-soft hover:bg-leaf-wash"
      >
        {copied ? <Check className="size-3.5 text-leaf" /> : <Copy className="size-3.5" />}
        {copied ? "Copied" : "Copy"}
      </button>
      <pre className="hf-scroll max-h-[28rem] overflow-auto rounded-md border border-line bg-sheet p-3 font-mono text-[12.5px] leading-[1.6]">
        {data.asm.map((l, i) => (
          <div key={i} className="min-h-[1.6em] whitespace-pre">
            <AsmLine line={l} />
          </div>
        ))}
      </pre>
    </div>
  );
}
