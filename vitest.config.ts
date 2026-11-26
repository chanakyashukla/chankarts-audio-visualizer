import { defineConfig } from "vitest/config";

// Logic-level tests (parsers, settings, registry, analysis helpers) run in
// the node environment with stubbed 2D contexts - no DOM needed.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 20000,
  },
});
