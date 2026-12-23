import { relativeAgo } from "./relativeTime";
import { AI_CLI_OPTIONS, type AICLIOption } from "./types";

export interface RecentUse {
  app: string;
  label: string;
  usedAt: number | null;
}

// A folder another app on this computer says the person worked in lately, as
// `recent_folders` reads it. `protectedPlace` names the macOS place (Documents,
// Desktop…) lpm left unread so the access prompt waits for the person's click.
export interface RecentFolder {
  path: string;
  name: string;
  stack: string | null;
  uses: RecentUse[];
  protectedPlace: string | null;
}

export interface SuggestedFolder extends RecentFolder {
  // What Start opens in it.
  agent: AICLIOption | null;
}

const APP_COLORS: Record<string, string> = {
  cursor: "#a3a3a3",
  vscode: "#3b82f6",
  windsurf: "#14b8a6",
  vscodium: "#6366f1",
  jetbrains: "#ec4899",
  claude: "var(--accent-claude)",
  codex: "#10b981",
  gemini: "#0ea5e9",
};

export function appColor(app: string): string {
  return APP_COLORS[app] ?? "var(--text-muted)";
}

export function recentFolders(value: unknown): RecentFolder[] {
  return Array.isArray(value) ? (value as RecentFolder[]) : [];
}

// "Cursor · 12m ago", or just "VS Code" when the app keeps no time.
export function usedLine(use: RecentUse, now = Date.now()): string {
  if (!use.usedAt || use.usedAt > now) return use.label;
  const ago = relativeAgo(Math.floor(use.usedAt / 1000));
  return ago ? `${use.label} · ${ago}` : use.label;
}

// The agent last used in the folder, leaving out any not installed here: an
// editor extension keeps the same history without its CLI.
export function lastAgent(folder: RecentFolder, installed: Record<string, boolean>): AICLIOption | null {
  const app = folder.uses.find((use) => installed[use.app])?.app;
  return AI_CLI_OPTIONS.find((o) => o.value === app) ?? null;
}

// Every app, in the order the folders first mention them.
export function appLabels(folders: RecentFolder[]): string[] {
  const seen = new Set<string>();
  for (const folder of folders) for (const use of folder.uses) seen.add(use.label);
  return [...seen];
}

// "Cursor, Claude Code and Codex"; past three, "Cursor, Claude Code and 4 more
// apps", which still fits on one line under the card's heading.
export function appsPhrase(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? "";
  if (labels.length <= 3) return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
  return `${labels.slice(0, 2).join(", ")} and ${labels.length - 2} more apps`;
}

export function protectedNote(place: string): string {
  const where = place.startsWith("an ") ? `On ${place}` : `In ${place}`;
  return `${where}. macOS asks for access when you add it`;
}

// "Added storefront", "Added storefront and billing-api", "Added a, b and c".
export function addedMessage(names: string[]): string {
  if (names.length > 4) return `Added ${names.length} projects`;
  if (names.length <= 1) return `Added ${names[0] ?? ""}`.trim();
  return `Added ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
