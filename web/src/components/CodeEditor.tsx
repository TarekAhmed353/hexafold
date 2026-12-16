"use client";

import React, { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { SourceLanguage } from "@/lib/types";
import { LANGUAGE_META } from "@/lib/presets";

interface CodeEditorProps {
  code: string;
  language: SourceLanguage;
  errorLines: number[];
  onChange: (value: string) => void;
  onCompile: () => void;
}

export function CodeEditor({
  code,
  language,
  errorLines,
  onChange,
  onCompile,
}: CodeEditorProps) {
  const [copied, setCopied] = useState(false);
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lines = code.split("\n");
  const errorSet = new Set(errorLines);

  const handleScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      onCompile();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = code.substring(0, start) + "    " + code.substring(end);
      onChange(updated);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      });
    }
  };

  const copyCode = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 rounded-2xl border border-line bg-surface overflow-hidden">
      <div className="flex items-center justify-between h-11 px-4 border-b border-line shrink-0">
        <div className="flex items-baseline gap-3">
          <span className="text-[13px] font-mono font-medium text-ink">
            {LANGUAGE_META[language].fileName}
          </span>
          <span className="text-xs text-faint tabular-nums">
            {lines.length} {lines.length === 1 ? "line" : "lines"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden md:inline text-xs text-faint">
            <kbd className="font-sans">Ctrl</kbd>+<kbd className="font-sans">Enter</kbd> to compile
          </span>
          <button
            type="button"
            onClick={copyCode}
            aria-label="Copy source code"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs text-muted hover:text-ink hover:bg-surface-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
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
        </div>
      </div>

      <div className="relative flex flex-1 min-h-0 overflow-hidden bg-sunken">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="select-none py-4 pl-2 pr-3 text-right font-mono text-[13px] leading-6 text-faint overflow-hidden w-12 shrink-0 border-r border-line"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const hasErr = errorSet.has(lineNum);
            return (
              <div
                key={lineNum}
                className={
                  hasErr
                    ? "text-err font-semibold bg-err/12 -ml-2 -mr-3 pl-2 pr-3 border-r-2 border-err"
                    : undefined
                }
              >
                {lineNum}
              </div>
            );
          })}
        </div>

        <textarea
          ref={textareaRef}
          aria-label="Source code editor"
          value={code}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          placeholder="Write C, C++ or Java code here"
          className="code-font flex-1 w-full resize-none bg-transparent py-4 px-4 text-[13px] leading-6 text-ink caret-primary placeholder:text-faint focus:outline-none overflow-auto"
        />
      </div>
    </div>
  );
}
