"use client";

import { useEffect, useState } from "react";
import { formatClock, secondsLeft } from "@/lib/client/countdown";

const TICK_MS = 250;
const URGENT_SECONDS = 10;

type Props = { endsAt: number | null; clockOffset: number };

/** Time left in the phase by the server's clock. Shows nothing when the phase has no deadline. */
export function Countdown({ endsAt, clockOffset }: Props) {
  const [localNow, setLocalNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => setLocalNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [endsAt]);

  if (endsAt === null) return null;
  const left = secondsLeft(endsAt, localNow, clockOffset);
  const isUrgent = left <= URGENT_SECONDS;

  return (
    <time
      role="timer"
      aria-label={`${formatClock(left)} left`}
      className={`font-display text-3xl leading-none tabular-nums transition-colors ${
        isUrgent ? "animate-flicker text-ember" : "text-bone"
      }`}
    >
      {formatClock(left)}
    </time>
  );
}
