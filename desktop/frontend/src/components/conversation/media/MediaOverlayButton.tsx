import type { LucideIcon } from "lucide-react";

// A round button over a picture, dark whatever the theme so it reads on any image.
export function MediaOverlayButton({
  label,
  icon: Icon,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/65"
    >
      <Icon size={14} />
    </button>
  );
}
