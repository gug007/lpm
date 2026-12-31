import { AtSign } from "lucide-react";
import { useConversationScope } from "../conversationScope";
import { MediaOverlayButton } from "./MediaOverlayButton";

// Puts a picture the reply made into the message being typed.
export function MediaUseButton({ path }: { path: string }) {
  const { mention } = useConversationScope();
  if (!mention) return null;
  return <MediaOverlayButton label="Use in message" icon={AtSign} onClick={() => mention(path)} />;
}
