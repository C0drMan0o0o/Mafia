import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { PlayerId } from "@/lib/game";

/** No I or O, so codes are easy to read aloud and type. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const ROOM_CODE_PATTERN = /^[A-Z]{4}$/;

export function generateRoomCode(): string {
  return Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

export function generatePlayerId(): PlayerId {
  return randomUUID();
}

/** 256-bit secret the client keeps for its seat. Only its hash is stored. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Finds the player whose stored hash matches, comparing in constant time. */
export function playerForToken(
  tokenHashes: Record<PlayerId, string>,
  token: string,
): PlayerId | null {
  const candidate = Buffer.from(hashToken(token), "hex");
  for (const [playerId, stored] of Object.entries(tokenHashes)) {
    const storedBuf = Buffer.from(stored, "hex");
    if (storedBuf.length === candidate.length && timingSafeEqual(storedBuf, candidate)) {
      return playerId;
    }
  }
  return null;
}

/** Cryptographically random float in [0, 1) for shuffling roles. */
export function secureRandom(): number {
  return randomBytes(4).readUInt32BE() / 2 ** 32;
}
