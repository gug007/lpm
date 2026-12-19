import { useRef, useState } from "react";
import { TakeSupportScreenshot } from "../../../bridge/commands";
import { agentLabel } from "../../aiLimit";
import { useAppStore } from "../../store/app";
import { isLive, useSupportChat } from "../../support/supportChatStore";
import { joinReport } from "../../support/supportIssues";
import { dropKeptReport, keptReport } from "../../support/supportReportKept";
import { steppedAside } from "../../support/supportAside";
import { useSupportAgent } from "../../support/useSupportAgent";
import { useSupportRecording } from "../../support/useSupportRecording";
import { useSupportSession } from "../../support/useSupportSession";
import { feedbackTitle } from "../feedbackDraft";
import { Modal } from "../ui/Modal";
import { SupportAgentPickers } from "./SupportAgentPickers";
import { SupportChat } from "./SupportChat";
import { SupportComposer } from "./SupportComposer";
import { SupportEmpty } from "./SupportEmpty";
import { SupportHeader } from "./SupportHeader";
import { SupportPreparing } from "./SupportPreparing";
import { SupportRecordingPill } from "./SupportRecordingPill";

// lpm support: the user's own agent, in a fresh copy of lpm's source, finds
// what went wrong, proves it with a test, fixes it and, once the user agrees,
// opens the pull request. Closing the window steps it aside rather than
// ending it, so the agent keeps working and its terminal stays drawn.
export function SupportModal() {
  const open = useAppStore((s) => s.supportOpen);
  const setOpen = useAppStore((s) => s.setSupportOpen);
  const openFeedbackWith = useAppStore((s) => s.openFeedbackWith);
  const chat = useSupportChat((s) => s.chat);
  const agent = useSupportAgent(open && !chat);
  const { start, keepGoing, end } = useSupportSession();
  const draft = useRef("");
  // The window steps out of the picture while the user takes one of lpm, or
  // records it, when lpm behind stays live to show the bug in.
  const [capturing, setCapturing] = useState(false);
  const recorder = useSupportRecording();
  const aside = capturing || !!recorder.recording;
  const screenshot = async () => {
    setCapturing(true);
    await steppedAside();
    try {
      return (await TakeSupportScreenshot()) as string;
    } finally {
      setCapturing(false);
    }
  };

  const close = () => setOpen(false);
  const name = agentLabel(chat?.cli ?? agent.cli);
  const noAgent = !!agent.installed && !Object.values(agent.installed).some(Boolean);
  const live = chat && isLive(chat) ? chat : null;

  return (
    <>
      <Modal
        open={open || !!live}
        passive={!open || aside}
        onClose={close}
        closeOnEscape={!chat}
        backdropClassName="bg-black/50 backdrop-blur-sm"
        containerClassName={open && !aside ? "" : "hidden"}
        contentClassName="w-[min(960px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
      >
        <div className="relative flex h-[min(760px,calc(100vh-48px))] flex-col">
          <SupportHeader
            topic={chat ? feedbackTitle(chat.report) : ""}
            onNewChat={chat ? end : undefined}
            onClose={close}
          />
          {live ? (
            <SupportChat chat={live} shown={open} onEnd={end} />
          ) : chat ? (
            <>
              <SupportPreparing
                chat={chat}
                agent={name}
                onRetry={() => {
                  end();
                  const { report, cli, model, effort, images, attachments } = chat;
                  void start({ report, pick: { cli, model, effort }, images, attachments }, chat.id);
                }}
                onOpenIssue={() => openFeedbackWith(chat.report)}
                onJoin={() => void joinReport(chat)}
                onKeepGoing={keepGoing}
              />
              <SupportComposer
                placeholder={chat.phase === "matched" ? "Pick how to go on above" : "Starting support…"}
                locked
                onSend={async () => false}
              />
            </>
          ) : (
            <>
              <SupportEmpty
                agent={name}
                isDefault={agent.cli === agent.saved.cli}
                noAgent={noAgent}
                onOpenIssue={() => openFeedbackWith(draft.current)}
              />
              <SupportComposer
                placeholder="Describe the bug, question or idea…"
                defaultText={keptReport()}
                locked={noAgent}
                onDraft={(text) => (draft.current = text)}
                onScreenshot={screenshot}
                onRecord={recorder.can ? recorder.record : undefined}
                aside={<SupportAgentPickers agent={agent} locked={noAgent} />}
                onSend={async (value, attachments) => {
                  const report = value.text.trim();
                  if (!report) return false;
                  draft.current = "";
                  dropKeptReport();
                  void start({
                    report,
                    pick: { cli: agent.cli, model: agent.model, effort: agent.effort },
                    images: value.images,
                    attachments,
                  });
                  return true;
                }}
              />
            </>
          )}
        </div>
      </Modal>
      {recorder.recording && <SupportRecordingPill since={recorder.recording.since} onStop={recorder.stop} />}
    </>
  );
}
