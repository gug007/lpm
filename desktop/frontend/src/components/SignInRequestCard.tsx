import { useState } from "react";
import { Loader2, LogIn } from "lucide-react";
import type { SignInDecision, SignInRequest } from "../signin";
import { isMac } from "../platform";
import { useAppStore } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { hasPrimaryMod } from "../keyEvents";
import { BTN_PRIMARY, BTN_QUIET, BTN_SECONDARY } from "./ui/buttons";
import { FLOATING_CARD, FLOATING_CARD_TILE } from "./ui/floatingCard";
import { SignInCodeForm } from "./SignInCodeForm";
import { SignInFilling } from "./SignInFilling";
import { SignInReason } from "./SignInReason";
import { SignInSavedLogin } from "./SignInSavedLogin";
import { SignInStageTrack } from "./SignInStageTrack";
import { SignInWarning } from "./SignInWarning";
import { signInSteps } from "../signInSteps";

const PRIMARY_KEYS = isMac ? "⌘↩" : "Ctrl+Enter";

export type SignInAnswerOptions = { always?: boolean; code?: string };

// One `lpm signin` request: which site, for which agent and why. With a saved
// login, Allow has lpm type it in itself; otherwise the person signs in where
// the project's agents browse and says Done. The agent only hears the outcome.
// The card changes in place as it goes, and a track on top shows how far.
export function SignInRequestCard({
  request,
  waiting,
  onAnswer,
}: {
  request: SignInRequest;
  waiting: number;
  onAnswer: (
    decision: SignInDecision,
    options?: SignInAnswerOptions,
  ) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [always, setAlways] = useState(false);
  const who = request.agent || "An agent";
  const waiter = request.agent || "The agent";
  const { stage, login } = request;
  const mine = request.browser === "my-chrome";
  const fillable =
    stage === "asking" && !!login && login.canFill && login.rule !== "self";
  // A paired computer's agent: the site opens there, so nobody signs in
  // themselves from here, only on that Mac (a server has no screen at all).
  const remote = !!request.machine;
  // Another computer's project isn't in this list, so it keeps its id.
  const project = useAppStore((s) =>
    request.project && !remote ? displayNameForProjectName(request.project, s.projects) : request.project,
  );
  const canSelf = !remote;
  const where = `${mine ? "your Chrome" : "the agent browser"}${remote ? ` on ${request.machine}` : ""}`;
  const track = signInSteps(request);
  // Behind an app's "Continue with …" it's the provider that asks for the code.
  const codeSite = login?.via || request.site;

  const send = async (
    decision: SignInDecision,
    options?: SignInAnswerOptions,
  ) => {
    if (busy) return;
    setBusy(true);
    await onAnswer(decision, options);
    setBusy(false);
  };
  const primary = (): void => {
    if (stage === "signingIn") void send("done");
    else if (fillable) void send("allow", { always });
    else if (stage === "asking" && canSelf) void send("self");
  };

  const title = {
    asking: `${who} wants to sign in to ${request.site}`,
    filling: `Signing ${request.agent || "the agent"} in to ${request.site}`,
    code: `${codeSite} asks for a sign-in code`,
    approving: `Approve the sign-in to ${request.site}`,
    signingIn: `Signing in to ${request.site}`,
  }[stage];

  return (
    <section
      aria-labelledby="signin-request-title"
      className={FLOATING_CARD}
      onKeyDown={(e) => {
        if (
          stage !== "code" &&
          stage !== "approving" &&
          e.key === "Enter" &&
          hasPrimaryMod(e)
        ) {
          e.preventDefault();
          primary();
        }
      }}
    >
      {track && <SignInStageTrack track={track} />}

      <div className="flex items-center gap-2.5">
        <span className={FLOATING_CARD_TILE}>
          <LogIn size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="signin-request-title"
            className="text-sm font-semibold text-[var(--text-primary)]"
          >
            {title}
          </h2>
          <p className="truncate text-[11px] text-[var(--text-muted)]">
            {[
              project,
              remote ? request.machine : mine ? "your Chrome" : "agent browser",
              waiting > 0 ? `${waiting} more waiting` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>

      {stage === "asking" && <SignInReason request={request} who={who} />}

      {(stage === "asking" || stage === "signingIn") && request.note && (
        <SignInWarning>{request.note}</SignInWarning>
      )}

      {fillable && login && (
        <SignInSavedLogin
          login={login}
          project={project}
          always={always}
          onAlways={setAlways}
          disabled={busy}
        />
      )}

      {stage === "filling" && (
        <SignInFilling
          waiter={waiter}
          busy={busy}
          onCancel={request.canCancel ? () => void send("cancel") : undefined}
        />
      )}

      {stage === "code" && (
        <SignInCodeForm
          key={request.refusedCodes}
          site={codeSite}
          refusal={request.refusedCodes > 0 ? request.note : ""}
          busy={busy}
          onCode={(code) => void send("code", { code })}
          onSelf={canSelf ? () => void send("self") : undefined}
          onCancel={() => void send("cancel")}
        />
      )}

      {stage === "approving" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex min-w-0 flex-[1_1_200px] items-start gap-2 text-[12px] text-[var(--text-muted)]">
            <Loader2 size={13} className="mt-px shrink-0 animate-spin" />
            {`${request.site} waits for you to approve the sign-in: the prompt it sent your phone, or your security key. ${waiter} waits until then.`}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void send("cancel")}
            className={BTN_QUIET}
          >
            Cancel
          </button>
          {canSelf && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void send("self")}
              className={BTN_SECONDARY}
            >
              I’ll sign in myself
            </button>
          )}
        </div>
      )}

      {(stage === "asking" || stage === "signingIn") && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-[1_1_200px] text-[11px] text-[var(--text-muted)]">
            {hint(request, fillable, where, waiter)}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void send(stage === "signingIn" ? "cancel" : "deny")}
            className={BTN_QUIET}
          >
            {stage === "signingIn" ? "Cancel" : "Deny"}
          </button>
          {stage === "signingIn" && canSelf && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void send("show")}
              className={BTN_SECONDARY}
            >
              Show browser
            </button>
          )}
          {fillable && canSelf && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void send("self")}
              className={BTN_SECONDARY}
            >
              I’ll sign in myself
            </button>
          )}
          {(fillable || canSelf || stage === "signingIn") && (
            <button
              type="button"
              disabled={busy}
              onClick={primary}
              className={`${BTN_PRIMARY} flex items-center gap-2`}
              title={PRIMARY_KEYS}
            >
              {stage === "signingIn"
                ? "Done"
                : fillable
                  ? login?.rule === "touchId"
                    ? "Allow with Touch ID"
                    : "Allow"
                  : "I’ll sign in myself"}
              <kbd className="font-sans text-[11px] opacity-70">
                {PRIMARY_KEYS}
              </kbd>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** The line beside the buttons, in the order lpm Link's card words it. */
function hint(
  request: SignInRequest,
  fillable: boolean,
  where: string,
  waiter: string,
): string {
  const { machine } = request;
  if (request.stage === "signingIn") {
    return `Sign in to ${request.site} in ${where}, then press Done. ${waiter} waits until then.`;
  }
  if (fillable && request.signInThere) {
    return `lpm on ${machine} types the password itself. ${waiter} only hears “signed in” or “denied”.`;
  }
  if (fillable && machine) {
    return `lpm sends ${machine} the password to type in, and nothing else. ${waiter} only hears “signed in” or “denied”.`;
  }
  if (fillable) {
    return `lpm types the password itself. ${waiter} only hears “signed in” or “denied”.`;
  }
  if (request.signInThere) {
    return `To sign in yourself, answer it on ${machine}. ${waiter} only hears the outcome.`;
  }
  if (machine) return `${waiter} hears “denied” until there’s a login to fill.`;
  return `You sign in yourself, in ${where}. ${waiter} only hears whether you did.`;
}
