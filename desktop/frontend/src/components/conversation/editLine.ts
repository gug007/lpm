import type { AgentSessionRef } from "../../agentSession";
import { changeAt } from "../../conversation/preview";
import { partText } from "../../conversation/cutPart";
import { firstChangedLine, parseDiffRows } from "../diffRows";
import { stepParts } from "./useStepParts";

/** Where an edit changed its file, for opening it there: 0, the top, when it
 *  can't be read or doesn't say. */
export async function editLine(projectName: string, session: AgentSessionRef, id: string): Promise<number> {
  const parts = await stepParts(projectName, session, { id, state: "done" }).catch(() => []);
  const part = parts[changeAt(parts)];
  return part?.style === "diff" ? firstChangedLine(parseDiffRows(partText(part))) : 0;
}
