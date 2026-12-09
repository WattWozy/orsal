import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same alias as tsconfig "paths": "@/*" → project root.
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
});
