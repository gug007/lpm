// eslint-disable-next-line no-control-regex
const SEQUENCE = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b./g;

/** What ssh gave as the reason, which is the last thing it writes before it ends. */
export function sshFailureReason(output: string): string | null {
  const lines = output
    .replace(SEQUENCE, "")
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines[lines.length - 1] ?? null;
}

export function stillTryingNotice(reason: string): string {
  return `\x1b[90m[Still trying — ${reason}]\x1b[0m\r\n`;
}
