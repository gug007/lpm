import { newDiscussionUrl, newIssueUrl } from "../githubIssue";
import type { FeedbackKind } from "./feedbackDraft";

export interface FeedbackKindOption {
  value: FeedbackKind;
  title: string;
  target: "issue" | "discussion";
  where: string;
  hint: string;
  url: (title: string, body: string) => string;
}

// Bugs are work to track, so they become issues; ideas and questions are a
// conversation others can join, upvote or answer, so they become discussions.
export const FEEDBACK_KINDS: readonly FeedbackKindOption[] = [
  {
    value: "bug",
    title: "Bug",
    target: "issue",
    where: "GitHub issue",
    hint: "Bugs open a GitHub issue, where the fix is tracked",
    url: (title, body) => newIssueUrl({ title, body, labels: ["bug"] }),
  },
  {
    value: "suggestion",
    title: "Idea",
    target: "discussion",
    where: "GitHub discussion in Ideas",
    hint: "Ideas start a GitHub discussion others can upvote",
    url: (title, body) => newDiscussionUrl({ title, body, category: "ideas" }),
  },
  {
    value: "question",
    title: "Question",
    target: "discussion",
    where: "GitHub discussion in Q&A",
    hint: "Questions start a Q&A discussion anyone can answer",
    url: (title, body) => newDiscussionUrl({ title, body, category: "q-a" }),
  },
];

export const SUBMIT_LABEL = { issue: "Open GitHub issue", discussion: "Start GitHub discussion" };
