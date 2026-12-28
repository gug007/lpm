import { create } from "zustand";
import { reviewPrompt, type ReviewComment } from "../reviewComments";

// Comments on a project's changes, waiting to go to an agent as one message.
// Review changes and the chat's diffs share them, so a note left in either goes
// with the rest. Typing lives in `drafts`, apart from the list, so a keystroke
// redraws the box it's typed in and nothing that only reads the list.

const NONE: readonly ReviewComment[] = [];

interface ReviewCommentsState {
  byProject: Record<string, readonly ReviewComment[]>;
  /** What's typed in each open box, by comment; a comment without one shows as saved. */
  drafts: Record<string, string>;
  /** Opens a box for a new comment, or the open one already on those lines, to take
   *  the keyboard: the copy of it drawn in `within`, when that's given. */
  start: (project: string, comment: Omit<ReviewComment, "id" | "body">, within?: Element) => string;
  type: (id: string, text: string) => void;
  /** Opens a saved comment's box, to take the keyboard as `start` does. */
  edit: (project: string, id: string, within?: Element) => void;
  save: (project: string, id: string) => void;
  /** Closes a box: a comment never saved goes with it. */
  cancel: (project: string, id: string) => void;
  remove: (project: string, id: string) => void;
  clear: (project: string) => void;
  /** Puts `comments` in place of the project's, closing the boxes of any that went. */
  replace: (project: string, comments: readonly ReviewComment[]) => void;
}

let seq = 0;

// The box just opened by a click takes the keyboard, in the diff that was clicked;
// one drawn again on scrolling back to it doesn't.
const wantsFocus = new Map<string, Element | undefined>();

// Whether `open`, on the same lines as `comment`, is drawn where that's being left: the
// diffs of two edits each have their own, and share with the file those that say its line.
const drawnWith = (open: ReviewComment, comment: Omit<ReviewComment, "id" | "body">) =>
  open.edit === comment.edit ||
  ((open.edit === undefined || comment.edit === undefined) && open.code === comment.code);

function without(drafts: Record<string, string>, ids: Iterable<string>): Record<string, string> {
  const next = { ...drafts };
  for (const id of ids) delete next[id];
  return next;
}

export const useReviewComments = create<ReviewCommentsState>((set, get) => ({
  byProject: {},
  drafts: {},

  start: (project, comment, within) => {
    const list = get().byProject[project] ?? NONE;
    const open = list.find(
      (c) =>
        c.body === "" &&
        c.path === comment.path &&
        c.side === comment.side &&
        c.line === comment.line &&
        c.endLine === comment.endLine &&
        drawnWith(c, comment),
    );
    if (open) {
      wantsFocus.set(open.id, within);
      return open.id;
    }
    const id = `rc${Date.now().toString(36)}-${++seq}`;
    wantsFocus.set(id, within);
    set((s) => ({
      byProject: { ...s.byProject, [project]: [...list, { ...comment, id, body: "" }] },
      drafts: { ...s.drafts, [id]: "" },
    }));
    return id;
  },

  type: (id, text) => set((s) => (s.drafts[id] === text ? s : { drafts: { ...s.drafts, [id]: text } })),

  edit: (project, id, within) => {
    const { byProject, drafts } = get();
    const c = byProject[project]?.find((x) => x.id === id);
    if (!c || drafts[id] !== undefined) return;
    wantsFocus.set(id, within);
    set((s) => ({ drafts: { ...s.drafts, [id]: c.body } }));
  },

  save: (project, id) => {
    const body = (get().drafts[id] ?? "").trim();
    if (body === "") return get().cancel(project, id);
    set((s) => ({
      byProject: {
        ...s.byProject,
        [project]: (s.byProject[project] ?? NONE).map((c) => (c.id === id ? { ...c, body } : c)),
      },
      drafts: without(s.drafts, [id]),
    }));
  },

  cancel: (project, id) => {
    const c = get().byProject[project]?.find((x) => x.id === id);
    if (c && c.body === "") return get().remove(project, id);
    set((s) => ({ drafts: without(s.drafts, [id]) }));
  },

  remove: (project, id) =>
    set((s) => {
      const list = s.byProject[project] ?? NONE;
      if (!list.some((c) => c.id === id)) return s;
      return {
        byProject: { ...s.byProject, [project]: list.filter((c) => c.id !== id) },
        drafts: without(s.drafts, [id]),
      };
    }),

  clear: (project) =>
    set((s) => {
      const list = s.byProject[project];
      if (!list) return s;
      const { [project]: _gone, ...byProject } = s.byProject;
      return { byProject, drafts: without(s.drafts, list.map((c) => c.id)) };
    }),

  replace: (project, comments) =>
    set((s) => {
      const kept = new Set(comments.map((c) => c.id));
      const gone = (s.byProject[project] ?? NONE).filter((c) => !kept.has(c.id));
      return {
        byProject: { ...s.byProject, [project]: comments },
        drafts: without(s.drafts, gone.map((c) => c.id)),
      };
    }),
}));

export function projectComments(project: string): readonly ReviewComment[] {
  return useReviewComments.getState().byProject[project] ?? NONE;
}

/** The project's comments, the same list until one is added, saved or removed. */
export function useProjectComments(project: string): readonly ReviewComment[] {
  return useReviewComments((s) => s.byProject[project] ?? NONE);
}

/** How many are saved and ready to send. */
export function useSavedCount(project: string): number {
  return useReviewComments((s) => (s.byProject[project] ?? NONE).filter((c) => c.body !== "").length);
}

/** Whether the box drawn as `field` takes the keyboard. */
export function takeFocus(id: string, field?: Element): boolean {
  const within = wantsFocus.get(id);
  if (within?.isConnected && field && !within.contains(field)) return false;
  return wantsFocus.delete(id);
}

/** The saved comments as they now read: one open for editing goes with what's
 *  typed in its box. */
export function savedComments(project: string): ReviewComment[] {
  const { drafts } = useReviewComments.getState();
  return projectComments(project)
    .filter((c) => c.body !== "")
    .map((c) => {
      const typed = drafts[c.id]?.trim();
      return typed && typed !== c.body ? { ...c, body: typed } : c;
    });
}

/** Hands the saved comments to `deliver` as one prompt and, once it takes them,
 *  takes them away, leaving any still being typed. How many went. */
export function sendSaved(project: string, deliver: (prompt: string) => boolean): number {
  const sent = savedComments(project);
  if (sent.length === 0 || !deliver(reviewPrompt(sent))) return 0;
  const ids = new Set(sent.map((c) => c.id));
  useReviewComments.setState((s) => ({
    byProject: { ...s.byProject, [project]: (s.byProject[project] ?? NONE).filter((c) => !ids.has(c.id)) },
    drafts: without(s.drafts, ids),
  }));
  return sent.length;
}
