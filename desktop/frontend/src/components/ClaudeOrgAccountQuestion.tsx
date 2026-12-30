import { projectsAndFollowersText } from "../projectsText";
import { useAppStore } from "../store/app";
import { answerOrgAccountQuestion, useOrgAccountQuestion, type OrgAccountUse } from "../store/orgAccountQuestion";
import type { ProjectInfo } from "../types";
import { ConfirmDialog } from "./ui/ConfirmDialog";

function wording(use: OrgAccountUse, name: string, projects: ProjectInfo[]): { title: string; confirm: string } {
  switch (use.kind) {
    case "project":
      return {
        title: `Use ${name} for ${projectsAndFollowersText(use.projectNames, projects)}?`,
        confirm: `Use ${name}`,
      };
    case "tab":
      return { title: `Continue this conversation on ${name}?`, confirm: `Continue on ${name}` };
    case "session":
      return { title: `Start this session on ${name}?`, confirm: `Use ${name}` };
    case "automation":
      return { title: `Run this automation on ${name}?`, confirm: `Run on ${name}` };
  }
}

/** Asked before a project, a session, one conversation or an automation goes onto an
 *  account an organization may pay for: one click in a menu shouldn't put
 *  personal work on the company's bill. */
export function ClaudeOrgAccountQuestion() {
  const question = useOrgAccountQuestion((s) => s.question);
  const projects = useAppStore((s) => s.projects);
  if (!question) return null;

  const name = question.account;
  const { title, confirm } = wording(question.use, name, projects);

  return (
    <ConfirmDialog
      open
      title={title}
      body={
        <>
          <p>
            <span className="font-medium text-[var(--text-primary)]">{name}</span> isn't a personal Pro or Max plan. Its
            use counts against, and can be billed to, the organization that owns it.
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            You can turn this question off in Settings › Accounts & usage.
          </p>
        </>
      }
      confirmLabel={confirm}
      onConfirm={() => answerOrgAccountQuestion(true)}
      onCancel={() => answerOrgAccountQuestion(false)}
    />
  );
}
