import { useEffect, useRef, useState } from "react";
import { AudioLines, ImageIcon, KeyRound } from "lucide-react";
import { BrowserOpenURL } from "../../bridge/runtime";
import type { GenerateDecision, GenerateRequest } from "../generate";
import { SPEECH_KEY_URL } from "../speech";
import { useAppStore } from "../store/app";
import { GenerateCardHeader } from "./GenerateCardHeader";
import { PRIMARY_ENTER } from "../shortcutHints";
import { GENERATE_CHIP, isAllowKey } from "./generateCard";
import { GeneratePrompt } from "./GeneratePrompt";
import { GenerateSourceLine } from "./GenerateSourceLine";
import { GenerateSourceThumb } from "./GenerateSourceThumb";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { BTN_PRIMARY, BTN_QUIET, BTN_SECONDARY } from "./ui/buttons";
import { FLOATING_CARD } from "./ui/floatingCard";

function anOrA(word: string): string {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

// One `lpm generate` request: what it will make, from which prompt, for how
// much, and where it goes. The prompt can be fixed before anything is spent,
// and a missing key is typed in right here.
export function GenerateRequestCard({
  request,
  waiting,
  onAnswer,
}: {
  request: GenerateRequest;
  waiting: number;
  onAnswer: (decision: GenerateDecision, prompt?: string, key?: string) => Promise<void>;
}) {
  const [prompt, setPrompt] = useState(request.prompt);
  const [editing, setEditing] = useState(false);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const keyRef = useRef<HTMLInputElement>(null);
  const speech = request.kind === "speech";
  const who = request.agent || "An agent";
  const needsKey = request.needsKey !== null;
  const what = speech ? "make audio" : request.source ? "change an image" : "make an image";
  const allowAsProject = request.projectGrant && !needsKey && !request.overLimit;
  const raise = needsKey ? null : request.raise;
  const project = useAppStore((s) =>
    request.project ? displayNameForProjectName(request.project, s.projects) : "",
  );

  useEffect(() => {
    if (needsKey) keyRef.current?.focus();
  }, [needsKey]);

  const send = async (decision: GenerateDecision) => {
    if (busy) return;
    if (decision !== "deny" && needsKey && !key.trim()) {
      keyRef.current?.focus();
      return;
    }
    setBusy(true);
    await onAnswer(decision, prompt, needsKey ? key.trim() : undefined);
    setBusy(false);
  };
  const primary: GenerateDecision = allowAsProject ? "project" : "once";
  const primaryLabel = needsKey
    ? "Save and continue"
    : allowAsProject
      ? `Allow in ${project}`
      : request.overLimit
        ? "Just this once"
        : "Allow";

  return (
    <section
      aria-labelledby="generate-request-title"
      className={FLOATING_CARD}
      onKeyDown={(e) => {
        if (isAllowKey(e)) {
          e.preventDefault();
          void send(primary);
        }
      }}
    >
      <GenerateCardHeader
        icon={needsKey ? <KeyRound size={15} /> : speech ? <AudioLines size={15} /> : <ImageIcon size={15} />}
        title={
          needsKey
            ? `Add ${anOrA(request.keyLabel)} ${request.keyLabel} key to make this ${speech ? "audio" : "image"}`
            : `${who} wants to ${what}`
        }
        line={
          needsKey
            ? `${who} is waiting. The key stays on this computer, and ${who === "An agent" ? "the agent" : who} only gets the file back.`
            : [project, waiting > 0 ? `${waiting} more waiting` : ""].filter(Boolean).join(" · ")
        }
      />

      {needsKey && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={keyRef}
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Paste key"
            aria-label={`${request.keyLabel} API key`}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-[1_1_240px] rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
          />
          <button
            type="button"
            onClick={() => request.needsKey && BrowserOpenURL(SPEECH_KEY_URL[request.needsKey])}
            className="text-[11px] text-[var(--text-secondary)] underline underline-offset-2 hover:text-[var(--text-primary)]"
          >
            Get a key
          </button>
        </div>
      )}

      <div className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] px-3 py-2">
        {request.source && <GenerateSourceThumb source={request.source} />}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <GeneratePrompt prompt={prompt} editing={editing} speech={speech} onChange={setPrompt} />
          {request.source && <GenerateSourceLine source={request.source} />}
        </div>
        <button
          type="button"
          onClick={() => setEditing((on) => !on)}
          className="shrink-0 text-xs text-[var(--text-secondary)] underline underline-offset-2 hover:text-[var(--text-primary)]"
        >
          {editing ? "Done" : "Edit"}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <span className={GENERATE_CHIP}>{`${request.model} · ${request.provider}`}</span>
        {request.details.map((d) => (
          <span key={d} className={GENERATE_CHIP}>
            {d}
          </span>
        ))}
        <span className={GENERATE_CHIP}>{request.cost}</span>
        <span className={`${GENERATE_CHIP} font-mono`}>{request.out}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`min-w-0 text-[11px] ${
            request.overLimit
              ? "flex-[1_1_100%] text-[var(--accent-amber-text)]"
              : "flex-[1_1_200px] text-[var(--text-muted)]"
          }`}
        >
          {request.overLimit ? `This goes past today's limit. ${request.today}` : request.today}
        </span>
        <button type="button" disabled={busy} onClick={() => void send("deny")} className={`${BTN_QUIET} ml-auto`}>
          {needsKey ? "Cancel" : "Deny"}
        </button>
        {allowAsProject && (
          <button type="button" disabled={busy} onClick={() => void send("once")} className={BTN_SECONDARY}>
            Just this once
          </button>
        )}
        {raise !== null && (
          <button type="button" disabled={busy} onClick={() => void send("raise")} className={BTN_SECONDARY}>
            {`Allow up to $${raise} today`}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void send(primary)}
          className={`${BTN_PRIMARY} flex items-center gap-2`}
          title={PRIMARY_ENTER}
        >
          {primaryLabel}
          <kbd className="font-sans text-[11px] opacity-70">{PRIMARY_ENTER}</kbd>
        </button>
      </div>
    </section>
  );
}
