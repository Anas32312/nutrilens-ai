import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Minimal, standalone vitest config — does NOT load the Lovable/TanStack vite
// plugin stack (not needed for these pure-logic tests, and it keeps runs fast
// and network-free). The "@/" alias mirrors tsconfig paths.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
