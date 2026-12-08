export type Language = "c" | "cpp" | "java";

export type PhaseStatus = "passed" | "failed" | "skipped";

export type PhaseKey = "lexical" | "syntax" | "semantic" | "intermediate" | "optimization" | "codegen";

export interface CompileError {
  line: number;
  message: string;
}

export interface Token {
  index: number;
  line: number;
  col: number;
  type: string;
  lexeme: string;
}

export interface TreeNode {
  label: string;
  line: number;
  children: TreeNode[];
}

export interface SymbolEntry {
  name: string;
  type: string;
  kind: string;
  scope: string;
  depth: number;
  line: number;
}

export interface Quad {
  op: string;
  arg1: string;
  arg2: string;
  result: string;
}

export interface Phases {
  lexical: { status: PhaseStatus; tokens: Token[]; errors: CompileError[] };
  syntax: { status: PhaseStatus; tree: TreeNode | null; errors: CompileError[] };
  semantic: { status: PhaseStatus; symbols: SymbolEntry[]; errors: CompileError[] };
  intermediate: { status: PhaseStatus; tac: string[]; quads: Quad[] };
  optimization: { status: PhaseStatus; before: string[]; after: string[]; changes: string[] };
  codegen: { status: PhaseStatus; asm: string[] };
}

export type ExecutionStatus = "ok" | "compile_error" | "runtime_error" | "timeout";

export interface Execution {
  status: ExecutionStatus;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timeMs: number;
  cpuMs?: number;
  runner: "local" | "jdoodle";
  note?: string;
  unavailable?: boolean;
}

export interface CompileResponse {
  phases: Phases | null;
  phasesError?: string;
  execution: Execution;
}
