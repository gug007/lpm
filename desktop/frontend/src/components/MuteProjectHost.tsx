import { useMuteDialog } from "../store/muteDialog";
import { MuteProjectDialog } from "./MuteProjectDialog";

// The window's one Custom mute dialog, opened from any project's menu.
export function MuteProjectHost() {
  const request = useMuteDialog((s) => s.request);
  const close = useMuteDialog((s) => s.close);
  if (!request) return null;
  return <MuteProjectDialog key={request.name} request={request} onClose={close} />;
}
