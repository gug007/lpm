import { AgentVideoFigure } from "./AgentVideoFigure";

// The videos the chat's agent makes for one prompt, at the end of what came of
// it: one as large as a video in a reply, several side by side.
export function AgentVideos({ ids, since }: { ids: string[]; since: number }) {
  const several = ids.length > 1;
  return (
    <div data-find-skip className="@container w-[640px] max-w-full">
      <div className={several ? "grid gap-x-2.5 gap-y-3 @min-[440px]:grid-cols-2" : undefined}>
        {ids.map((id) => (
          <AgentVideoFigure key={id} id={id} since={since} several={several} />
        ))}
      </div>
    </div>
  );
}
