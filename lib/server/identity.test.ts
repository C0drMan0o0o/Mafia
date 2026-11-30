import { describe, expect, it } from "vitest";
import {
  generatePlayerId,
  generateRoomCode,
  generateToken,
  hashToken,
  playerForToken,
  ROOM_CODE_PATTERN,
  secureRandom,
} from "./identity";

const SAMPLES = 500;

describe("room codes", () => {
  it("are four capital letters without I or O", () => {
    for (let i = 0; i < SAMPLES; i++) {
      const code = generateRoomCode();
      expect(code).toMatch(ROOM_CODE_PATTERN);
      expect(code).not.toMatch(/[IO]/);
    }
  });
});

describe("player ids", () => {
  it("are unique", () => {
    expect(generatePlayerId()).not.toBe(generatePlayerId());
  });
});

describe("tokens", () => {
  it("are 256-bit base64url strings", () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
  });

  it("are unique", () => {
    expect(generateToken()).not.toBe(generateToken());
  });

  it("hash to a stable SHA-256 hex digest that differs from the token", () => {
    const token = generateToken();
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toContain(token);
  });

  it("are matched to the player whose hash they produce", () => {
    expect(playerForToken({ a: hashToken("x"), b: hashToken("y") }, "y")).toBe("b");
    expect(playerForToken({ a: hashToken("x") }, "z")).toBeNull();
    expect(playerForToken({}, "x")).toBeNull();
  });
});

describe("secureRandom", () => {
  it("returns numbers in [0, 1)", () => {
    for (let i = 0; i < SAMPLES; i++) {
      const value = secureRandom();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
