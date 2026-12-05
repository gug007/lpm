// The demo build's server for a headless take: the repo's demo config with file
// watching and HMR off, so an edit made during a take never reloads the page.
import { fileURLToPath } from "node:url";
import base from "../../../../desktop/frontend/vite.demo.config.ts";

const here = fileURLToPath(new URL(".", import.meta.url));

export default {
  ...base,
  server: {
    ...base.server,
    hmr: false,
    watch: null,
    fs: { ...base.server?.fs, allow: [...(base.server?.fs?.allow || []), here, fileURLToPath(new URL("../../../../desktop/frontend", import.meta.url))] },
  },
};
