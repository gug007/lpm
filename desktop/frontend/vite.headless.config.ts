import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { monacoDompurify } from "./vite-monaco-dompurify.ts";
import { monacoGutter } from "./vite-monaco-gutter.ts";

// A headless host's page (src/headless/page.ts): the app's own frontend, built
// for Node. Everything is bundled in, happy-dom included, so a host needs no
// node_modules. What only a screen uses stays out: styles, PDF.js's files.
export default defineConfig({
  plugins: [react(), monacoDompurify(), monacoGutter()],
  publicDir: false,
  // A build for Node leaves this to the environment, which would run React's
  // development build (double-run effects and all) on a host.
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  ssr: { noExternal: true, target: "node" },
  build: {
    target: "node20",
    ssr: "src/headless/page.ts",
    outDir: "dist-headless",
    emptyOutDir: true,
    rollupOptions: { output: { format: "esm", entryFileNames: "page.mjs" } },
  },
});
