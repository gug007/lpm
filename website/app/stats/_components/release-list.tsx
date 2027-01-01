import { ChevronDown } from "lucide-react";
import type { ReleaseStat } from "@/lib/github-stats";
import { ReleaseTable } from "./release-table";

const SHOWN = 25;

export function ReleaseList({ releases }: { releases: ReleaseStat[] }) {
  const recent = releases.slice(0, SHOWN);
  const older = releases.slice(SHOWN);
  return (
    <>
      <div className="mt-4">
        <ReleaseTable releases={recent} label="Downloads by release" />
      </div>
      {older.length > 0 && (
        <details className="group mt-4">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white [&::-webkit-details-marker]:hidden">
            <ChevronDown
              aria-hidden
              className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            />
            <span className="group-open:hidden">
              Show {older.length} older releases
            </span>
            <span className="hidden group-open:inline">
              Hide older releases
            </span>
          </summary>
          <div className="mt-2">
            <ReleaseTable releases={older} label="Downloads by older release" />
          </div>
        </details>
      )}
    </>
  );
}
