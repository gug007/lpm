import { FAINT_FILL } from "./conversationScope";

const LINE = `h-2.5 rounded-full ${FAINT_FILL}`;

// Where the agent's answer to the newest prompt will land, until it writes one.
export function ConversationAwaiting() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5 pt-1.5 motion-safe:animate-pulse">
      <div className={`${LINE} w-[74%]`} />
      <div className={`${LINE} w-[58%]`} />
      <div className={`${LINE} w-[36%]`} />
    </div>
  );
}
