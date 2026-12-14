import { mergeConfig } from "vite";
import base from "./vite.config.ts";

export default mergeConfig(base, {
  resolve: { alias: { mermaid: "/private/tmp/claude-501/s/738182841234/scratchpad/mermaid-stub.js" } },
  server: { hmr: false, watch: null, fs: { allow: ["/private/tmp/claude-501/s/738182841234/scratchpad"] } },
});
