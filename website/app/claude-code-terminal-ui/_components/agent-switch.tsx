import { AgentMark } from "@/components/home/agent-mark";
import { AGENTS, CHAT_SESSIONS, type ChatAgent } from "./session-chat";

export function AgentSwitch({ agent, onAgent }: { agent: ChatAgent; onAgent: (agent: ChatAgent) => void }) {
  return (
    <div role="group" aria-label="Agent" className="flex justify-center gap-2">
      {AGENTS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={agent === option}
          onClick={() => onAgent(option)}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-gray-200 bg-white px-4 text-sm font-medium text-gray-500 transition-colors hover:border-gray-300 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 aria-pressed:border-gray-900 aria-pressed:text-gray-950 dark:border-gray-800 dark:bg-transparent dark:text-gray-400 dark:hover:border-gray-700 dark:hover:text-white dark:focus-visible:ring-white dark:aria-pressed:border-gray-100 dark:aria-pressed:text-white"
        >
          <AgentMark agent={option} className="h-4 w-4" />
          {CHAT_SESSIONS[option].name}
        </button>
      ))}
    </div>
  );
}
