import { defineConfig, type Plugin } from "vite";

// What lpm Link draws diagrams with: the desktop's own drawing code and Mermaid
// in one file, for both phone apps to bundle. Run it again after changing
// src/components/diagram or Mermaid's version, and commit what it writes.

// Two megabytes no diagram needs unless it asks: another layout, and math in labels.
const LEFT_OUT = [/^katex$/, /\/elk-[A-Z0-9]+\.mjs$/];

// Mermaid names its own files, so one that's no longer found by name is an error
// rather than two megabytes more in both apps.
function leaveOut(): Plugin {
  const unseen = new Set(LEFT_OUT);
  return {
    name: "lpm-leave-out",
    enforce: "pre",
    resolveId(id) {
      const found = LEFT_OUT.find((name) => name.test(id));
      if (!found) return null;
      unseen.delete(found);
      return "\0left-out";
    },
    load: (id) => (id === "\0left-out" ? "export default {};" : null),
    buildEnd(error) {
      if (!error && unseen.size > 0) this.error(`Nothing to leave out matches ${[...unseen].join(", ")}`);
    },
  };
}

export default defineConfig({
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [leaveOut()],
  publicDir: false,
  build: {
    target: "es2022",
    outDir: "../../mobile/shared/web/diagram",
    emptyOutDir: false,
    chunkSizeWarningLimit: 5000,
    lib: {
      entry: "src/components/diagram/phonePage.ts",
      formats: ["iife"],
      name: "lpmDiagram",
      fileName: () => "diagram.js",
    },
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
