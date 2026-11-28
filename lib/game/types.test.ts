// Type-level tests: `tsc --noEmit` (npm run typecheck) enforces these.
import { describe, expectTypeOf, it } from "vitest";
import type { Player, PlayerView, PublicPlayer } from "./types";

describe("role secrecy in view types", () => {
  it("does not let a full Player be used as a PublicPlayer", () => {
    expectTypeOf<Player>().not.toExtend<PublicPlayer>();
  });

  it("does not let a PublicPlayer carry a role", () => {
    const leaked = {
      id: "p1",
      name: "Ana",
      isAlive: true,
      role: "mafia",
    } as const;
    expectTypeOf(leaked).not.toExtend<PublicPlayer>();
  });

  it("only exposes PublicPlayer in the view's player list", () => {
    expectTypeOf<PlayerView["players"][number]>().toEqualTypeOf<PublicPlayer>();
  });
});
