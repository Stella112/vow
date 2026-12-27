// Bundles server/main.ts and everything it needs into dist/server.mjs.
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  ssr: { target: "node", noExternal: true },
  build: { ssr: "server/main.ts", outDir: "dist", emptyOutDir: false, rollupOptions: { output: { entryFileNames: "server.mjs", codeSplitting: false } } },
});
