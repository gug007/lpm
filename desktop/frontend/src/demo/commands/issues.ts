import type { IssueText, OpenIssue } from "../../issues";
import type { CommandMap } from "../backend";
import type { SeedIssue } from "../seed/types";
import { project, projectAt } from "./state";

const url = (number: number) => `https://github.com/acme/saas-app/issues/${number}`;

// The letters NFD leaves whole, as issue_branch.rs writes them.
const PLAIN: Record<string, string> = {
  æ: "ae", đ: "d", ð: "d", ħ: "h", ı: "i", ł: "l", ŀ: "l", ŉ: "n", ø: "o", œ: "oe", ß: "ss", ŧ: "t", þ: "th",
};

// issue_branch.rs names them the same way.
const slug = (title: string): string =>
  title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x00-\x7f]/g, (c) => PLAIN[c] ?? c)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const issueBranch = (issue: { number: number; title: string }): string =>
  `${issue.number}-${slug(issue.title)}`;

function open(issue: SeedIssue): OpenIssue {
  const { number, title, author, labels } = issue;
  return { number, title, author, labels, url: url(number), branch: issueBranch(issue) };
}

function read(issue: SeedIssue): IssueText {
  const { number, title, body, comments } = issue;
  const said = comments.map((c) => `- ${c.author}: ${c.body}`).join("\n");
  const thread = [body, said && `Comments:\n${said}`].filter(Boolean).join("\n\n");
  return {
    number,
    title,
    url: url(number),
    mention: `Issue #${number}:\n\`\`\`\n#${number} ${title}\n${url(number)}\n\n${thread}\n\`\`\`\n`,
    prompt: `Work on issue #${number}: ${title}\n${url(number)}\n\n${thread}`,
  };
}

export const issueCommands: CommandMap = {
  open_issues: ({ cwd }) => (projectAt(String(cwd))?.git.issues ?? []).map(open),
  read_issue: ({ cwd, number }) => {
    const issue = projectAt(String(cwd))?.git.issues?.find((i) => i.number === Number(number));
    if (!issue) throw new Error(`There's no issue #${number} in this repository`);
    return read(issue);
  },
  branch_issue: ({ cwd }) => projectAt(String(cwd))?.git.issue ?? null,
  // The labels its sample issues carry, plus the one an automation listens for.
  issue_labels: ({ project: name, tracker }) => {
    if (tracker === "linear") throw new Error("Connect Linear to see its labels.");
    const issues = project(String(name ?? ""))?.git.issues ?? [];
    return [...new Set(["agent", ...issues.flatMap((i) => i.labels)])].sort();
  },
  linear_status: () => ({ connected: false }),
  linear_connect: () => {
    throw new Error("The demo can't connect to Linear. Download lpm to use it.");
  },
  linear_disconnect: () => null,
};
