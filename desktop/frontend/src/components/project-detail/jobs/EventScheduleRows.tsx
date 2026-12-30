import { SegmentedControl } from "../../ui/SegmentedControl";
import { RowSelect } from "./RowSelect";
import { NamePicker } from "./NamePicker";
import { IssueEventRows } from "./IssueEventRows";
import { MailEventRows } from "./MailEventRows";
import { useJobMailAccounts } from "./useJobMailAccounts";
import { THIS_COMPUTER, type JobComputer } from "./useJobComputer";
import { ForgeSignInRow } from "./ForgeSignInRow";
import type { ForgeTrouble } from "./useEventForge";
import { Card, Row } from "./JobFormRows";
import { branchesOf } from "./eventChoices";
import { useAppStore } from "../../../store/app";
import { peerSlugOf, stripMarker } from "../../../peer/markers";
import type { JobDraft } from "../../../jobsFormat";
import {
  EVENT_OPTIONS,
  eventLimitOptions,
  eventNote,
  heardFromAnyProject,
  isIssueEvent,
  splitNames,
  type JobEventKind,
} from "../../../jobsEvents";

type NamesField = "eventBranches" | "eventServices" | "eventFrom";

interface Names {
  label: string;
  field: NamesField;
  any: string;
  noun: string;
}

const BRANCHES: Omit<Names, "label"> = { field: "eventBranches", any: "Any branch", noun: "branch" };

const NAMES: Partial<Record<JobEventKind, Names>> = {
  ciFailed: { label: "Branches", ...BRANCHES },
  prReviewed: { label: "Into", ...BRANCHES },
  prOpened: { label: "Into", ...BRANCHES },
  serviceCrashed: { label: "Services", field: "eventServices", any: "Any service", noun: "service" },
  agentFinished: { label: "In", field: "eventFrom", any: "This project", noun: "project" },
};

// What starts a job instead of the clock, the names it listens to (picked from
// the project's branches, services and labels, or typed), an email's search
// and account, and how often one may start it. `project` is the one project
// the job runs in, `host` the paired computer it lives on, `computer` the one
// that runs it, and `forge` what keeps GitHub or GitLab from being asked there.
export function EventScheduleRows({
  draft,
  patch,
  problem,
  project,
  host,
  computer = THIS_COMPUTER,
  forge,
  canDuplicate,
  onPickProject,
}: {
  draft: JobDraft;
  patch: (values: Partial<JobDraft>) => void;
  problem: string | null;
  project?: string;
  host?: string;
  computer?: JobComputer;
  forge?: ForgeTrouble | null;
  canDuplicate: boolean;
  // Opens the picker of the projects it runs in.
  onPickProject?: () => void;
}) {
  const projects = useAppStore((s) => s.projects);
  const info = project ? projects.find((p) => p.name === project) : undefined;
  const root = info?.root ?? "";
  const names = NAMES[draft.eventOn];
  const standalone = !draft.everyProject && draft.targets.length === 0;
  const noMail = useJobMailAccounts(computer)?.length === 0;

  // The names the job's own computer knows them by.
  const load = (field: NamesField): (() => Promise<string[]>) | undefined => {
    if (field === "eventFrom") {
      const own = projects.filter((p) => !p.parentName && (peerSlugOf(p.name) ?? undefined) === host);
      return () => Promise.resolve(own.map((p) => stripMarker(p.name)));
    }
    if (!info) return undefined;
    if (field === "eventServices") return () => Promise.resolve(info.allServices.map((s) => s.name));
    return () => branchesOf(info.root);
  };

  const setEvent = (on: JobEventKind) => {
    const next: Partial<JobDraft> = { eventOn: on };
    // An issue's work goes on a branch named from it.
    if (isIssueEvent(on) && !isIssueEvent(draft.eventOn) && canDuplicate && draft.duplicateMode === "none") {
      next.duplicateMode = "worktree";
    }
    patch(next);
  };

  return (
    <>
      <Card>
        <Row label="Event">
          <RowSelect
            ariaLabel="Event"
            value={draft.eventOn}
            onChange={(on) => setEvent(on as JobEventKind)}
            options={EVENT_OPTIONS}
          />
        </Row>
        {forge && <ForgeSignInRow forge={forge} computer={computer} />}
        {names && (
          <Row label={names.label}>
            <NamePicker
              key={`${draft.eventOn}-${project ?? ""}`}
              ariaLabel={names.label}
              value={splitNames(draft[names.field])}
              onChange={(picked) => patch({ [names.field]: picked.join(", ") } as Partial<JobDraft>)}
              anyLabel={names.field === "eventFrom" && standalone ? "Any project" : names.any}
              noun={names.noun}
              load={load(names.field)}
            />
          </Row>
        )}
        {draft.eventOn === "mailReceived" && <MailEventRows draft={draft} patch={patch} computer={computer} />}
        {isIssueEvent(draft.eventOn) && (
          <IssueEventRows
            draft={draft}
            patch={patch}
            project={project}
            root={root}
            host={host}
            canDuplicate={canDuplicate}
          />
        )}
        <Row label="At most">
          <SegmentedControl
            variant="subtle"
            ariaLabel="At most"
            value={draft.eventAtMost}
            onChange={(eventAtMost) => patch({ eventAtMost })}
            options={eventLimitOptions(draft.eventOn)}
          />
        </Row>
      </Card>
      <div className="mt-2 space-y-1 px-1 text-[12px] leading-snug">
        {heardFromAnyProject(draft) && (
          <p className="text-[var(--accent-amber-text)]">
            It starts for any of your projects, and runs in your home folder.{" "}
            {onPickProject && (
              <button
                type="button"
                onClick={onPickProject}
                className="font-medium text-[var(--accent-cyan-text)] hover:underline"
              >
                Pick a project
              </button>
            )}
          </p>
        )}
        <p className="text-[var(--text-muted)]">{eventNote(draft.eventOn, noMail)}</p>
        {problem && <p className="text-[var(--accent-amber-text)]">{problem}</p>}
      </div>
    </>
  );
}
