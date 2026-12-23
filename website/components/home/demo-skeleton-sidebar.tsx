import { detectedOs, usePlatform } from "@/lib/use-platform";
import type { DemoLoad } from "./use-demo-frame";

// The sample workspace's sidebar as the demo opens on it, in the seed's order
// (desktop/frontend/src/demo/seed/sample/index.ts), so each name lands where
// the app then draws it.
export const SAMPLE_PROJECTS: { name: string; agent?: string }[] = [
  { name: "saas-app" },
  { name: "auth-service" },
  { name: "docs-site", agent: "Claude Code" },
  { name: "ml-pipeline", agent: "Codex" },
  { name: "mobile-app" },
];

// Each project and then the header title arrive at an even share of the code.
export const ARRIVALS = SAMPLE_PROJECTS.length + 2;

export function arrived(load: DemoLoad, place: number): boolean {
  return load.starting || load.fraction >= place / ARRIVALS;
}

const WAITING = "rounded bg-[#2e2e2e] motion-safe:animate-pulse";
const ARRIVE = "motion-safe:animate-[demo-load-arrive_0.35s_ease-out]";

const WORKING_AGENTS = ["Claude", "Codex"];

export function DemoSkeletonSidebar({
  load,
  working,
}: {
  load: DemoLoad;
  working?: string;
}) {
  const platform = usePlatform();
  const macWindow = platform === "ipad" || detectedOs(platform) === "macos";
  return (
    <div aria-hidden="true" className="hidden w-52 shrink-0 flex-col border-r border-[#2e2e2e] bg-[#1e1e1e] sm:flex lg:w-[260px]">
      <div className="flex h-11 shrink-0 items-center gap-2 px-[14px] pt-[7px]">
        {macWindow && (
          <>
            <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
            <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
            <span className="h-3 w-3 rounded-full bg-[#28c840]" />
          </>
        )}
      </div>
      <div className="h-[34px] shrink-0 pl-[18px] pt-[14px] text-xs font-medium uppercase leading-4 tracking-wider text-[#919191]">
        Projects
      </div>
      <ul className="flex flex-col pl-2">
        {SAMPLE_PROJECTS.map((project, i) => {
          const here = arrived(load, i + 1);
          const agents =
            project.name === working
              ? WORKING_AGENTS
              : project.agent
                ? [project.agent]
                : [];
          return (
            <li key={project.name}>
              <div
                className={`flex h-9 items-center gap-3 rounded-md px-3 ${
                  here && i === 0 ? "bg-[#333333]" : ""
                }`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full border ${
                    here ? "border-[#919191]" : "border-[#3a3a3a]"
                  }`}
                />
                {here ? (
                  <span
                    className={`truncate text-sm ${ARRIVE} ${
                      i === 0 ? "text-[#e5e5e5]" : "text-[#b3b3b3]"
                    }`}
                  >
                    {project.name}
                  </span>
                ) : (
                  <span className={`${WAITING} h-2.5 flex-1`} />
                )}
              </div>
              {agents.map((agent) => (
                <div key={agent} className="mb-0.5 flex h-[26px] items-center pl-8 pr-3">
                  {here ? (
                    <span className={`truncate text-xs leading-[18px] text-[#919191] ${ARRIVE}`}>
                      {agent}
                    </span>
                  ) : (
                    <span className={`${WAITING} h-2 w-24`} />
                  )}
                </div>
              ))}
            </li>
          );
        })}
      </ul>
      {/* The footer the sidebar carries, so the column does not visibly grow
          a bottom half the moment the demo arrives. */}
      <div className="mt-auto flex flex-col gap-3 p-3">
        <div className="h-1 w-full rounded bg-[#262626]" />
        <div className="h-1 w-full rounded bg-[#262626]" />
        <div className="h-3 w-20 rounded bg-[#262626]" />
        <div className="h-3 w-14 rounded bg-[#262626]" />
      </div>
    </div>
  );
}
