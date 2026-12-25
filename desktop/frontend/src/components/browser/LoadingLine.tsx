import type { PageLoading } from "./usePageLoading";

/** The line under the toolbar while a page loads. It moves once, when the
 *  server answers. */
export function LoadingLine({ loading }: { loading: PageLoading | null }) {
  if (!loading) return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading the page"
      className={`pointer-events-none absolute -bottom-px left-0 h-0.5 rounded-r-full bg-[var(--accent-blue)] transition-[width] duration-500 ease-out motion-reduce:transition-none ${
        loading === "answered" ? "w-3/4" : "w-[38%]"
      }`}
    />
  );
}
