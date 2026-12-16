import React from "react";
import { PhaseStatus } from "@/lib/types";

/* The six triangles of a pointy-top hexagon, clockwise from the top.
   Each triangle stands for one compiler phase. */
const CENTER = 12;
const RADIUS = 11;
const corner = (k: number) => {
  const a = ((-90 + 60 * k) * Math.PI) / 180;
  return `${(CENTER + RADIUS * Math.cos(a)).toFixed(2)} ${(CENTER + RADIUS * Math.sin(a)).toFixed(2)}`;
};
const SEGMENTS = Array.from(
  { length: 6 },
  (_, k) => `M${CENTER} ${CENTER} L${corner(k)} L${corner(k + 1)} Z`
);

export type SegmentState = PhaseStatus | "idle" | "dim" | "on";

function segmentClass(state: SegmentState, index: number): string {
  switch (state) {
    case "passed":
      return index % 2 === 0 ? "fill-primary" : "fill-primary/75";
    case "on":
      return "fill-primary";
    case "failed":
      return "fill-err";
    case "blocked":
    case "dim":
      return "fill-line-strong";
    default:
      /* resting logo: alternate the shade so the folds read */
      return index % 2 === 0 ? "fill-primary" : "fill-primary/60";
  }
}

interface HexMarkProps {
  states?: SegmentState[];
  folding?: boolean;
  className?: string;
  title?: string;
  /* colour of the thin gaps between segments; match whatever sits behind the mark */
  gapClass?: string;
}

export function HexMark({
  states,
  folding = false,
  className = "w-7 h-7",
  title,
  gapClass = "stroke-surface",
}: HexMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} ${folding ? "hf-folding" : ""}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {SEGMENTS.map((d, i) => (
        <path
          key={i}
          d={d}
          className={`${segmentClass(states?.[i] ?? "idle", i)} ${gapClass} transition-[fill] duration-300`}
          strokeWidth={0.9}
          strokeLinejoin="round"
          style={folding ? { animationDelay: `${i * 0.2}s` } : undefined}
        />
      ))}
    </svg>
  );
}
