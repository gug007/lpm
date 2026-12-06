import Image from "next/image";
import { SHOT, SHOT_AGENTS } from "./before-after-shot";

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

// Served as captured: the optimizer's default quality smears text this small.
// A state chip under the picture rings the sidebar rows it names, so each row
// gets an empty box laid exactly over it.
export function LpmShot() {
  return (
    <div className="relative h-full w-full rounded-[0.55em] shadow-[0_12px_36px_-14px_rgba(0,0,0,0.4)] dark:shadow-[0_12px_36px_-12px_rgba(0,0,0,0.9)]">
      <Image
        src={SHOT.src}
        alt=""
        width={SHOT.w}
        height={SHOT.h}
        unoptimized
        draggable={false}
        className="pointer-events-none block h-full w-full select-none rounded-[0.55em] ring-1 ring-white/10"
      />
      {SHOT_AGENTS.map((agent) => (
        <span
          key={agent.project}
          data-agent-state={agent.state}
          className="ba-state pointer-events-none absolute rounded-[0.3em]"
          style={{
            left: pct(agent.rect.x, SHOT.w),
            top: pct(agent.rect.y, SHOT.h),
            width: pct(agent.rect.w, SHOT.w),
            height: pct(agent.rect.h, SHOT.h),
          }}
        />
      ))}
    </div>
  );
}
