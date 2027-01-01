// Reading a chip's source again from its card: more or fewer log lines, a
// fresh capture, a narrower diff, a commit without its patch, a pull request
// without its description or discussion. Each returns the new text with what
// it is, for the chip to stand for instead.

import { GetServiceLogs } from "../../bridge/commands";
import {
  branchDiffBlock,
  captureGitDiff,
  captureGitMention,
  commitBlock,
  isDiff,
  uncommittedDiff,
  fencedBlock,
  pullRequestBlock,
  uncommittedFiles,
} from "../mentionGitCapture";
import type { MentionItem } from "../mentions";
import { fileMention, mentionPath } from "../mentionPath";
import { NOTE_HEADING } from "../noteMentions";
import { plural } from "../projectArchive";
import { useAppStore } from "../store/app";
import { captureInteractivePaneLog, captureLastCommand } from "./InteractivePane";
import {
  agentSpec,
  blockBody,
  blockSpec,
  commandSpec,
  commitInfo,
  computerSpec,
  lineCount,
  logSpec,
  LONG_PASTE_LINES,
  onlyErrorLines,
  parseBlock,
  pasteDetail,
  threadDetail,
  threadInfo,
  trimLogBody,
  type Captured,
  type ChipSource,
  type ChipSpec,
  type DiffFile,
} from "./composerChips";
import type { CommandOutput } from "./terminal/commandOutput";

export interface ChipEnv {
  projectName: string;
  cwd: string;
}

/** A picked note, whole, as the prompt carries it. */
export const noteBlock = (note: MentionItem) => fencedBlock(NOTE_HEADING, (note.body ?? "").trim());

const PASTE_CHIP_MIN_CHARS = 2_000;
const QUOTE_CHIP_MIN_LINES = 6;

const now = () => Math.floor(Date.now() / 1000);

export function terminalChip(label: string, body: string, source: ChipSource): Captured {
  return {
    text: fencedBlock("terminal output", body),
    spec: { ...logSpec("terminal", label, body), source: { ...source, capturedAt: now() } },
  };
}

export const TERMINAL_CHIP_LINES = 200;

export const lastCommandOf = (terminalId: string) => captureLastCommand(terminalId, TERMINAL_CHIP_LINES);

export function commandChip({ command, code, output }: CommandOutput, tab: string, terminalId: string): Captured {
  const printed = output.replace(/^\n+|\s+$/g, "");
  const body = printed ? `$ ${command}\n\n${printed}` : `$ ${command}`;
  const spec = commandSpec(body, code);
  return {
    text: fencedBlock(`Last terminal command (exit code ${code})`, body),
    spec: { ...spec, source: { terminalId, tab, exitCode: code, capturedAt: now() } },
  };
}

// What picking a terminal in the "@" list adds: the last command its shell
// finished, or else its last lines. Null when it is empty.
export function terminalPick(label: string, terminalId: string): Captured | null {
  const last = lastCommandOf(terminalId);
  if (last) return commandChip(last, label, terminalId);
  const body = trimLogBody(captureInteractivePaneLog(terminalId, TERMINAL_CHIP_LINES));
  return body ? terminalChip(label, body, { terminalId, lines: TERMINAL_CHIP_LINES }) : null;
}

export function readLastCommand(spec: ChipSpec): Captured {
  const { terminalId = "", tab = spec.label } = spec.source ?? {};
  const last = lastCommandOf(terminalId);
  if (!last) throw new Error("That terminal has no finished command now");
  return commandChip(last, tab, terminalId);
}

export function serviceChip(service: string, body: string, source: ChipSource): Captured {
  return {
    text: fencedBlock(`${service} service logs`, body),
    spec: { ...logSpec("service", service, body), source: { ...source, capturedAt: now() } },
  };
}

// A paste long enough to stand as a chip. A shorter one stays text.
export function pasteChip(text: string): Captured | null {
  const long = text.length >= PASTE_CHIP_MIN_CHARS || lineCount(text.replace(/\n+$/, "")) > LONG_PASTE_LINES;
  return long ? { text, spec: { kind: "paste", label: "Pasted text", detail: pasteDetail(text) } } : null;
}

export function quoteChip(text: string): Captured | null {
  const lines = lineCount(text);
  return lines >= QUOTE_CHIP_MIN_LINES ? { text, spec: { kind: "quote", label: "Quote", detail: plural(lines, "line") } } : null;
}

// The chip an "@" pick that inserts a short reference becomes: a file, folder,
// changed file, branch, a folder on another computer, or another agent tab.
export function referenceChip(item: MentionItem, agent?: string | null): Captured | null {
  switch (item.kind) {
    case "file":
    case "changed":
      return fileMention(item.insert, agent, item);
    case "dir": {
      const path = item.insert.replace(/\/+$/, "");
      return {
        text: `@${mentionPath(item.insert, agent)}`,
        spec: { kind: "dir", label: item.from ? item.label : path, detail: item.from, source: { path } },
      };
    }
    case "branch":
      return { text: `@${item.insert}`, spec: { kind: "branch", label: item.insert } };
    case "agent":
      return { text: item.insert, spec: agentSpec(item.label, item.detail ?? "", item.terminalId ?? "") };
    case "computer": {
      const place = item.detail ?? "";
      const at = place.indexOf(":");
      if (at === -1) return null;
      return { text: item.insert, spec: computerSpec(place.slice(0, at), place.slice(at + 1), item.label) };
    }
  }
  return null;
}

