import { Moon } from "lucide-react";
import { ReplicaProjectRow, type Row } from "@/components/home/before-after-project-row";
import { PushCard } from "@/components/home/paired-devices-push";
import { WAITING_PUSH } from "./host-relay-data";

type Props = {
  closed: boolean;
  waiting: boolean;
  alert: boolean;
  elapsed: string;
};

// The laptop the visitor works on: the server project open in lpm, the banner
// it raises when the agent stops for an answer, and a lid that folds shut.
// With the lid down, the sidebar's looping animations hold still.
export function RelayLaptop({ closed, waiting, alert, elapsed }: Props) {
  const rows: Row[] = [
    {
      name: "saas-app",
      running: true,
      selected: true,
      agent: { name: "Codex", state: waiting ? "waiting" : "working", elapsed, onScreen: true },
    },
    { name: "docs-site", running: false },
    { name: "ml-pipeline", running: false },
  ];

  return (
    <div className="relative w-full">
      <div
        data-relay-still={closed ? "" : undefined}
        className={`relative origin-bottom transition-transform duration-700 ease-in-out ${
          closed ? "scale-y-[0.05]" : ""
        }`}
      >
        <div className="rounded-t-[14px] bg-[#111113] px-[6px] pt-[6px] shadow-2xl shadow-gray-300/60 ring-1 ring-black/15 dark:shadow-black/60 dark:ring-[#3a3a3c]">
          <div className="relative flex h-[14rem] overflow-hidden rounded-t-[8px] bg-[#1a1a1a] text-[#cccccc]">
            <div className="flex w-[8.25rem] shrink-0 flex-col border-r border-[#262626] bg-[#161616] px-1 text-[10px]">
              <div className="flex h-7 shrink-0 items-center gap-1.5 px-1.5">
                <span className="h-2 w-2 rounded-full bg-[#ff5f57]" />
                <span className="h-2 w-2 rounded-full bg-[#febc2e]" />
                <span className="h-2 w-2 rounded-full bg-[#28c840]" />
              </div>
              <span className="px-[0.7em] pb-1 text-[0.8em] font-semibold tracking-[0.12em] text-[#8a8a8a]">
                PROJECTS
              </span>
              {rows.map((row) => (
                <ReplicaProjectRow key={row.name} row={row} />
              ))}
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex h-7 shrink-0 items-center border-b border-[#2d2d2d] px-3 text-[12px] font-semibold text-[#e5e5e5]">
                saas-app
              </div>
              <div className="flex min-h-0 flex-1 flex-col justify-end gap-0.5 overflow-hidden p-3 font-mono text-[10px] leading-[1.5]">
                <span>• Ran pnpm test</span>
                <span className="whitespace-pre text-[#8a8a8a]">  └ 9 passed in 2.1s</span>
                <span>• Wrote the migration and its backfill.</span>
                <span className={`transition-colors duration-300 ${waiting ? "text-[#fbbf24]" : "text-[#8a8a8a]"}`}>
                  {waiting ? "› Allow: bin/rails db:migrate?" : "• Working…"}
                </span>
              </div>
            </div>
            <PushCard
              push={WAITING_PUSH}
              className={`absolute right-2 top-2 w-[12.5rem] bg-[#2c2c2e]/95 shadow-lg ring-1 ring-white/10 ${
                alert ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"
              }`}
            />
          </div>
        </div>
        <span
          className={`absolute inset-0 rounded-t-[14px] bg-gradient-to-b from-[#d9dadc] to-[#b7b9bc] transition-opacity duration-500 dark:from-[#48484c] dark:to-[#2a2a2d] ${
            closed ? "opacity-100" : "opacity-0"
          }`}
        />
      </div>
      <div className="relative h-[0.8rem] w-[calc(100%+1.5rem)] -translate-x-3 rounded-b-[0.7rem] bg-gradient-to-b from-[#e7e8ea] via-[#c9cbcd] to-[#9fa1a4] shadow-lg shadow-gray-400/30 dark:from-[#48484c] dark:via-[#333336] dark:to-[#1f1f22] dark:shadow-black/60">
        <span className="absolute left-1/2 top-0 h-[0.35rem] w-[4.5rem] -translate-x-1/2 rounded-b-[0.4rem] bg-[#b7b9bc] dark:bg-[#28282b]" />
      </div>
      <div
        className={`pointer-events-none absolute inset-x-0 top-[38%] flex flex-col items-center gap-1.5 text-gray-500 transition-opacity duration-500 dark:text-gray-400 ${
          closed ? "opacity-100 delay-300" : "opacity-0"
        }`}
      >
        <Moon className="h-4 w-4" strokeWidth={1.75} />
        <span className="text-xs font-medium">Lid shut. Nothing stops.</span>
      </div>
    </div>
  );
}
