// Bundles the fee payer into dist/wallet/_worker.js.
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  ssr: { target: "webworker", noExternal: true },
  build: { ssr: "server/worker.ts", outDir: "dist/wallet", emptyOutDir: false, minify: true, rollupOptions: { output: { entryFileNames: "_worker.js", codeSplitting: false } } },
});
