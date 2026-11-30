import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
    coverage: {
      include: ["lib/game/**", "lib/server/**", "lib/client/**"],
      exclude: ["**/*.test.ts", "lib/game/test-utils.ts"],
    },
  },
});
