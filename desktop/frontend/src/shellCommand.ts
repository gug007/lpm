const SHELLS = new Set([
  "sh",
  "bash",
  "zsh",
  "fish",
  "dash",
  "ksh",
  "tcsh",
  "csh",
  "nu",
  "elvish",
  "xonsh",
  "pwsh",
  "powershell",
  "login",
]);

// Those that say when they run a command and when it ended (shellwrap.rs).
const REPORTING = new Set(["bash", "zsh"]);

function programOf(foreground: string): string {
  const cmd = foreground.trim();
  const exe = /^.*?\.exe\b/i.exec(cmd);
  const first = exe ? exe[0] : (cmd.split(/\s+/)[0] ?? "");
  return first.replace(/^-/, "").split(/[\\/]/).pop()?.replace(/\.exe$/i, "").toLowerCase() ?? "";
}

/** Whether a terminal's foreground command is its shell waiting at the prompt. */
export const isShellAtPrompt = (foreground: string): boolean => SHELLS.has(programOf(foreground));

/** Whether it is a shell that tells lpm what it runs. */
export const shellReports = (foreground: string): boolean => REPORTING.has(programOf(foreground));
