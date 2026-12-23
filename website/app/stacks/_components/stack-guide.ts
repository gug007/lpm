import type { RelatedLink } from "@/components/related-pages";
import {
  BEST_TERMINAL_MAC_PATH,
  LINUX_TERMINAL_DEVELOPERS_PATH,
  MAC_TERMINAL_DEVELOPERS_PATH,
  PORT_IN_USE_PATH,
  PROCFILE_PATH,
  VS_BASE_PATH,
  WEBSITE_LOGIN_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
  WORKTREE_AGENTS_PATH,
} from "@/lib/links";
import type { Stack } from "@/lib/stacks";

const GUIDES = {
  ports: {
    href: PORT_IN_USE_PATH,
    title: "Port already in use?",
    description:
      "Find what holds port 3000, 5173 or 8000 and stop it, on Mac, Windows and Linux.",
  },
  procfile: {
    href: PROCFILE_PATH,
    title: "Run a Procfile locally",
    description:
      "The Foreman and Overmind commands you know, next to their lpm ones.",
  },
  worktrees: {
    href: WORKTREE_AGENTS_PATH,
    title: "Git worktrees for AI agents",
    description:
      "Which files a new worktree leaves behind, and how to bring your .env along.",
  },
  login: {
    href: WEBSITE_LOGIN_PATH,
    title: "Let an agent use a site you sign in to",
    description:
      "You sign in once in the project's browser, and the agent never sees your password.",
  },
  mac: {
    href: MAC_TERMINAL_DEVELOPERS_PATH,
    title: "Mac terminal for developers",
    description:
      "Every service of a full stack in its own tab, started and stopped together.",
  },
  bestMac: {
    href: BEST_TERMINAL_MAC_PATH,
    title: "Best terminal for Mac",
    description: "Eight free terminal apps compared, and who each one suits.",
  },
  windows: {
    href: WINDOWS_TERMINAL_DEVELOPERS_PATH,
    title: "Terminal for Windows developers",
    description:
      "Run the whole stack on Windows 11, in Git Bash or in a WSL folder.",
  },
  linux: {
    href: LINUX_TERMINAL_DEVELOPERS_PATH,
    title: "Terminal for Linux developers",
    description:
      "The same project view on 64-bit Linux, from a .deb, .rpm or AppImage.",
  },
  compare: {
    href: VS_BASE_PATH,
    title: "Compose, tmux, PM2 and lpm compared",
    description: "Which one should start your dev stack, and when to mix them.",
  },
} satisfies Record<string, RelatedLink>;

const BY_STACK: Record<string, keyof typeof GUIDES> = {
  nextjs: "ports",
  vite: "ports",
  "react-router": "login",
  nuxt: "bestMac",
  sveltekit: "ports",
  astro: "bestMac",
  angular: "windows",
  express: "ports",
  nestjs: "windows",
  turborepo: "worktrees",
  django: "worktrees",
  fastapi: "ports",
  flask: "linux",
  streamlit: "linux",
  rails: "procfile",
  laravel: "login",
  symfony: "mac",
  "spring-boot": "windows",
  dotnet: "windows",
  phoenix: "procfile",
  go: "procfile",
  rust: "linux",
  expo: "mac",
  flutter: "windows",
  tauri: "linux",
  hugo: "mac",
  "docker-compose": "compare",
};

export function stackGuide(stack: Stack): RelatedLink {
  const guide = BY_STACK[stack.slug];
  if (!guide) throw new Error(`No guide to read on from stack "${stack.slug}"`);
  return GUIDES[guide];
}
