import { useCallback, useEffect, useState } from "react";
import { EventsOn } from "../../bridge/runtime";
import { GenerateAnswer, GenerateRequests } from "../../bridge/commands";
import { GENERATE_REQUEST_EVENT, type GenerateAnswerGiven, type GenerateRequest } from "../generate";
import { askedTogether } from "../generateBatch";
import { toast } from "../notifications/toast";
import { GenerateBatchCard } from "./GenerateBatchCard";
import { GenerateRequestCard } from "./GenerateRequestCard";

// An agent's `lpm generate` waiting for a yes (generate/approval.rs). It floats
// over the app (FloatingCards), and the agent waits until someone answers here.
export function GenerateApproval() {
  const [requests, setRequests] = useState<GenerateRequest[]>([]);

  const refresh = useCallback(async () => {
    try {
      setRequests((await GenerateRequests()) ?? []);
    } catch {
      setRequests([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return EventsOn(GENERATE_REQUEST_EVENT, () => void refresh());
  }, [refresh]);

  const batch = askedTogether(requests);
  if (batch.length === 0) return null;

  const answer = async (answers: GenerateAnswerGiven[]) => {
    for (const { id, decision, prompt, key } of answers) {
      try {
        await GenerateAnswer(id, decision, prompt, key);
        setRequests((cur) => cur.filter((r) => r.id !== id));
      } catch (err) {
        toast.error(key ? "Couldn't save the key" : "Couldn't answer the request", { description: String(err) });
        void refresh();
        return;
      }
    }
  };

  const waiting = requests.length - batch.length;
  const [first] = batch;
  if (batch.length > 1) {
    return (
      <GenerateBatchCard
        key={`${first.agent}\n${first.project}`}
        batch={batch}
        waiting={waiting}
        onAnswer={answer}
      />
    );
  }
  return (
    <GenerateRequestCard
      key={first.id}
      request={first}
      waiting={waiting}
      onAnswer={(decision, prompt, key) => answer([{ id: first.id, decision, prompt, key }])}
    />
  );
}
