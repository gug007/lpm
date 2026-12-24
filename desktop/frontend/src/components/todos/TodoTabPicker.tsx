import { useMemo, useState } from "react";
import { toast } from "../../notifications/toast";
import type { SendTargetRow } from "../../sendTargets";
import { openSentTarget, sentToastText } from "../../sendToNewTab";
import { todoEditable } from "../../todoImages";
import { parkTodo } from "../../todoTab";
import { sendTodoNow } from "../../todoTabSend";
import type { Todo } from "../../todos";
import { SendToTerminalModal, type SendTargetMode } from "../SendToTerminalModal";

interface TodoTabPickerProps {
  todo: Todo;
  onClose: () => void;
}

// The open agent tabs a to-do can go to, its own project's first. A pick puts
// it in that tab's prompt box and shows the tab, to read it and send it by
// hand; Send now hands it to the agent at once.
export function TodoTabPicker({ todo, onClose }: TodoTabPickerProps) {
  const [busy, setBusy] = useState(false);
  const prompt = useMemo(() => {
    const { text, images } = todoEditable(todo.text);
    return { text, imageCount: images.length };
  }, [todo.text]);

  const pick = async (row: SendTargetRow, mode: SendTargetMode) => {
    setBusy(true);
    try {
      if (mode === "move") {
        if (!(await parkTodo(todo, row))) return;
        onClose();
        openSentTarget(row);
      } else if (await sendTodoNow(todo, row)) {
        onClose();
        toast.success(sentToastText(row, mode), { action: { label: "Open", onClick: () => openSentTarget(row) } });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SendToTerminalModal
      open
      onClose={onClose}
      sourceProject={todo.project}
      sourceTerminalId=""
      prompt={prompt}
      sourceAgent=""
      busy={busy}
      onPick={(row, mode) => void pick(row, mode)}
      forTodo
    />
  );
}
