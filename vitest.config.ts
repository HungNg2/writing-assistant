import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["{shared,server,addon}/test/**/*.test.ts"] } });
