import { stripMarker } from "../peer/markers";
import type { ActionPopupInfo } from "../types";
import { SHOWN_FORMATS, type PageFailure, type PopupContent } from "./popupTypes";

/** Why a mini app shows no page: words for one that waits or can't be drawn
 *  here, or a failure with ways on. */
export type PageProblem = { note: string } | { failure: PageFailure; fixable: boolean };

const said = (words: string, source = ""): PageFailure => ({ source, command: false, ended: "", said: words });

export function pageProblem(
  page: Pick<ActionPopupInfo, "format" | "problem"> | undefined,
  content: PopupContent | null,
  asking: string | null,
  frame: string | null,
): PageProblem | null {
  if (page?.problem) return { note: page.problem };
  if (page && !SHOWN_FORMATS.has(page.format)) {
    return { note: `This mini app is a \`${page.format}\` page, which needs a newer lpm.` };
  }
  if (content?.failed) return { failure: content.failed, fixable: true };
  if (content?.error) return { note: content.error };
  if (!content) return asking ? { failure: said(asking), fixable: false } : null;
  return frame ? { failure: said(frame, stripMarker(content.file ?? "")), fixable: true } : null;
}
