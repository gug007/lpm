import { useEffect, useState } from "react";
import { AgentLastAnswer } from "../../bridge/commands";
import { isAgentSessionProvider } from "../agentSession";
import type { SessionRow } from "../agentSessions";
import { plainText } from "../conversation/plainText";
import { useDebounced } from "./useDebounced";

const REST_MS = 200;
const MAX_CHARS = 400;

export type LastAnswer = { text: string } | "none" | "unreadable";

async function read(projectName: string, { provider, sessionId }: SessionRow): Promise<LastAnswer> {
  if (!isAgentSessionProvider(provider) || !sessionId) return "unreadable";
  try {
    const text = plainText((await AgentLastAnswer(projectName, provider, sessionId)) ?? "");
    return text ? { text: text.slice(0, MAX_CHARS) } : "none";
  } catch {
    return "unreadable";
  }
}

/** How a past session's agent last answered, read once `row` has stayed the same
 *  for a moment, one session at a time, and kept. Undefined until it's known. */
export function useLastAnswerOf(projectName: string, row: SessionRow | null): LastAnswer | undefined {
  const [answers, setAnswers] = useState<ReadonlyMap<string, LastAnswer>>(new Map());
  const [reading, setReading] = useState(false);
  const rested = useDebounced(row?.key, REST_MS);
  const wanted = row && rested === row.key && !answers.has(row.key) ? row : null;

  useEffect(() => {
    if (!wanted || reading) return;
    setReading(true);
    void read(projectName, wanted).then((answer) => {
      setAnswers((known) => new Map(known).set(wanted.key, answer));
      setReading(false);
    });
  }, [projectName, wanted, reading]);

  return row ? answers.get(row.key) : undefined;
}
