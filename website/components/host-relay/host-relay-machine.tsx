import { HOSTS, type HostKind } from "./host-relay-data";

type Props = {
  kind: HostKind;
  waiting: boolean;
};

const SESSIONS = ["Codex · saas-app", "Claude · api", "web :3000"];

// The machine that does the work: what lpm is running on it, drawn as a rack
// unit for a Linux server and as a panel over the box for a Mac mini. Only
// the Codex session ever stops to ask.
export function RelayMachine({ kind, waiting }: Props) {
  const rack = kind === "linux";

  return (
    <div className="flex w-[11rem] flex-col items-center">
      <div
        className={`relative w-full bg-[#18181b] p-2 shadow-xl shadow-gray-400/30 ring-1 ring-black/10 dark:shadow-black/60 dark:ring-white/10 ${
          rack ? "rounded-md" : "rounded-xl"
        }`}
      >
        {rack && (
          <>
            <span className="absolute -left-1.5 inset-y-1 w-1.5 rounded-l-sm bg-[#2a2a2e]" />
            <span className="absolute -right-1.5 inset-y-1 w-1.5 rounded-r-sm bg-[#2a2a2e]" />
          </>
        )}
        <div className="flex items-center gap-1.5 px-1 pb-1.5 font-mono text-[10px] text-[#8a8a8a]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
          {HOSTS[kind].machine}
        </div>
        <div className="flex flex-col gap-1">
          {SESSIONS.map((label, i) => {
            const alert = waiting && i === 0;
            return (
              <div
                key={label}
                className={`flex items-center gap-2 rounded-[5px] px-2 py-1.5 font-mono text-[10px] transition-colors duration-300 ${
                  alert ? "bg-[#fbbf24]/15 text-[#fcd34d]" : "bg-[#232326] text-[#b3b3b3]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    alert ? "bg-[#fbbf24] motion-safe:animate-pulse" : "bg-[#4ade80]"
                  }`}
                />
                <span className="min-w-0 truncate">{label}</span>
                {rack && (
                  <span className="ml-auto flex shrink-0 gap-[2px]">
                    <span className="h-2.5 w-px bg-[#3a3a3e]" />
                    <span className="h-2.5 w-px bg-[#3a3a3e]" />
                    <span className="h-2.5 w-px bg-[#3a3a3e]" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {!rack && (
        <>
          <span className="h-3 w-px bg-gray-300 dark:bg-gray-700" />
          <div className="relative h-11 w-[8.5rem] rounded-[0.9rem] bg-gradient-to-b from-[#ececee] to-[#b9bbbf] shadow-lg shadow-gray-400/40 ring-1 ring-black/5 dark:from-[#4a4a4e] dark:to-[#2a2a2d] dark:shadow-black/60 dark:ring-white/10">
            <span className="absolute bottom-2.5 left-3 h-1 w-1 rounded-full bg-[#55585c]" />
            <span className="absolute bottom-2.5 left-5 h-1 w-1 rounded-full bg-[#55585c]" />
            <span className="absolute bottom-2.5 right-3 h-1 w-1 rounded-full bg-[#4ade80]" />
          </div>
        </>
      )}
    </div>
  );
}
