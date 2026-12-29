import { useState } from "react";
import { BrowserOpenURL } from "../../../../bridge/runtime";
import { forgeWords } from "../../../gitForge";
import { ForgeSignInModal } from "./ForgeSignInModal";
import { Row } from "./JobFormRows";
import type { ForgeTrouble } from "./useEventForge";
import type { JobComputer } from "./useJobComputer";

// Says GitHub or GitLab can't be asked yet on the computer the automation runs
// on, with the way to put that right.
export function ForgeSignInRow({ forge, computer }: { forge: ForgeTrouble; computer: JobComputer }) {
  const [signingIn, setSigningIn] = useState(false);
  const words = forgeWords(forge.host.kind);
  const missing = forge.problem === "noCli";

  return (
    <Row label={words.site}>
      <span className="flex items-center gap-3 text-[13px]">
        <span className="text-[var(--accent-amber-text)]">{missing ? "Not installed" : "Not signed in"}</span>
        <button
          type="button"
          onClick={() => (missing ? BrowserOpenURL(words.cliUrl) : setSigningIn(true))}
          aria-label={missing ? `Get the ${words.cliName}` : `Sign in to ${words.site}`}
          className="font-medium text-[var(--accent-cyan-text)] hover:underline"
        >
          {missing ? "Get it" : "Sign in"}
        </button>
      </span>
      <ForgeSignInModal
        open={signingIn}
        host={forge.host}
        computer={computer}
        onClose={() => {
          setSigningIn(false);
          forge.recheck();
        }}
      />
    </Row>
  );
}
