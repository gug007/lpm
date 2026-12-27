import { closeVideoSetup, useVideoSetup } from "../store/videoSetup";
import { Modal } from "./ui/Modal";
import { VideoSetupBody } from "./VideoSetupBody";

// The first click on Video, where the computer that would make it lacks
// something a video needs. Mounted once per window: the setup is a computer's,
// not one terminal's.
export function VideoSetupModal() {
  const computer = useVideoSetup((s) => s.open);
  return (
    <Modal
      open={computer !== null}
      onClose={closeVideoSetup}
      zIndexClassName="z-[90]"
      backdropClassName="bg-black/50 backdrop-blur-sm"
      contentClassName="field-reveal w-[460px] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl shadow-black/40"
    >
      {computer !== null && <VideoSetupBody computer={computer} />}
    </Modal>
  );
}
