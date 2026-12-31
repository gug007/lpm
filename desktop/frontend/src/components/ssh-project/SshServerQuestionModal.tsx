import type { ComponentProps } from "react";
import { Modal } from "../ui/Modal";
import { SshServerQuestion } from "./SshServerQuestion";

// What came up while an SSH project's server was tried, over its form.
export function SshServerQuestionModal(props: ComponentProps<typeof SshServerQuestion>) {
  return (
    <Modal
      open
      onClose={props.onCancel}
      zIndexClassName="z-[70]"
      contentClassName="flex max-h-[calc(100vh-2rem)] w-[460px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-xl"
    >
      <h3 className="break-words text-base font-semibold text-[var(--text-primary)]">
        Connect to {props.ssh.host}
      </h3>
      <SshServerQuestion {...props} />
    </Modal>
  );
}
