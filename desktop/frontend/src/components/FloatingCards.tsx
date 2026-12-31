import { useRef } from "react";
import { useInlineBox } from "../store/overlay";
import { AgentMissedNotices } from "./AgentMissedNotices";
import { GenerateApproval } from "./GenerateApproval";
import { MailStoppedNotices } from "./MailStoppedNotices";
import { SignInApproval } from "./SignInApproval";
import { SignInMissedNotices } from "./SignInMissedNotices";
import { SignInOffers } from "./SignInOffers";
import { TalkHost } from "./talk/TalkHost";

// What floats over the app waiting for an answer, stacked so one card never
// covers another and what is behind them stays readable.
export function FloatingCards() {
  const box = useRef<HTMLDivElement>(null);
  useInlineBox(box);
  return (
    <div
      ref={box}
      data-toast-floors
      className="pointer-events-none fixed inset-x-0 bottom-12 z-40 flex flex-col items-center gap-2 px-4"
    >
      <SignInApproval />
      <SignInMissedNotices />
      <AgentMissedNotices />
      <MailStoppedNotices />
      <SignInOffers />
      <GenerateApproval />
      <TalkHost />
    </div>
  );
}
