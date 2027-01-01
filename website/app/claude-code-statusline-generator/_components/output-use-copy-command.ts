"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { selectText, useCopy } from "@/lib/use-copy";

// Copies a command that is shown folded. When the browser blocks the clipboard
// it unfolds the command and selects it instead.
export function useCopyCommand(text: string, onCopied: () => void) {
  const { state, copy } = useCopy(4000);
  const [open, setOpen] = useState(false);
  const codeRef = useRef<HTMLPreElement>(null);

  const onCopy = async () => {
    if (await copy(text)) {
      onCopied();
      return;
    }
    flushSync(() => setOpen(true));
    selectText(codeRef.current);
  };

  return { state, onCopy, open, onToggle: () => setOpen((value) => !value), codeRef };
}
