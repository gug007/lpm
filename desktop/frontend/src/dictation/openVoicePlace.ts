import { VoiceToTextOpen } from "../../bridge/commands";
import { toast } from "../notifications/toast";

// The microphone switch in the Mac's privacy settings, its sound input, or
// VoiceToText's own window.
export type VoicePlace = "microphone" | "sound" | "app";

export function openVoicePlace(place: VoicePlace): void {
  VoiceToTextOpen(place).catch((err: unknown) => toast.error(`Could not open it: ${err}`));
}
