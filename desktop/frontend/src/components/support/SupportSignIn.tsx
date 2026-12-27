import { cliLoginCommand } from "../../gitForge";
import { SignInTerminal } from "../SignInTerminal";

const SIGN_IN = `${cliLoginCommand(null)} --hostname github.com --web`;

// GitHub's own sign-in, inside the support window.
export function SupportSignIn({ cwd, shown, onDone }: { cwd: string; shown: boolean; onDone: () => void }) {
  return <SignInTerminal command={SIGN_IN} cwd={cwd} shown={shown} onDone={onDone} />;
}
