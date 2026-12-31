import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { SignInAnswerOptions, SignInDecision, SignInRequest } from "../signin";
import { signInPrimary } from "../signInHint";
import { signInSteps } from "../signInSteps";
import { useAppStore } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { hasPrimaryMod } from "../keyEvents";
import { BTN_QUIET, BTN_SECONDARY } from "./ui/buttons";
import { FLOATING_CARD } from "./ui/floatingCard";
import { SignInCardActions } from "./SignInCardActions";
import { SignInCardHeader } from "./SignInCardHeader";
import { SignInCodeForm } from "./SignInCodeForm";
import { SignInFilling } from "./SignInFilling";
import { SignInReason } from "./SignInReason";
import { SignInSavedLogin } from "./SignInSavedLogin";
import { SignInStageTrack } from "./SignInStageTrack";
import { SignInWarning } from "./SignInWarning";

// One `lpm signin` request: which site, for which agent and why. With a saved
// login, Allow has lpm type it in itself; otherwise the person signs in where
// the project's agents browse and says Done. The agent only hears the outcome.
// The card changes in place as it goes, and a track on top shows how far.
export function SignInRequestCard({
  request: asked,
  waiting,
  onAnswer,
  onMyChrome,
}: {
  request: SignInRequest;
  waiting: number;
  onAnswer: (decision: SignInDecision, options?: SignInAnswerOptions) => Promise<void>;
  /** Move the project to the person's own Chrome, and sign in there. */
  onMyChrome: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [always, setAlways] = useState(false);
  const [password, setPassword] = useState("");
  const [picked, setPicked] = useState("");
  const login = asked.accounts.find((a) => a.id === picked) ?? asked.login;
  const request = { ...asked, login };
  const who = request.agent || "An agent";
  const waiter = request.agent || "The agent";
  const { stage } = request;
  const primary = signInPrimary(request);
  // Another computer's project isn't in this list, so it keeps its id.
  const project = useAppStore((s) =>
    request.project && !request.machine
      ? displayNameForProjectName(request.project, s.projects)
      : request.project,
  );
  // A paired computer's agent: the site opens there, so nobody signs in
  // themselves from here, only on that Mac (a server has no screen at all).
  const canSelf = !request.machine;
  const track = signInSteps(request);
  // Behind an app's "Continue with …" it's the provider that asks for the code.
  const codeSite = login?.via || request.site;
  // What lpm says of the login it tried isn't about another one.
  const note = login?.id === asked.login?.id ? request.note : "";

  const run = async (answer: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    await answer();
    setBusy(false);
  };
  const send = (decision: SignInDecision, options?: SignInAnswerOptions) =>
    void run(() => onAnswer(decision, options));
  const ready = primary !== "password" || password !== "";
  const press = (): void => {
    if (!ready || primary === "none") return;
    if (primary === "myChrome") return void run(onMyChrome);
    const account = picked ? { login: picked } : {};
    if (primary === "allow") return send("allow", { always, ...account });
    if (primary !== "password") return send(primary);
    send("password", { password, ...account });
    setPassword("");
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
        if (primary !== "none" && e.key === "Enter" && hasPrimaryMod(e)) {
          e.preventDefault();
          press();
        }
      }}
    >
      {track && <SignInStageTrack track={track} />}

      <SignInCardHeader request={request} title={title} project={project} waiting={waiting} />

      {stage === "asking" && <SignInReason request={request} who={who} />}

      {(stage === "asking" || stage === "signingIn") && note && <SignInWarning>{note}</SignInWarning>}

      {stage === "asking" &&
        !request.turnedAway &&
        login &&
        (primary === "allow" || primary === "password" || request.accounts.length > 1) && (
          <SignInSavedLogin
            login={login}
            accounts={request.accounts}
            project={project}
            always={always}
            password={password}
            onPick={(id) => {
              setPicked(id);
              setAlways(false);
              setPassword("");
            }}
            onAlways={setAlways}
            onPassword={setPassword}
            onSave={press}
            disabled={busy}
          />
        )}

      {stage === "filling" && (
        <SignInFilling
          waiter={waiter}
          busy={busy}
          onCancel={request.canCancel ? () => send("cancel") : undefined}
        />
      )}

      {stage === "code" && (
        <SignInCodeForm
          key={request.refusedCodes}
          site={codeSite}
          refusal={request.refusedCodes > 0 ? request.note : ""}
          busy={busy}
          onCode={(code) => send("code", { code })}
          onSelf={canSelf ? () => send("self") : undefined}
          onCancel={() => send("cancel")}
        />
      )}

      {stage === "approving" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex min-w-0 flex-[1_1_200px] items-start gap-2 text-[12px] text-[var(--text-muted)]">
            <Loader2 size={13} className="mt-px shrink-0 animate-spin" />
            {`${request.site} waits for you to approve the sign-in: the prompt it sent your phone, or your security key. ${waiter} waits until then.`}
          </span>
          <button type="button" disabled={busy} onClick={() => send("cancel")} className={BTN_QUIET}>
            Cancel
          </button>
          {canSelf && (
            <button type="button" disabled={busy} onClick={() => send("self")} className={BTN_SECONDARY}>
              I’ll sign in myself
            </button>
          )}
        </div>
      )}

      {(stage === "asking" || stage === "signingIn") && (
        <SignInCardActions
          request={request}
          primary={primary}
          project={project}
          busy={busy}
          ready={ready}
          onPrimary={press}
          onAnswer={send}
        />
      )}
    </section>
  );
}
