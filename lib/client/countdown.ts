const SECOND = 1000;

/** How far the server's clock is ahead of this device's, from a view and the moment it arrived. */
export function clockOffset(serverNow: number, receivedAt: number): number {
  return serverNow - receivedAt;
}

/** Whole seconds left until a server deadline, read through the local clock. Never negative. */
export function secondsLeft(endsAt: number, localNow: number, offset: number): number {
  return Math.max(0, Math.ceil((endsAt - (localNow + offset)) / SECOND));
}

/** `m:ss`, e.g. 3:00 or 0:45. */
export function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}
