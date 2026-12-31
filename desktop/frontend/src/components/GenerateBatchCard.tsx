import { useState } from "react";
import { AudioLines, ImageIcon } from "lucide-react";
import type { GenerateAnswerGiven, GenerateRequest } from "../generate";
import { batchCost, batchFacts, batchTitle } from "../generateBatch";
import { useAppStore } from "../store/app";
import { GenerateBatchRow } from "./GenerateBatchRow";
import { GenerateCardHeader } from "./GenerateCardHeader";
import { PRIMARY_ENTER } from "../shortcutHints";
import { GENERATE_CHIP, isAllowKey } from "./generateCard";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { BTN_PRIMARY, BTN_QUIET, BTN_SECONDARY } from "./ui/buttons";
import { FLOATING_CARD } from "./ui/floatingCard";

// Everything one agent waits for in one project, answered at once.
export function GenerateBatchCard({
  batch,
  waiting,
  onAnswer,
}: {
  batch: GenerateRequest[];
  waiting: number;
  onAnswer: (answers: GenerateAnswerGiven[]) => Promise<void>;
}) {
  const [prompts, setPrompts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { project: name, projectGrant, today } = batch[0];
  const project = useAppStore((s) => (name ? displayNameForProjectName(name, s.projects) : ""));
  const promptOf = (r: GenerateRequest) => prompts[r.id] ?? r.prompt;
  const facts = batchFacts(batch);

  const send = async (answers: GenerateAnswerGiven[]) => {
    if (busy) return;
    setBusy(true);
    await onAnswer(answers);
    setBusy(false);
  };
  const all = (decision: "deny" | "once") =>
    void send(batch.map((r) => ({ id: r.id, decision, prompt: promptOf(r) })));
  // The project's yes also starts what it has waiting, with the prompts as they
  // came, so the ones changed here are answered before it.
  const allowProject = () => {
    const changed = batch.filter((r) => promptOf(r) !== r.prompt);
    const last = batch.find((r) => !changed.includes(r)) ?? changed.pop()!;
    void send([
      ...changed.map((r) => ({ id: r.id, decision: "once" as const, prompt: promptOf(r) })),
      { id: last.id, decision: "project", prompt: promptOf(last) },
    ]);
  };
  const allow = projectGrant ? allowProject : () => all("once");
  const these = `these ${batch.length}`;

  return (
    <section
      aria-labelledby="generate-request-title"
      className={FLOATING_CARD}
      onKeyDown={(e) => {
        if (isAllowKey(e)) {
          e.preventDefault();
          allow();
        }
      }}
    >
      <GenerateCardHeader
        icon={batch.every((r) => r.kind === "speech") ? <AudioLines size={15} /> : <ImageIcon size={15} />}
        title={batchTitle(batch)}
        line={[project, waiting > 0 ? `${waiting} more waiting` : ""].filter(Boolean).join(" · ")}
      />
      <ul className="max-h-[min(320px,45vh)] overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-primary)]">
        {batch.map((r) => (
          <GenerateBatchRow
            key={r.id}
            request={r}
            facts={facts.own.get(r.id) ?? []}
            prompt={promptOf(r)}
            editing={editing === r.id}
            busy={busy}
            onPrompt={(prompt) => setPrompts((all) => ({ ...all, [r.id]: prompt }))}
            onEditing={(on) => setEditing(on ? r.id : null)}
            onLeaveOut={() => void send([{ id: r.id, decision: "deny" }])}
          />
        ))}
      </ul>
      <div className="flex flex-wrap gap-1.5">
        {[...facts.shared, batchCost(batch)].map((fact) => (
          <span key={fact} className={GENERATE_CHIP}>
            {fact}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-[1_1_200px] text-[11px] text-[var(--text-muted)]">{today}</span>
        <button type="button" disabled={busy} onClick={() => all("deny")} className={BTN_QUIET}>
          Deny all
        </button>
        {projectGrant && (
          <button type="button" disabled={busy} onClick={() => all("once")} className={BTN_SECONDARY}>
            {`Just ${these}`}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={allow}
          className={`${BTN_PRIMARY} flex items-center gap-2`}
          title={PRIMARY_ENTER}
        >
          {projectGrant ? `Allow in ${project}` : `Allow ${these}`}
          <kbd className="font-sans text-[11px] opacity-70">{PRIMARY_ENTER}</kbd>
        </button>
      </div>
    </section>
  );
}
