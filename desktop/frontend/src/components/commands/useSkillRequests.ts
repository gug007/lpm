import { useEffect } from "react";
import type { CommandRef, LpmCommandLists } from "../../lpmCommands";
import { useCommandsOpen } from "../../store/commandsOpen";

/** What the rest of the app asked this tab for, once its lists are here: a new
 *  skill holding a prompt (Save as skill, from an input), or a skill to show. */
export function useSkillRequests(
  projectName: string,
  lists: LpmCommandLists | null,
  onDraft: (body: string) => void,
  onSkill: (skill: CommandRef) => void,
): void {
  const draft = useCommandsOpen((s) => (s.draft?.project === projectName ? s.draft.seq : null));
  const skill = useCommandsOpen((s) => (s.skill?.project === projectName ? s.skill.seq : null));

  useEffect(() => {
    if (draft === null || !lists) return;
    const body = useCommandsOpen.getState().take("draft", projectName);
    if (body !== null) onDraft(body);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- taken once, by what the tab shows then
  }, [draft, lists, projectName]);

  useEffect(() => {
    if (skill === null || !lists) return;
    const asked = useCommandsOpen.getState().take("skill", projectName);
    if (asked) onSkill(asked);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [skill, lists, projectName]);
}
