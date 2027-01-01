import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { SetTellWhen, TellWhenWaiting } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { detectAICLI } from "../../slashCommands";
import { useTerminalCommands } from "../../store/terminalCommands";
import { ContextMenuItem } from "../ui/ContextMenuItem";

interface TellWhenItemProps {
  projectName: string;
  terminalId: string;
  onClose: () => void;
}

/** "Tell me when it finishes", while a command that isn't an agent runs in the tab. */
export function TellWhenItem({ projectName, terminalId, onClose }: TellWhenItemProps) {
  const command = useTerminalCommands((s) => s.byId[terminalId]?.running?.command);
  const [waiting, setWaiting] = useState(false);
  // A computer with an lpm from before this can't be asked.
  const [offered, setOffered] = useState(true);
  useEffect(() => {
    let left = false;
    TellWhenWaiting(terminalId).then(
      (now) => !left && setWaiting(now),
      () => !left && setOffered(false),
    );
    return () => {
      left = true;
    };
  }, [terminalId]);

  if (!command || detectAICLI(command) || !offered) return null;
  const toggle = () => {
    SetTellWhen(projectName, terminalId, !waiting).catch((e) => toast.error(String(e)));
    onClose();
  };
  return <ContextMenuItem label="Tell me when it finishes" icon={<Bell size={12} />} selected={waiting} onClick={toggle} />;
}
