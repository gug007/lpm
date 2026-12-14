import { talkProjectLabel, type TalkProjectOption } from "../../talk/plan";
import { TalkPickMenu } from "./TalkPickMenu";
import { TALK_KEYCAP, TALK_VALUE_MENU } from "./talkStyles";

export const TALK_CANDIDATES_SHOWN = 3;

interface TalkCandidatesProps {
  candidates: string[];
  projects: TalkProjectOption[];
  // Every project, the likely ones first, behind Other….
  picks: { id: string; label: string }[];
  onPick: (project: string) => void;
}

// The projects the sentence could have meant, a tap (or 1–3) each, and the
// rest behind Other….
export function TalkCandidates({ candidates, projects, picks, onPick }: TalkCandidatesProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {candidates.slice(0, TALK_CANDIDATES_SHOWN).map((name, i) => (
        <button key={name} type="button" onClick={() => onPick(name)} className={TALK_VALUE_MENU}>
          <kbd className={TALK_KEYCAP}>{i + 1}</kbd>
          <span className="truncate">{talkProjectLabel(name, projects)}</span>
        </button>
      ))}
      <TalkPickMenu ariaLabel="Pick another project" picks={picks} picked="" onPick={onPick} className={TALK_VALUE_MENU}>
        <span className="text-[var(--text-secondary)]">Other…</span>
      </TalkPickMenu>
    </div>
  );
}
