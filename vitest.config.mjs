import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "lcov"],
      include: [
        "src/server/domain/**/*.ts",
        "src/server/application/**/*.ts",
        "src/server/infrastructure/crypto/aes.ts",
        "src/server/infrastructure/http/rfc9457.ts",
        "src/server/infrastructure/http/rate-limit-postgres.ts",
        "src/server/infrastructure/midtrans/client.ts",
        "src/server/infrastructure/voyage/embeddings.ts",
      ],
      thresholds: {
        statements: 85,
        branches: 80,
        functions: 85,
        lines: 85,
      },
    },
  },
});
