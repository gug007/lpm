import { useState } from "react";
import { BTN_PRIMARY, BTN_QUIET, BTN_SECONDARY } from "./ui/buttons";
import { FIELD_CLASS } from "./ui/fields";

// The code a site asks for while lpm signs an agent in (a text message, an
// email, an app the person keeps): typed here, it goes to the site and lpm
// keeps it nowhere.
export function SignInCodeForm({
  site,
  busy,
  onCode,
  onSelf,
  onCancel,
}: {
  site: string;
  busy: boolean;
  onCode: (code: string) => void;
  onSelf?: () => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const ready = code.trim().length > 0 && !busy;
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onCode(code.trim());
      }}
    >
      <input
        autoFocus
        aria-label={`Sign-in code for ${site}`}
        autoComplete="one-time-code"
        inputMode="numeric"
        spellCheck={false}
        value={code}
        disabled={busy}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Code"
        className={`${FIELD_CLASS} px-3 py-2 font-mono tracking-[0.2em] placeholder:font-sans placeholder:tracking-normal`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-[1_1_200px] text-[11px] text-[var(--text-muted)]">
          {`Type the code ${site} sent you. It goes to the site, and lpm doesn't keep it.`}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className={BTN_QUIET}
        >
          Cancel
        </button>
        {onSelf && (
          <button
            type="button"
            disabled={busy}
            onClick={onSelf}
            className={BTN_SECONDARY}
          >
            I’ll sign in myself
          </button>
        )}
        <button type="submit" disabled={!ready} className={BTN_PRIMARY}>
          Continue
        </button>
      </div>
    </form>
  );
}
