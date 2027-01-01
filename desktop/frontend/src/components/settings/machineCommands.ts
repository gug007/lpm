import {
  CheckClaudeHooks,
  CheckKokoroInstalled,
  CheckPhononInstalled,
  CrashReportConfig,
  DailyPingAvailable,
  InstallKokoro,
  InstallPhonon,
  ListSystemSounds,
  ListTerminalLooks,
  PeerInvoke,
  ReadBranchNameInstructions,
  ReadCommitInstructions,
  ReadPRDescriptionInstructions,
  ReadPRTitleInstructions,
  ResetClaudeHooks,
  SaveBranchNameInstructions,
  SaveCommitInstructions,
  SavePRDescriptionInstructions,
  SavePRTitleInstructions,
  UninstallKokoro,
  UninstallPhonon,
} from "../../../bridge/commands";
import { listMonospaceFonts, mergeFontLists } from "../terminal/fontDetect";
import { listShells, parseShellList, type ShellChoice } from "../../shells";
import { LOCAL_GENERATE, peerGenerate, type GenerateCommands } from "./generateCommands";
import { LOCAL_SPEECH, peerSpeech, type SpeechCommands } from "./speechCommands";
import {
  LOCAL_MOBILE,
  LOCAL_TAILNET,
  peerMobile,
  peerTailnet,
  type MobileCommands,
  type TailnetCommands,
} from "./mobileCommands";
import { LOCAL_MAIL, peerMail, type MailCommands } from "./mailCommands";
import { LOCAL_STATUS_LINE, peerStatusLine, type StatusLineCommands } from "./statusLineCommands";
import { LOCAL_TELEGRAM, peerTelegram, type TelegramCommands } from "./telegramCommands";
import { LOCAL_TEMPLATES, peerTemplates, type TemplateCommands } from "./templateCommands";

// ClaudeHooksStatus in hooks/claude.rs.
export interface ClaudeHooksCheck {
  settingsExists: boolean;
  hooksInstalled: boolean;
  hooksDisabled: boolean;
  helperMissing: boolean;
}

// A command run on a connected machine, by name.
export type MachineRun = (cmd: string, args?: Record<string, unknown>) => Promise<any>;

// The AI instructions a machine applies to all of its projects (templates.rs).
export type InstructionKind = "commit" | "prTitle" | "prDescription" | "branchName";

// What Settings rows, and the pages they open, run on the machine they configure.
export interface MachineCommands {
  listSystemSounds: () => Promise<string[]>;
  listMonospaceFonts: () => Promise<string[]>;
  // The shells a new plain terminal can open in there (shells.rs).
  listShells: () => Promise<ShellChoice[]>;
  // Other terminals' fonts and colors found on the machine (termlook/).
  listTerminalLooks: () => Promise<TerminalLook[]>;
  checkClaudeHooks: () => Promise<ClaudeHooksCheck>;
  resetClaudeHooks: () => Promise<void>;
  readInstructions: (kind: InstructionKind) => Promise<string>;
  saveInstructions: (kind: InstructionKind, content: string) => Promise<void>;
  statusLine: StatusLineCommands;
  templates: TemplateCommands;
  telegram: TelegramCommands;
  // The mail accounts automations there can start from (mail_accounts.rs).
  mail: MailCommands;
  mobile: MobileCommands;
  tailnet: TailnetCommands;
  // The keys `lpm generate` and the cloud voices share, saved there and never
  // read back (generate/commands.rs).
  generate: GenerateCommands;
  speech: SpeechCommands;
  // The local Kokoro voice engine (tts.rs).
  kokoroInstalled: () => Promise<boolean>;
  installKokoro: () => Promise<void>;
  uninstallKokoro: () => Promise<void>;
  // The other voice that reads on the machine itself (phonon.rs).
  phononInstalled: () => Promise<boolean>;
  installPhonon: () => Promise<void>;
  uninstallPhonon: () => Promise<void>;
  // Whether the machine's lpm was built to send crash reports (crashreport.rs).
  crashReportsAvailable: () => Promise<boolean>;
  // Whether the machine's lpm was built to send the daily ping (dailyping.rs).
  dailyPingAvailable: () => Promise<boolean>;
}

// A terminal's look as termlook/mod.rs reads it.
export interface TerminalLook {
  app: string;
  fontFamily?: string;
  fontSize?: number;
  themeName?: string;
  colors?: {
    background: string;
    foreground: string;
    cursor?: string;
    selection?: string;
    ansi: string[];
  };
}

const looks = (value: unknown): TerminalLook[] => (Array.isArray(value) ? (value as TerminalLook[]) : []);

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

const LOCAL_INSTRUCTIONS: Record<
  InstructionKind,
  { read: () => Promise<string>; save: (content: string) => Promise<void> }
> = {
  commit: { read: () => ReadCommitInstructions(), save: (c) => SaveCommitInstructions(c) },
  prTitle: { read: () => ReadPRTitleInstructions(), save: (c) => SavePRTitleInstructions(c) },
  prDescription: {
    read: () => ReadPRDescriptionInstructions(),
    save: (c) => SavePRDescriptionInstructions(c),
  },
  branchName: { read: () => ReadBranchNameInstructions(), save: (c) => SaveBranchNameInstructions(c) },
};

