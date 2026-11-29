// Type-level tests: `tsc --noEmit` (npm run typecheck) enforces these.
import { describe, expectTypeOf, it } from "vitest";
import type { Player, PlayerView, PublicPlayer } from "./types";

describe("role secrecy in view types", () => {
  it("does not let a full Player be used as a PublicPlayer", () => {
    // isHost added so the role is the only thing that can make this fail.
    expectTypeOf<Player & { isHost: boolean }>().not.toExtend<PublicPlayer>();
  });

  it("does not let a PublicPlayer carry a role", () => {
    const leaked = {
      id: "p1",
      name: "Ana",
      alive: true,
      isHost: false,
      role: "mafia",
    } as const;
    expectTypeOf(leaked).not.toExtend<PublicPlayer>();
  });

  it("only exposes PublicPlayer in the view's player list", () => {
    expectTypeOf<PlayerView["players"][number]>().toEqualTypeOf<PublicPlayer>();
  });
});
