import React from "react";
import { BoopBotMascot } from "@/components/site/BoopBotMascot";

interface InternMascotBotProps {
  compact?: boolean;
  /** Duration in ms for the initial happy reaction before cycling (default 4000ms). */
  welcomeDurationMs?: number;
}

export function InternMascotBot({
  compact = false,
  welcomeDurationMs = 4000,
}: InternMascotBotProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center select-none ${
        compact ? "py-0" : "py-2"
      }`}
    >
      <BoopBotMascot
        variant="intern"
        initialHoldSec={welcomeDurationMs / 1000}
        sizeClassName={
          compact
            ? "max-w-[76px] max-h-[76px]"
            : "max-w-[175px] max-h-[175px]"
        }
      />
    </div>
  );
}