// The infix of each kind's read_…_instructions / save_…_instructions command.
const INSTRUCTION_COMMAND: Record<InstructionKind, string> = {
  commit: "commit",
  prTitle: "pr_title",
  prDescription: "pr_description",
  branchName: "branch_name",
};

// This computer's system sounds, asked for once: a project's menu lists them
// each time it opens.
let systemSounds: Promise<string[]> | null = null;

export const LOCAL_COMMANDS: MachineCommands = {
  listSystemSounds: () =>
    (systemSounds ??= ListSystemSounds()
      .then(strings)
      .catch((error: unknown) => {
        systemSounds = null;
        throw error;
      })),
  listMonospaceFonts,
  listShells: () => listShells().then((list) => list.shells),
  listTerminalLooks: () => ListTerminalLooks().then(looks),
  checkClaudeHooks: () => CheckClaudeHooks(),
  resetClaudeHooks: () => ResetClaudeHooks(),
  readInstructions: (kind) => LOCAL_INSTRUCTIONS[kind].read(),
  saveInstructions: (kind, content) => LOCAL_INSTRUCTIONS[kind].save(content),
  statusLine: LOCAL_STATUS_LINE,
  templates: LOCAL_TEMPLATES,
  telegram: LOCAL_TELEGRAM,
  mail: LOCAL_MAIL,
  mobile: LOCAL_MOBILE,
  tailnet: LOCAL_TAILNET,
  generate: LOCAL_GENERATE,
  speech: LOCAL_SPEECH,
  kokoroInstalled: () => CheckKokoroInstalled().then(Boolean),
  installKokoro: () => InstallKokoro(),
  uninstallKokoro: () => UninstallKokoro(),
  phononInstalled: () => CheckPhononInstalled().then(Boolean),
  installPhonon: () => InstallPhonon(),
  uninstallPhonon: () => UninstallPhonon(),
  crashReportsAvailable: () => CrashReportConfig().then(Boolean),
  dailyPingAvailable: () => DailyPingAvailable().then(Boolean),
};

// The machine a page opened from Settings edits: a connected one's slug and
// name (both null for this machine), and the commands its pages run there.
export interface MachineScope {
  slug: string | null;
  name: string | null;
  commands: MachineCommands;
}

export const THIS_MACHINE: MachineScope = { slug: null, name: null, commands: LOCAL_COMMANDS };

// A connected machine's fonts are only the ones it lists: the probe that finds
// fonts a backend misses measures this machine's.
export function peerCommands(slug: string): MachineCommands {
  const run: MachineRun = (cmd, args = {}) => PeerInvoke(slug, cmd, args);
  return {
    listSystemSounds: () => run("list_system_sounds").then(strings),
    listMonospaceFonts: () =>
      run("list_monospace_fonts").then((fonts) => mergeFontLists(strings(fonts), [])),
    listShells: () => run("list_shells", { projectName: null }).then((v) => parseShellList(v).shells, () => []),
    listTerminalLooks: () => run("list_terminal_looks").then(looks, () => []),
    checkClaudeHooks: () => run("check_claude_hooks"),
    resetClaudeHooks: () => run("reset_claude_hooks").then(() => undefined),
    readInstructions: (kind) =>
      run(`read_${INSTRUCTION_COMMAND[kind]}_instructions`).then((text) => (typeof text === "string" ? text : "")),
    saveInstructions: (kind, content) =>
      run(`save_${INSTRUCTION_COMMAND[kind]}_instructions`, { content }).then(() => undefined),
    statusLine: peerStatusLine(run),
    templates: peerTemplates(run),
    telegram: peerTelegram(run),
    mail: peerMail(run),
    mobile: peerMobile(slug, run),
    tailnet: peerTailnet(run),
    generate: peerGenerate(run),
    speech: peerSpeech(run),
    kokoroInstalled: () => run("check_kokoro_installed").then(Boolean),
    installKokoro: () => run("install_kokoro"),
    uninstallKokoro: () => run("uninstall_kokoro"),
    phononInstalled: () => run("check_phonon_installed").then(Boolean),
    installPhonon: () => run("install_phonon"),
    uninstallPhonon: () => run("uninstall_phonon"),
    crashReportsAvailable: () => run("crash_report_config").then(Boolean),
    dailyPingAvailable: () => run("daily_ping_available").then(Boolean),
  };
}

const peerCommandsBySlug = new Map<string, MachineCommands>();

// The commands of this machine (null) or a connected one, the same object each
// time so hooks can depend on it.
export function machineCommands(slug: string | null): MachineCommands {
  if (!slug) return LOCAL_COMMANDS;
  let commands = peerCommandsBySlug.get(slug);
  if (!commands) {
    commands = peerCommands(slug);
    peerCommandsBySlug.set(slug, commands);
  }
  return commands;
}
