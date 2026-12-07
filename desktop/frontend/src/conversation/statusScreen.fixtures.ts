import type { StatusGroup } from "./statusScreen";

/** Claude Code 2.1's /status Status tab as it draws it 56 columns wide: values
 *  wrap under themselves, a word too long for the room cut at the edge. */
export const STATUS_COLS = 56;

export const STATUS_ROWS = [
  "  Version:           2.1.337",
  "  Session name:      /rename to add a name",
  "  Session ID:        1f2e3d4c-5b6a-4789-8a7b-6c5d4e3f2",
  "                     a1b",
  "  Session kind:      interactive",
  "  Peer address:      uds:/tmp/cc-socks/43217.sock",
  "  cwd:               /Users/dev/Projects/storefront/pa",
  "                     ckages/web-app/src/components/che",
  "                     ckout",
  "  Login method:      Claude Max account",
  "  Organization:      dev.person@example.com's",
  "                     Organization",
  "  Email:             dev.person@example.com",
  "  Cloud sessions:    Not set up · /web-setup to",
  "                     connect GitHub",
  "",
  "  Model:             opus (claude-opus-5-5)",
  "  MCP servers:       5 connected, 5 need auth, 1",
  "                     disabled, 1 failed · /mcp",
  "  Setting sources:   User settings",
  "  Auto mode server:  Enabled",
  "",
  "  System diagnostics",
  "  ⚠ User settings: defaultMode is ignored outside",
  "    permissions",
];

export const STATUS_TABS = "  Settings  Status   Config   Usage   Stats";
export const STATUS_CLOSE = "  ←/→ to switch · Esc to close";

export const STATUS_READ: StatusGroup[] = [
  {
    rows: [
      { label: "Version", value: "2.1.337" },
      { label: "Session name", value: "/rename to add a name" },
      { label: "Session ID", value: "1f2e3d4c-5b6a-4789-8a7b-6c5d4e3f2a1b" },
      { label: "Session kind", value: "interactive" },
      { label: "Peer address", value: "uds:/tmp/cc-socks/43217.sock" },
      { label: "cwd", value: "/Users/dev/Projects/storefront/packages/web-app/src/components/checkout" },
      { label: "Login method", value: "Claude Max account" },
      { label: "Organization", value: "dev.person@example.com's Organization" },
      { label: "Email", value: "dev.person@example.com" },
      { label: "Cloud sessions", value: "Not set up · /web-setup to connect GitHub" },
    ],
  },
  {
    rows: [
      { label: "Model", value: "opus (claude-opus-5-5)" },
      { label: "MCP servers", value: "5 connected, 5 need auth, 1 disabled, 1 failed · /mcp" },
      { label: "Setting sources", value: "User settings" },
      { label: "Auto mode server", value: "Enabled" },
    ],
  },
  {
    title: "System diagnostics",
    rows: [{ label: "", value: "⚠ User settings: defaultMode is ignored outside permissions" }],
  },
];
