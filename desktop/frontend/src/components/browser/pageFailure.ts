import { MACHINE } from "../../machineWords";

export type FailureReason = "name" | "noAnswer" | "timedOut" | "certificate" | "insecure" | "offline" | "other";

/** A load that ended without a page, as browser_failed.rs tells it. */
export interface PageFailure {
  url: string;
  reason: FailureReason;
  /** What the web engine said, which only `other` is left to. */
  message: string;
}

export function failureText({ reason, message }: PageFailure): string {
  switch (reason) {
    case "name":
      return "No server has this name. Check the address, or your connection.";
    case "noAnswer":
      return "Nothing answers at this address. The server may be down.";
    case "timedOut":
      return "It took too long to answer. The server may be down or busy.";
    case "certificate":
      return `${MACHINE.ThisMachine} doesn't trust its certificate, so the connection wouldn't be secure.`;
    case "insecure":
      return "It didn't agree to a secure connection. Its server may answer only to http.";
    case "offline":
      return `${MACHINE.ThisMachine} is offline. Check its connection, then try again.`;
    default:
      return message || "It didn't answer with a page.";
  }
}

/** The same address over http, for a site that only answers to that. */
export function plainAddress({ url, reason }: PageFailure): string | null {
  return reason === "insecure" && /^https:/i.test(url) ? url.replace(/^https:/i, "http:") : null;
}
