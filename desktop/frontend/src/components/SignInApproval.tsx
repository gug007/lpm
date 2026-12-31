import { useCallback, useEffect, useState } from "react";
import { EventsOn } from "../../bridge/runtime";
import { SignInAnswer, SignInMyChrome, SignInRequests } from "../../bridge/commands";
import {
  SIGNIN_REQUEST_EVENT,
  type SignInAnswerOptions,
  type SignInDecision,
  type SignInRequest,
} from "../signin";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import { useChromeSetup } from "../store/chromeSetup";
import { SignInRequestCard } from "./SignInRequestCard";

// An agent's `lpm signin` waiting on the person (signin/approval.rs). It floats
// over the app (FloatingCards), and the agent waits until someone answers here
// or on their phone.
export function SignInApproval() {
  const [requests, setRequests] = useState<SignInRequest[]>([]);

  const refresh = useCallback(async () => {
    try {
      setRequests((await SignInRequests()) ?? []);
    } catch {
      setRequests([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return EventsOn(SIGNIN_REQUEST_EVENT, () => void refresh());
  }, [refresh]);

  const active = requests[0] ?? null;
  if (!active) return null;

  const answer = async (decision: SignInDecision, options?: SignInAnswerOptions) => {
    try {
      await SignInAnswer(active.id, decision, options);
    } catch (err) {
      toast.error("Couldn't answer the request", { description: String(err) });
    }
    void refresh();
  };

  // Without the lpm extension in their Chrome yet, the card waits while the
  // project's page shows how to add it.
  const useMyChrome = async () => {
    try {
      if (!(await SignInMyChrome(active.id))) {
        useChromeSetup.getState().ask(active.project);
        useAppStore.getState().openProjectDetailView(active.project, "sites");
      }
    } catch (err) {
      toast.error("Couldn't switch to My Chrome", { description: String(err) });
    }
    void refresh();
  };

  return (
    <SignInRequestCard
      key={active.id}
      request={active}
      waiting={requests.length - 1}
      onAnswer={answer}
      onMyChrome={useMyChrome}
    />
  );
}
