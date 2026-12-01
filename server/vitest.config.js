import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    globalSetup: ["./tests/setup/globalSetup.js"],
    setupFiles: ["./tests/setup/vitest.setup.js"],
    testTimeout: 60000,
    hookTimeout: 60000,
    pool: "forks",
    fileParallelism: false,
    include: ["tests/**/*.test.js"],
  },
});
