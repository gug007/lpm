import type { SignInDecision, SignInRequest } from "../signin";
import { signInHint, type SignInPrimary } from "../signInHint";
import { PRIMARY_ENTER } from "../shortcutHints";
import { SignInDeny } from "./SignInDeny";
import { BTN_PRIMARY, BTN_QUIET, BTN_SECONDARY } from "./ui/buttons";

// What the person can answer while the card asks, or while they sign in
// themselves, with what the main answer means beside it.
export function SignInCardActions({
  request,
  primary,
  project,
  busy,
  ready,
  onPrimary,
  onAnswer,
}: {
  request: SignInRequest;
  primary: SignInPrimary;
  project: string;
  busy: boolean;
  /** False while the main button waits for a new password to be typed. */
  ready: boolean;
  onPrimary: () => void;
  onAnswer: (decision: SignInDecision) => void;
}) {
  const signingIn = primary === "done";
  // A paired computer's agent: the site opens there, so nobody signs in
  // themselves from here.
  const canSelf = !request.machine;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-[1_1_160px] text-[11px] text-[var(--text-muted)]">
        {signInHint(request, primary, project)}
      </span>
      {signingIn ? (
        <button type="button" disabled={busy} onClick={() => onAnswer("cancel")} className={BTN_QUIET}>
          Cancel
        </button>
      ) : (
        <SignInDeny
          site={request.site}
          canNever={request.canNever}
          disabled={busy}
          onDeny={() => onAnswer("deny")}
          onNever={() => onAnswer("never")}
        />
      )}
      {signingIn && canSelf && (
        <button type="button" disabled={busy} onClick={() => onAnswer("show")} className={BTN_SECONDARY}>
          Show browser
        </button>
      )}
      {!signingIn && canSelf && primary !== "self" && (
        <button type="button" disabled={busy} onClick={() => onAnswer("self")} className={BTN_SECONDARY}>
          I’ll sign in myself
        </button>
      )}
      {primary !== "none" && (
        <button
          type="button"
          disabled={busy || !ready}
          onClick={onPrimary}
          className={`${BTN_PRIMARY} flex items-center gap-2`}
          title={PRIMARY_ENTER}
        >
          {
            {
              done: "Done",
              allow: request.login?.rule === "touchId" ? "Allow with Touch ID" : "Allow",
              password: "Save and try again",
              myChrome: "Use My Chrome",
              self: "I’ll sign in myself",
            }[primary]
          }
          <kbd className="font-sans text-[11px] opacity-70">{PRIMARY_ENTER}</kbd>
        </button>
      )}
    </div>
  );
}
