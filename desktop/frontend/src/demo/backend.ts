import { actionCommands } from "./commands/actions";
import { archiveCommands } from "./commands/archive";
import { browserCommands } from "./commands/browser";
import { browserPageCommands } from "./commands/browserPages";
import { cloneCommands } from "./commands/clone";
import { conversationCommands } from "./commands/conversation";
import { sendLaterCommands } from "./commands/sendLater";
import { copyCommands } from "./commands/copies";
import { copyPortsCommands } from "./commands/copyPorts";
import { copyScriptsCommands } from "./commands/copyScripts";
import { copySetupCommands } from "./commands/copySetup";
import { portConflictCommands } from "./commands/portConflicts";
import { diskCommands } from "./commands/disk";
import { diskSpaceCommands } from "./commands/diskSpace";
import { fileCommands } from "./commands/files";
import { fileSearchCommands } from "./commands/fileSearch";
import { gitCommands } from "./commands/git";
import { handoffCommands } from "./commands/handoff";
import { globalConfigCommands } from "./commands/globalConfig";
import { historyCommands } from "./commands/history";
import { portCommands } from "./commands/ports";
import { jobCommands } from "./commands/jobs";
import { generateCommands } from "./commands/generate";
import { speechCommands } from "./commands/speech";
import { mailCommands } from "./commands/mail";
import { memoryCommands } from "./commands/memory";
import { mobileCommands } from "./commands/mobile";
import { talkCommands } from "./commands/talk";
import { keepAwakeCommands } from "./commands/keepAwake";
import { lpmCommandCommands } from "./commands/lpmCommands";
import { mcpServerCommands } from "./commands/mcpServers";
import { skillUpdateCommands } from "./commands/skillUpdates";
import { notesCommands } from "./commands/notes";
import { projectCommands } from "./commands/projects";
import { instructionCommands } from "./commands/instructions";
import { envSecretCommands } from "./commands/envSecrets";
import { loginSecretCommands } from "./commands/loginSecrets";
import { issueCommands } from "./commands/issues";
import { pullRequestCommands } from "./commands/pullRequest";
import { pullsCommands } from "./commands/pulls";
import { repoSetupCommands } from "./commands/repoSetup";
import { reminderCommands } from "./commands/reminders";
import { runAfterCommands } from "./commands/runAfter";
import { serviceCommands } from "./commands/services";
import { serverSetupCommands } from "./commands/serverSetup";
import { sshFolderCommands } from "./commands/sshFolders";
import { settingsCommands } from "./commands/settings";
import { statusCommands } from "./commands/status";
import { signinCommands } from "./commands/signin";
import { shipCommands } from "./commands/ship";
import { sitesCommands } from "./commands/sites";
import { terminalCommands } from "./commands/terminals";
import { toolCommands } from "./commands/tools";
import { accountPinCommands } from "./commands/accountPins";
import { usageCommands } from "./commands/usage";
import { vaultCommands } from "./commands/vault";
import { todoCommands } from "./commands/todos";
import { workSharingCommands } from "./commands/workSharing";
import { DEFAULTS } from "./defaults";

export type CommandMap = Record<string, (args: Record<string, unknown>) => unknown>;

export const HANDLERS: CommandMap = {
  ...settingsCommands,
  ...projectCommands,
  ...archiveCommands,
  ...browserCommands,
  ...browserPageCommands,
  ...cloneCommands,
  ...serverSetupCommands,
  ...sshFolderCommands,
  ...serviceCommands,
  ...terminalCommands,
  ...conversationCommands,
  ...sendLaterCommands,
  ...statusCommands,
  ...gitCommands,
  ...instructionCommands,
  ...envSecretCommands,
  ...loginSecretCommands,
  ...issueCommands,
  ...pullRequestCommands,
  ...shipCommands,
  ...pullsCommands,
  ...repoSetupCommands,
  ...historyCommands,
  ...portCommands,
  ...fileCommands,
  ...fileSearchCommands,
  ...copyCommands,
  ...copyPortsCommands,
  ...copyScriptsCommands,
  ...copySetupCommands,
  ...portConflictCommands,
  ...diskSpaceCommands,
  ...diskCommands,
  ...actionCommands,
  ...usageCommands,
  ...accountPinCommands,
  ...vaultCommands,
  ...reminderCommands,
  ...runAfterCommands,
  ...jobCommands,
  ...toolCommands,
  ...keepAwakeCommands,
  ...sitesCommands,
  ...signinCommands,
  ...generateCommands,
  ...speechCommands,
  ...mailCommands,
  ...memoryCommands,
  ...mobileCommands,
  ...talkCommands,
  ...lpmCommandCommands,
  ...mcpServerCommands,
  ...skillUpdateCommands,
  ...notesCommands,
  ...todoCommands,
  ...handoffCommands,
  ...globalConfigCommands,
  ...workSharingCommands,
};

const warned = new Set<string>();
const trace =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).has("trace");

export function resolveCommand(cmd: string, args: Record<string, unknown>): unknown {
  if (trace) console.debug("[demo]", cmd, args);
  const handler = HANDLERS[cmd];
  if (handler) return handler(args);
  if (cmd in DEFAULTS) return structuredClone(DEFAULTS[cmd]);
  if (!warned.has(cmd)) {
    warned.add(cmd);
    console.warn(`[demo] no handler or default for "${cmd}"`);
  }
  return null;
}
