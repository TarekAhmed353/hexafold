"use client";

import { useEffect, useRef } from "react";
import Editor, { loader, type Monaco, type OnMount } from "@monaco-editor/react";
import type { CompileError, Language } from "@/lib/types";

loader.config({ paths: { vs: "/monaco/vs" } });

type EditorInstance = Parameters<OnMount>[0];

const MONACO_LANGUAGE: Record<Language, string> = { c: "c", cpp: "cpp", java: "java" };

function defineThemes(monaco: Monaco) {
  monaco.editor.defineTheme("hexafold-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "comment", foreground: "8a8d82", fontStyle: "italic" },
      { token: "keyword", foreground: "2f6b4f", fontStyle: "bold" },
      { token: "type", foreground: "2f6b4f" },
      { token: "number", foreground: "a0670f" },
      { token: "string", foreground: "8c4a2f" },
      { token: "delimiter", foreground: "5b6056" },
      { token: "identifier", foreground: "1c1f1a" },
      { token: "keyword.directive", foreground: "7a5c99" },
    ],
    colors: {
      "editor.background": "#fbfaf6",
      "editor.foreground": "#1c1f1a",
      "editorLineNumber.foreground": "#b2ad9f",
      "editorLineNumber.activeForeground": "#2f6b4f",
      "editor.lineHighlightBackground": "#f1efe7",
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": "#cfe0d4",
      "editor.inactiveSelectionBackground": "#e3ece5",
      "editorCursor.foreground": "#2f6b4f",
      "editorIndentGuide.background1": "#ebe8de",
      "editorGutter.background": "#fbfaf6",
      "editorError.foreground": "#b3261e",
      "editorWarning.foreground": "#c98a1b",
      "scrollbarSlider.background": "#c4bfb066",
      "scrollbarSlider.hoverBackground": "#c4bfb0aa",
    },
  });
  monaco.editor.defineTheme("hexafold-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "6f7a71", fontStyle: "italic" },
      { token: "keyword", foreground: "7cc29c", fontStyle: "bold" },
      { token: "type", foreground: "7cc29c" },
      { token: "number", foreground: "dba63f" },
      { token: "string", foreground: "d99a7c" },
      { token: "delimiter", foreground: "9aa497" },
      { token: "identifier", foreground: "e3e7de" },
      { token: "keyword.directive", foreground: "b59ad6" },
    ],
    colors: {
      "editor.background": "#121a16",
      "editor.foreground": "#e3e7de",
      "editorLineNumber.foreground": "#4b5a50",
      "editorLineNumber.activeForeground": "#7cc29c",
      "editor.lineHighlightBackground": "#17211c",
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": "#2a4a38",
      "editor.inactiveSelectionBackground": "#1f3328",
      "editorCursor.foreground": "#7cc29c",
      "editorIndentGuide.background1": "#1d2822",
      "editorGutter.background": "#121a16",
      "editorError.foreground": "#e0675d",
      "editorWarning.foreground": "#dba63f",
      "scrollbarSlider.background": "#34433a88",
      "scrollbarSlider.hoverBackground": "#34433acc",
    },
  });
}

interface CodeEditorProps {
  language: Language;
  value: string;
  onChange: (value: string) => void;
  dark: boolean;
  errors: CompileError[];
  onRun: () => void;
}

export function CodeEditor({ language, value, onChange, dark, errors, onRun }: CodeEditorProps) {
  const editorRef = useRef<EditorInstance | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const decorationsRef = useRef<ReturnType<EditorInstance["createDecorationsCollection"]> | null>(null);
  const runRef = useRef(onRun);

  useEffect(() => {
    runRef.current = onRun;
  }, [onRun]);

  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const model = editor.getModel();
    if (!model) return;
    const lineCount = model.getLineCount();
    const markers = errors.map((e) => {
      const line = Math.min(Math.max(e.line, 1), lineCount);
      return {
        severity: monaco.MarkerSeverity.Error,
        message: e.message,
        startLineNumber: line,
        startColumn: 1,
        endLineNumber: line,
        endColumn: model.getLineMaxColumn(line),
      };
    });
    monaco.editor.setModelMarkers(model, "hexafold", markers);
    const lines = Array.from(new Set(markers.map((m) => m.startLineNumber)));
    decorationsRef.current?.set(
      lines.map((line) => ({
        range: new monaco.Range(line, 1, line, 1),
        options: { isWholeLine: true, className: "hf-error-line", linesDecorationsClassName: "hf-error-glyph" },
      })),
    );
  }, [errors, value]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    decorationsRef.current = editor.createDecorationsCollection([]);
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
  };

  return (
    <Editor
      height="100%"
      language={MONACO_LANGUAGE[language]}
      value={value}
      onChange={(v) => onChange(v ?? "")}
      theme={dark ? "hexafold-dark" : "hexafold-light"}
      beforeMount={defineThemes}
      onMount={handleMount}
      loading={<div className="grid h-full place-items-center font-mono text-xs text-muted-ink">loading editor…</div>}
      options={{
        fontFamily: 'ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace',
        fontSize: 13.5,
        lineHeight: 21,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        renderLineHighlight: "line",
        padding: { top: 12, bottom: 12 },
        tabSize: 4,
        automaticLayout: true,
        smoothScrolling: true,
        lineNumbersMinChars: 3,
        fontLigatures: false,
        bracketPairColorization: { enabled: false },
        glyphMargin: false,
        overviewRulerBorder: false,
        hideCursorInOverviewRuler: true,
        scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
      }}
    />
  );
}
