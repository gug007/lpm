import type { ReactNode } from "react";
import { DemoLoadLine } from "./demo-load-line";
import {
  ARRIVALS,
  arrived,
  DemoSkeletonSidebar,
  SAMPLE_PROJECTS,
} from "./demo-skeleton-sidebar";
import type { DemoLoad } from "./use-demo-frame";

// The frame's own furniture, drawn rather than photographed. A screenshot here
// would be a picture of some other workspace, so every element would change the
// moment the demo mounted; this holds the exact shape the demo arrives in, and
// fills in the sample workspace's names as the app's code arrives.
const STILL = "rounded bg-[#262626]";

export function DemoSkeleton({
  load,
  working,
  status,
}: {
  load: DemoLoad;
  // The project the demo opens on with its agents already at work.
  working?: string;
  status: ReactNode;
}) {
  const titled = arrived(load, ARRIVALS - 1);
  return (
    <div className="flex h-full w-full">
      <DemoSkeletonSidebar load={load} working={working} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div aria-hidden="true" className="flex h-14 shrink-0 items-center gap-4 px-3">
          {titled ? (
            <span className="text-xl font-semibold leading-7 text-[#e5e5e5] motion-safe:animate-[demo-load-arrive_0.35s_ease-out]">
              {SAMPLE_PROJECTS[0].name}
            </span>
          ) : (
            <div className="h-4 w-28 rounded bg-[#2e2e2e] motion-safe:animate-pulse" />
          )}
          <div className="ml-auto flex items-center gap-2">
            <div className={`${STILL} h-8 w-24`} />
            <div className={`${STILL} h-8 w-20`} />
            <div className={`${STILL} h-8 w-16`} />
          </div>
        </div>
        <DemoLoadLine load={load} />
        {/* Near the top: the frame starts low on the page, so its middle is
            below the fold on a laptop. */}
        <div className="flex flex-1 items-start justify-center pt-12">
          {status}
        </div>
      </div>
    </div>
  );
}
