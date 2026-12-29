// The newest picture of a video on its way, behind what's said of it.
export function AgentVideoStill({ still }: { still: string | null }) {
  if (!still) return null;
  return (
    <img src={still} alt="" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
  );
}
