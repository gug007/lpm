import { shortAgent } from "./agentHandoff";

const MARKS = /^(?:[#>*+-]+|\d+\.)\s+|\*\*|`/g;

/** A line of a session as plain words. */
export const plainLine = (line: string): string => line.trim().replace(MARKS, "");

function section(content: string, title: string): string[] {
  const lines = content.split("\n");
  const heading = new RegExp(`^##\\s+${title}\\b`, "i");
  const start = lines.findIndex((l) => heading.test(l.trim()));
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^##?\s/.test(l.trim()));
  return end < 0 ? rest : rest.slice(0, end);
}

/** The first line under "## Goal": what the work is about, far more telling
 *  than the session's id. */
export function goalOf(content: string): string {
  return section(content, "Goal").find((l) => l.trim())?.trim() ?? "";
}

function nextOf(content: string): string {
  const timeline = section(content, "Timeline");
  const newest = timeline.findLastIndex((l) => /^###\s/.test(l.trim()));
  if (newest < 0) return "";
  const entry = timeline.slice(newest + 1).map(plainLine);
  const at = entry.findIndex((l) => /^next:/i.test(l));
  if (at < 0) return "";
  return entry[at].slice("next:".length).trim() || (entry[at + 1] ?? "");
}

function firstSentence(lines: string[]): string {
  const start = lines.findIndex((l) => l.trim());
  if (start < 0) return "";
  const rest = lines.slice(start);
  const end = rest.findIndex((l, i) => i > 0 && (!l.trim() || /^\s*(?:[*+-]|\d+\.)\s/.test(l)));
  const text = (end < 0 ? rest : rest.slice(0, end)).map(plainLine).join(" ");
  return /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
}

export interface MemoryStage {
  // Whether `text` is what comes next, rather than how things stand.
  next: boolean;
  text: string;
}

/** Where the work stands: the "Next:" line of the newest timeline entry, else
 *  the first sentence of Current state. */
export function stageOf(content: string): MemoryStage | null {
  const next = nextOf(content);
  if (next) return { next: true, text: next };
  const state = firstSentence(section(content, "Current state"));
  return state ? { next: false, text: state } : null;
}

/** The agent named by the newest timeline entry ("### <date> — <agent>"): who
 *  remembered last. */
export function lastAgentOf(content: string): string {
  const last = content.match(/^###\s.*—\s*(\S+)\s*$/gm)?.at(-1);
  return last ? last.slice(last.lastIndexOf("—") + 1).trim() : "";
}

/** That agent as a sentence starts with it. */
export function lastSaverOf(content: string): string {
  const agent = lastAgentOf(content);
  return agent ? shortAgent(agent.toLowerCase()) : "An agent";
}
