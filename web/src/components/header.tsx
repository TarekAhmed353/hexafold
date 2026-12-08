"use client";

import { Moon, Play, Sun } from "lucide-react";
import type { Language, PhaseStatus } from "@/lib/types";
import { SAMPLES } from "@/lib/samples";
import { HexMark } from "./hex-mark";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const LANGUAGES: { id: Language; label: string }[] = [
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
  { id: "java", label: "Java" },
];

interface HeaderProps {
  language: Language;
  onLanguage: (language: Language) => void;
  sampleId: string | null;
  onSample: (id: string) => void;
  dark: boolean;
  onToggleTheme: () => void;
  onRun: () => void;
  running: boolean;
  states?: (PhaseStatus | "idle")[];
}

export function Header({ language, onLanguage, sampleId, onSample, dark, onToggleTheme, onRun, running, states }: HeaderProps) {
  const samples = SAMPLES[language];
  const items = samples.map((s) => ({ value: s.id, label: s.label }));
  const groups = ["Programs", "Errors"] as const;

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-sheet px-3 py-2 sm:px-4">
      <div className="flex items-center gap-2.5 pr-1">
        <HexMark states={states} running={running} />
        <div className="leading-none">
          <div className="font-mono text-[17px] font-semibold tracking-tight text-ink">hexafold</div>
          <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-ink">six-phase compiler</div>
        </div>
      </div>

      <div role="radiogroup" aria-label="Language" className="flex h-8 items-stretch overflow-hidden rounded-md border border-line-strong bg-paper">
        {LANGUAGES.map((l, i) => {
          const active = l.id === language;
          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onLanguage(l.id)}
              className={cn(
                "min-w-12 px-3 font-mono text-[13px] transition-colors focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-leaf",
                i > 0 && "border-l border-line-strong",
                active ? "bg-ink text-paper" : "text-ink-soft hover:bg-leaf-wash",
              )}
            >
              {l.label}
            </button>
          );
        })}
      </div>

      <Select items={items} value={sampleId} onValueChange={(v) => v && onSample(v as string)}>
        <SelectTrigger aria-label="Sample program" className="h-8 min-w-52 rounded-md border-line-strong bg-paper text-[13px]">
          <SelectValue placeholder="Sample programs" />
        </SelectTrigger>
        <SelectContent className="rounded-md border border-line bg-sheet shadow-sm ring-0" alignItemWithTrigger={false}>
          {groups.map((g) => (
            <SelectGroup key={g}>
              <SelectLabel className="font-mono text-[10px] uppercase tracking-[0.14em]">{g}</SelectLabel>
              {samples
                .filter((s) => s.group === g)
                .map((s) => (
                  <SelectItem key={s.id} value={s.id} className="rounded-[4px] text-[13px]">
                    {s.label}
                  </SelectItem>
                ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>

      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          className="grid size-8 place-items-center rounded-md border border-line-strong bg-paper text-ink-soft transition-colors hover:bg-leaf-wash focus-visible:outline-2 focus-visible:outline-leaf"
        >
          {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </button>
        <button
          type="button"
          onClick={onRun}
          disabled={running}
          className="flex h-8 items-center gap-2 rounded-md bg-leaf px-4 text-[13px] font-semibold text-leaf-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf disabled:opacity-70"
        >
          <Play className="size-3.5 fill-current" />
          {running ? "Running" : "Run"}
          <kbd className="hidden rounded-[3px] border border-leaf-ink/30 px-1 font-mono text-[10px] font-normal opacity-80 md:inline">Ctrl+Enter</kbd>
        </button>
      </div>
    </header>
  );
}
