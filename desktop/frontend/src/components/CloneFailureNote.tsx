import { useEffect, useState } from "react";
import { KeyRound, SquareTerminal } from "lucide-react";
import { CheckGHCLI } from "../../bridge/commands";
import { BrowserOpenURL } from "../../bridge/runtime";
import { cloneSignIn } from "../clone/cloneSignIn";
import { modalErrorBannerClass } from "../forms/styles";
import { forgeWords } from "../gitForge";
import { SignInTerminal } from "./SignInTerminal";
import { BTN_ON_NOTE } from "./ui/buttons";

interface CloneFailureNoteProps {
  error: string;
  // The address that was refused.
  url: string;
  // Where its sign-in terminal starts, marked with the computer it clones on.
  cwd: string;
  onThisComputer: boolean;
  onUseSsh: (address: string) => void;
}

const BUTTON = `${BTN_ON_NOTE} py-1!`;

// Why a clone failed. A private repository that turned git away can be cloned
// over SSH from here, or its site signed in to in a terminal right below.
export function CloneFailureNote({ error, url, cwd, onThisComputer, onUseSsh }: CloneFailureNoteProps) {
  const refused = cloneSignIn(url, error);
  const [signingIn, setSigningIn] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [cliFound, setCliFound] = useState(true);
  const checksCli = refused?.kind === "github" && onThisComputer;

  useEffect(() => {
    if (!checksCli) return;
    let live = true;
    CheckGHCLI().then(
      (found: boolean) => live && setCliFound(found !== false),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [checksCli]);

  if (!refused) return <div className={`mt-4 ${modalErrorBannerClass}`}>Couldn't clone the repository. {error}</div>;

  const endSignIn = () => {
    setSigningIn(false);
    setSignedIn(true);
  };
  return (
    <>
      <div role="alert" className={`mt-4 ${modalErrorBannerClass}`}>
        <p>This repository needs a sign-in. Clone it with your SSH key, or sign in to {refused.site} once.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => onUseSsh(refused.ssh)} className={BUTTON}>
            <KeyRound size={13} aria-hidden />
            Use SSH address
          </button>
          {cliFound ? (
            <button type="button" onClick={() => setSigningIn((on) => !on)} aria-expanded={signingIn} className={BUTTON}>
              <SquareTerminal size={13} aria-hidden />
              {signingIn ? "Close sign-in" : `Sign in to ${refused.site}`}
            </button>
          ) : (
            <button type="button" onClick={() => BrowserOpenURL(forgeWords(refused.kind).cliUrl)} className={BUTTON}>
              <SquareTerminal size={13} aria-hidden />
              Get the GitHub CLI to sign in
            </button>
          )}
        </div>
      </div>
      {signingIn && (
        <div className="mt-2">
          <SignInTerminal command={refused.login} cwd={cwd} shown onDone={endSignIn} />
        </div>
      )}
      {signedIn && !signingIn && (
        <p className="mt-2 text-[11px] text-[var(--text-muted)]">
          Once you're signed in to {refused.site}, press Clone repository again.
        </p>
      )}
    </>
  );
}
