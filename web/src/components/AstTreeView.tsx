"use client";

import React, { useState } from "react";
import { ChevronRight, ChevronDown } from "lucide-react";
import { AstNodeJson } from "@/lib/types";

function getKindTint(kind: string): string {
  switch (kind) {
    case "Program":
    case "ClassDecl":
    case "FuncDecl":
      return "text-syn-kw";
    case "If":
    case "While":
    case "For":
    case "Return":
      return "text-syn-lit";
    case "Decl":
    case "ArrayDecl":
    case "Assign":
    case "Param":
      return "text-syn-id";
    case "BinaryOp":
    case "UnaryOp":
    case "Call":
    case "MethodCall":
      return "text-syn-op";
    default:
      return "text-muted";
  }
}

function AstNodeRow({ node, depth }: { node: AstNodeJson; depth: number }) {
  const [open, setOpen] = useState(depth < 3);
  const hasChildren = node.children && node.children.length > 0;

  return (
    <div>
      <button
        type="button"
        disabled={!hasChildren}
        onClick={() => hasChildren && setOpen((v) => !v)}
        aria-expanded={hasChildren ? open : undefined}
        style={{ paddingLeft: `${depth * 16 + 6}px` }}
        className={`w-full flex items-center gap-2 py-1 pr-3 text-left text-xs font-mono rounded-md transition-colors ${
          hasChildren
            ? "cursor-pointer hover:bg-primary/8 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
            : "cursor-default"
        }`}
      >
        <span className="w-3.5 h-3.5 inline-flex items-center justify-center text-faint shrink-0">
          {hasChildren ? (
            open ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )
          ) : (
            <span className="w-1 h-1 rounded-full bg-faint" />
          )}
        </span>

        <span className={`font-semibold ${getKindTint(node.kind)}`}>{node.kind}</span>
        <span className="text-ink truncate">{node.label}</span>

        {node.type && node.type !== "unknown" && (
          <span className="text-[10px] px-1.5 py-px rounded-full bg-accent/12 text-accent">
            {node.type}
          </span>
        )}

        <span className="ml-auto text-[11px] text-faint shrink-0 tabular-nums">
          line {node.line}
        </span>
      </button>

      {hasChildren && open && (
        <div className="border-l border-line ml-3">
          {node.children.map((child, idx) => (
            <AstNodeRow key={`${child.kind}-${child.line}-${idx}`} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export function AstTreeView({ root }: { root: AstNodeJson | null }) {
  if (!root) {
    return (
      <p className="text-sm text-muted py-8 text-center">
        No syntax tree yet. Fix the syntax errors above and compile again.
      </p>
    );
  }

  return (
    <div className="overflow-auto flex-1 pr-1">
      <AstNodeRow node={root} depth={0} />
    </div>
  );
}
