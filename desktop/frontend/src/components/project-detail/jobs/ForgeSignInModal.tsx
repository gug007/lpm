import { Modal } from "../../ui/Modal";
import { SignInTerminal } from "../../SignInTerminal";
import { cliLoginCommand, siteName, type GitHost } from "../../../gitForge";
import { matchesChord } from "../../../keys";
import { prefixRoot } from "../../../peer/markers";
import { ConnectModalHeader } from "./ConnectModalHeader";
import type { JobComputer } from "./useJobComputer";

// GitHub's or GitLab's own sign-in in a terminal over the automation editor, so
// it never costs the draft. It runs on the computer the automation runs on.
export function ForgeSignInModal({
  open,
  host,
  computer,
  onClose,
}: {
  open: boolean;
  host: GitHost;
  computer: JobComputer;
  onClose: () => void;
}) {
  const site = siteName(host);
  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnEscape={false}
      backdropClassName="bg-black/60 backdrop-blur-sm"
      contentClassName="rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
      zIndexClassName="z-[60]"
    >
      <div
        // Not the editor's Save underneath, which this is a part of.
        onKeyDown={(e) => {
          if (matchesChord(e, { key: "Enter", meta: true })) e.preventDefault();
        }}
        className="flex w-[min(620px,calc(100vw-32px))] flex-col"
      >
        <ConnectModalHeader
          title={`Sign in to ${site}`}
          note={`Answer the questions below${
            computer.slug ? ` to sign in on ${computer.name}, where this automation runs` : ""
          }. It closes by itself once you're signed in.`}
          onClose={onClose}
          className="pb-4"
        />
        <div className="px-6 pb-6">
          <SignInTerminal
            command={cliLoginCommand(host)}
            cwd={computer.slug ? prefixRoot(computer.slug, "/") : ""}
            shown={open}
            onDone={onClose}
          />
        </div>
      </div>
    </Modal>
  );
}
