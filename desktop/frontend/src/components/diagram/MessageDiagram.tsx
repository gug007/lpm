import { useContext, useMemo, useRef, useState } from "react";
import { CodeBlockHeader } from "../CodeBlockHeader";
import type { CodeFile } from "../codeBlockInfo";
import { CodeRevealContext } from "../codeRun";
import { offersWrap } from "../codeWrap";
import { CodeWrapButton } from "../CodeWrapButton";
import { MessageCodeFrame } from "../MessageCodeFrame";
import { MessageCodeLines } from "../MessageCodeLines";
import { SegmentedControl } from "../ui/SegmentedControl";
import { DiagramImage } from "./DiagramImage";
import { useDiagram } from "./useDiagram";

const VIEWS = [
  { value: "diagram", label: "Diagram" },
  { value: "code", label: "Code" },
] as const;

// A diagram written as code, drawn, with a switch to the code. Code that's no
// diagram stays code, and so does any while Find looks through the words.
export function MessageDiagram({ code, lang, file }: { code: string; lang: string; file?: CodeFile }) {
  const frame = useRef<HTMLDivElement>(null);
  const revealed = useContext(CodeRevealContext);
  const [picked, setPicked] = useState<"diagram" | "code">("diagram");
  const view = revealed ? "code" : picked;
  const picture = useDiagram(code, frame, view === "diagram");
  const lines = picture === null || view === "code";
  const wraps = useMemo(() => offersWrap(code, lang), [code, lang]);
  return (
    <MessageCodeFrame ref={frame}>
      <CodeBlockHeader code={code} lang={lang} file={file}>
        {picture !== null && (
          <SegmentedControl variant="subtle" ariaLabel="Show as" value={view} options={VIEWS} onChange={setPicked} />
        )}
        {lines && wraps && <CodeWrapButton />}
      </CodeBlockHeader>
      {lines ? (
        <MessageCodeLines code={code} lang={lang} />
      ) : (
        <DiagramImage code={code} picture={picture} />
      )}
    </MessageCodeFrame>
  );
}
