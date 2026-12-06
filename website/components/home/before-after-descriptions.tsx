import { AGENT_COUNT, SERVICE_COUNT, WINDOWS } from "./before-after-data";

const PORTS = WINDOWS.flatMap((w) => (w.kind === "service" && w.badge ? [w.badge.slice(1)] : []));

// What the two pictures show, for readers who get neither. Rendered once for
// both layouts; the desktop slider points at it with aria-describedby.
export function CompareDescription({ id }: { id: string }) {
  return (
    <p id={id} className="sr-only">
      Before, on the left: {WINDOWS.length} separate terminal windows on a desk.{" "}
      {SERVICE_COUNT} are services, on ports {PORTS.slice(0, -1).join(", ")} and{" "}
      {PORTS.at(-1)}. {AGENT_COUNT} are AI agent sessions: a Codex run in
      ml-pipeline that finished and asked a question, with the notebook window
      lying on top of it; a Codex run in saas-app still working; and two Claude
      Code runs, in auth-service and docs-site, that are done. After, on the
      right: the lpm app on the same desk. Its sidebar lists the projects with the
      agent under each: a bell for the one that needs you, a shimmer for the one
      still working, a check for the ones that are done. auth-service is open,
      its services are tabs, and its Claude run reads as a conversation in the
      spot where its terminal window lay.
    </p>
  );
}
