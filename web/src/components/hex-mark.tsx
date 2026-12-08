import type { PhaseStatus } from "@/lib/types";

type SegmentState = PhaseStatus | "idle";

const COLORS: Record<SegmentState, string> = {
  idle: "var(--ink)",
  passed: "var(--leaf)",
  failed: "var(--rust)",
  skipped: "var(--line-strong)",
};

const SIZE = 28;
const CENTER = SIZE / 2;
const RADIUS = 11.5;
const GAP = 0.13;

function vertex(i: number) {
  const angle = ((-90 + 60 * i) * Math.PI) / 180;
  return [CENTER + RADIUS * Math.cos(angle), CENTER + RADIUS * Math.sin(angle)];
}

export function HexMark({ states, running = false }: { states?: SegmentState[]; running?: boolean }) {
  return (
    <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" className="shrink-0">
      {Array.from({ length: 6 }, (_, i) => {
        const [x1, y1] = vertex(i);
        const [x2, y2] = vertex(i + 1);
        const sx = x1 + (x2 - x1) * GAP;
        const sy = y1 + (y2 - y1) * GAP;
        const ex = x2 - (x2 - x1) * GAP;
        const ey = y2 - (y2 - y1) * GAP;
        const state = states?.[i] ?? "idle";
        return (
          <line
            key={i}
            x1={sx}
            y1={sy}
            x2={ex}
            y2={ey}
            stroke={running ? "var(--leaf)" : COLORS[state]}
            strokeWidth={3}
            strokeLinecap="round"
            className="hf-segment"
            data-running={running}
            style={{ ["--i" as string]: i }}
          />
        );
      })}
      <circle cx={CENTER} cy={CENTER} r={2.2} fill={running ? "var(--leaf)" : "var(--ink)"} />
    </svg>
  );
}
