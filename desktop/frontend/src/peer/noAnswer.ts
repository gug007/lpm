import { sentence } from "../remoteStatus";
import { lostConnection } from "./lostConnection";

// Why `name` gave no answer to something asked of it, as a sentence, or "" when
// nothing says.
export function noAnswerReason(err: unknown, name: string): string {
  const lost = lostConnection(String(err ?? ""));
  if (lost === "timedOut") return `${name} took too long to answer.`;
  return lost ? `${name} isn't connected right now.` : sentence(err);
}
