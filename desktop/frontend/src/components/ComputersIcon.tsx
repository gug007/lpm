import { iconProps } from "./icons";

export function ComputersIcon() {
  return (
    <svg {...iconProps} aria-hidden width={12} height={12} strokeWidth={1.75}>
      <rect x="7" y="3" width="15" height="10" rx="2" />
      <path d="M3 9v8a2 2 0 0 0 2 2h12M10 17h12" />
    </svg>
  );
}
