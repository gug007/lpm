import { create } from "zustand";
import { GitFileDiffs, SubmitPullRequestReview } from "../../bridge/commands";
import { BrowserOpenURL } from "../../bridge/runtime";
import { count } from "../count";
import { toast } from "../notifications/toast";
import { placeNote, type FileSides } from "../pullNotePlacing";
import { lineNotes, noteInMessage, pullNotesKey, type PullVerdict } from "../pullReview";
import { pullError, type PullChanges } from "../pulls";
import type { ReviewComment } from "../reviewComments";
import { usePulls } from "./pulls";
import { projectComments, savedComments, useReviewComments } from "./reviewComments";

export interface PullDraft {
  verdict: PullVerdict;
  body: string;
  sending: boolean;
  error: string;
}

export interface ReviewedPull {
  project: string;
  root: string;
  number: number;
  url: string;
}

interface PullReviewStore {
  /** The review being written on each pull request, by its notes' key. */
  drafts: Record<string, PullDraft>;
  edit: (key: string, change: Partial<Pick<PullDraft, "verdict" | "body">>) => void;
  /** Sends the review as it's written, left on `head`. True once GitHub has it. */
  submit: (pull: ReviewedPull, verdict: PullVerdict, head: string) => Promise<boolean>;
}

export const EMPTY_DRAFT: PullDraft = { verdict: "comment", body: "", sending: false, error: "" };

export const usePullReview = create<PullReviewStore>((set, get) => {
  const patch = (key: string, change: Partial<PullDraft>) =>
    set((s) => ({ drafts: { ...s.drafts, [key]: { ...(s.drafts[key] ?? EMPTY_DRAFT), ...change } } }));

  return {
    drafts: {},
    edit: (key, change) => patch(key, { ...change, error: "" }),

    submit: async ({ project, root, number, url }, verdict, head) => {
      const key = pullNotesKey(root, number);
      const draft = get().drafts[key] ?? EMPTY_DRAFT;
      if (draft.sending) return false;
      const notes = savedComments(key);
      patch(key, { sending: true, error: "" });
      try {
        await SubmitPullRequestReview(root, number, verdict, draft.body, head, lineNotes(notes));
      } catch (err) {
        const error = pullError(project, String(err), "submit_pull_request_review", "send a review from here");
        patch(key, { sending: false, error });
        return false;
      }
      const sent = new Set(notes.map((n) => n.id));
      useReviewComments.getState().replace(key, projectComments(key).filter((c) => !sent.has(c.id)));
      set((s) => {
        const { [key]: _sent, ...drafts } = s.drafts;
        return { drafts };
      });
      toast.success(`Your review of #${number} is on GitHub`, {
        action: { label: "Open", onClick: () => BrowserOpenURL(url) },
      });
      if (usePulls.getState().projects[project]?.list) void usePulls.getState().load(project, root, true);
      return true;
    },
  };
});

const sidesOf = (root: string, { base, head, files }: PullChanges, paths: ReadonlySet<string>) =>
  GitFileDiffs(
    root,
    files.filter((f) => paths.has(f.path)),
    "base",
    base,
    head,
  ).catch(() => ({})) as Promise<Record<string, FileSides>>;

// The commits each pull request's notes are written on.
const notedOn = new Map<string, PullChanges>();

/** Moves the notes on a pull request to the same code in `now`, before `now` is
 *  shown. One whose code is gone goes into the review's message, to be kept. */
export async function followCommits(root: string, number: number, now: PullChanges): Promise<void> {
  const key = pullNotesKey(root, number);
  const was = notedOn.get(key);
  notedOn.set(key, now);
  if (!was || (was.base === now.base && was.head === now.head)) return;
  const paths = new Set(projectComments(key).map((c) => c.path));
  if (paths.size === 0) return;
  const [before, after] = await Promise.all([sidesOf(root, was, paths), sidesOf(root, now, paths)]);

  const { drafts } = useReviewComments.getState();
  const placed: ReviewComment[] = [];
  const lost: string[] = [];
  for (const note of projectComments(key)) {
    const moved = placeNote(note, before[note.path], after[note.path]);
    const body = drafts[note.id]?.trim() || note.body;
    if (moved) placed.push(moved);
    else if (body) lost.push(noteInMessage({ ...note, body }));
  }
  useReviewComments.getState().replace(key, placed);
  if (lost.length > 0) {
    const written = usePullReview.getState().drafts[key]?.body ?? "";
    usePullReview.getState().edit(key, { body: [written, ...lost].filter(Boolean).join("\n\n") });
  }
  toast(`New commits came in on #${number}`, {
    description:
      lost.length > 0
        ? `The code under ${count(lost.length, "note", "notes")} is gone, so it's now in your review's message.`
        : "Your notes moved with their code.",
  });
}