function gitChip(text: string): Captured | null {
  const block = parseBlock(`${text.trimEnd()}\n`);
  const spec = block && blockSpec(block.heading, block.body);
  return spec ? { text, spec } : null;
}

// What a git or GitHub pick stands for. A long diff is cut short, so
// its chip knows the files the text no longer names.
export async function captureGit(item: MentionItem, cwd: string): Promise<{ text: string; chip: Captured | null }> {
  if (!isDiff(item)) {
    const text = await captureGitMention(item, cwd);
    return { text, chip: gitChip(text) };
  }
  const { text, files: fileLines } = await captureGitDiff(item, cwd);
  const files = fileLines.map((f) => f.path);
  const chip = gitChip(text);
  return { text, chip: chip && { text, spec: { ...chip.spec, source: { ...chip.spec.source, files, allFiles: files, fileLines } } } };
}

export function readTerminal(spec: ChipSpec, lines: number): Captured {
  const source = spec.source ?? {};
  // The capture's limit is scrollback beyond the visible screen, so keep the
  // last `lines` of it to give exactly the count picked.
  const body = trimLogBody(captureInteractivePaneLog(source.terminalId ?? "", lines))
    .split("\n")
    .slice(-lines)
    .join("\n");
  if (!body) throw new Error("That terminal has no output now");
  return terminalChip(source.tab ?? spec.label, body, { terminalId: source.terminalId, lines });
}

// The running service's pane, for logs recognized in a draft by name alone.
function paneIndexOf(projectName: string, service: string): number | undefined {
  const project = useAppStore.getState().projects.find((p) => p.name === projectName);
  const at = project?.services.findIndex((s) => s.name === service) ?? -1;
  return at >= 0 ? at : undefined;
}

export async function serviceLogBody(projectName: string, pane: number, lines: number): Promise<string> {
  const out = await GetServiceLogs(projectName, pane, lines);
  return typeof out === "string" ? trimLogBody(out) : "";
}

export async function readService(env: ChipEnv, spec: ChipSpec, lines: number, onlyErrors: boolean): Promise<Captured> {
  const source = spec.source ?? {};
  const service = spec.label;
  const pane = paneIndexOf(env.projectName, service) ?? source.paneIndex;
  if (pane === undefined) throw new Error(`${service} isn't running`);
  const all = await serviceLogBody(env.projectName, pane, lines);
  const body = onlyErrors ? onlyErrorLines(all) : all;
  if (!body) throw new Error(onlyErrors ? "No errors or warnings in these lines" : `No logs for ${service}`);
  return serviceChip(service, body, { ...source, paneIndex: pane, lines, onlyErrors });
}

// `files` out of `all`, the ones the chip had to choose from.
export async function readDiff(
  env: ChipEnv,
  spec: ChipSpec,
  files: string[],
  all: string[],
  known: DiffFile[] = [],
): Promise<Captured> {
  const { text, files: read } = await (spec.source?.branch ? branchDiffBlock(env.cwd, files) : uncommittedDiff(env.cwd, files));
  if (!text) throw new Error("No uncommitted changes in those files");
  const detail = files.length === all.length ? plural(files.length, "file") : `${files.length} of ${plural(all.length, "file")}`;
  const fileLines = [...read, ...known.filter((f) => !read.some((r) => r.path === f.path))];
  return { text, spec: { ...spec, detail, source: { ...spec.source, files, allFiles: all, fileLines } } };
}

// Changes to be read when the prompt goes out, read at once instead.
export async function readDiffNow(env: ChipEnv, spec: ChipSpec, leftOut: string[]): Promise<Captured> {
  const all = await uncommittedFiles(env.cwd);
  const files = all.filter((path) => !leftOut.includes(path));
  return readDiff(env, { kind: spec.kind, label: spec.label }, files, all);
}

export async function readCommit(env: ChipEnv, spec: ChipSpec, withDiff: boolean): Promise<Captured> {
  const sha = spec.source?.sha ?? spec.label;
  const text = await commitBlock(env.cwd, sha, withDiff);
  return { text, spec: { ...spec, detail: commitInfo(blockBody(text)).subject, source: { ...spec.source, sha, withDiff } } };
}

export async function readPullRequest(env: ChipEnv, spec: ChipSpec, description: boolean, discussion: boolean): Promise<Captured> {
  const text = await pullRequestBlock(env.cwd, { description, discussion });
  const detail = threadDetail(threadInfo(blockBody(text)), discussion);
  return { text, spec: { ...spec, detail, source: { ...spec.source, description, discussion } } };
}
