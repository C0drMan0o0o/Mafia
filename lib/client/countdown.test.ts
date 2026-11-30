import { describe, expect, it } from "vitest";
import { clockOffset, formatClock, secondsLeft } from "./countdown";

describe("clockOffset", () => {
  it("is positive when the server's clock is ahead", () => {
    expect(clockOffset(10_500, 10_000)).toBe(500);
  });

  it("is negative when this device's clock is ahead", () => {
    expect(clockOffset(10_000, 12_000)).toBe(-2000);
  });
});

describe("secondsLeft", () => {
  it("counts whole seconds up to the deadline", () => {
    expect(secondsLeft(60_000, 0, 0)).toBe(60);
  });

  it("rounds a part second up, so 0 only shows once time is up", () => {
    expect(secondsLeft(60_000, 59_001, 0)).toBe(1);
    expect(secondsLeft(60_000, 60_000, 0)).toBe(0);
  });

  it("corrects for a device clock that runs behind the server", () => {
    expect(secondsLeft(60_000, 0, 20_000)).toBe(40);
  });

  it("never goes below zero", () => {
    expect(secondsLeft(60_000, 90_000, 0)).toBe(0);
  });
});

describe("formatClock", () => {
  it.each([
    [0, "0:00"],
    [9, "0:09"],
    [45, "0:45"],
    [60, "1:00"],
    [185, "3:05"],
    [900, "15:00"],
  ])("formats %i seconds as %s", (seconds, text) => {
    expect(formatClock(seconds)).toBe(text);
  });
});
