// How far along something is, as a ring the size of a row's icons.
export function ProgressRing({ share, size = 13 }: { share: number; size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
      <circle cx="12" cy="12" r="9.5" className="opacity-25" />
      <circle
        cx="12"
        cy="12"
        r="9.5"
        pathLength={100}
        strokeDasharray={`${Math.round(Math.min(Math.max(share, 0), 1) * 100)} 100`}
        strokeLinecap="round"
        transform="rotate(-90 12 12)"
      />
    </svg>
  );
}
