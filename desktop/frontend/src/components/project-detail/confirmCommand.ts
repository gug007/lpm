import type { ActionInfo } from "../../types";
import { substituteCommand } from "./commandInputs";

const DOTS = "••••••";

// Stands in for a secret while the command is put together: it needs no
// quoting, so the dots don't end up in quotes the command doesn't have.
const mark = (index: number) => `__lpm_secret_${index}__`;

/** The command a run of `action` is about to use, with its answers filled in
 *  and the secret ones as dots. */
export function confirmCommand(action: ActionInfo, values: Record<string, string>): string {
  const secrets = (action.inputs ?? []).filter((input) => input.type === "password" && values[input.key]);
  const shown = { ...values };
  secrets.forEach((input, i) => {
    shown[input.key] = mark(i);
  });
  return secrets
    .reduce((cmd, _, i) => cmd.replaceAll(mark(i), DOTS), substituteCommand(action.cmd ?? "", shown))
    .trim();
}
