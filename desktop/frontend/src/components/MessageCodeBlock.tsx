import { CodeBlockHeader } from "./CodeBlockHeader";
import type { CodeFile } from "./codeBlockInfo";
import { isDiagramLang } from "./diagram/diagramLang";
import { MessageDiagram } from "./diagram/MessageDiagram";
import { MessageCodeFrame } from "./MessageCodeFrame";
import { MessageCodeLines } from "./MessageCodeLines";

// A code block under its header; a diagram's code is the diagram.
export function MessageCodeBlock({ code, lang, file }: { code: string; lang: string; file?: CodeFile }) {
  if (isDiagramLang(lang)) return <MessageDiagram code={code} lang={lang} file={file} />;
  return (
    <MessageCodeFrame>
      <CodeBlockHeader code={code} lang={lang} file={file} />
      <MessageCodeLines code={code} lang={lang} />
    </MessageCodeFrame>
  );
}
