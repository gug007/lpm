import { useState } from "react";
import { linkGlyph, linkTileColor, type AboutLink } from "../aboutLinks";
import { iconLook } from "../iconTone";
import { useLinkIcon } from "../store/linkIcons";
import { useResolvedTheme } from "../theme";

// A link's site icon, or a letter on the site's color until it loads or when
// the site has none. `waitMs` holds the ask while the link may still be typed.
export function LinkIcon({ link, size = 12, waitMs }: { link: AboutLink; size?: number; waitMs?: number }) {
  const icon = useLinkIcon(link, waitMs);
  const dark = useResolvedTheme() === "dark";
  const [broken, setBroken] = useState<string | null>(null);
  if (icon && broken !== icon.src) {
    const look = iconLook(icon.tone, dark);
    if (look === "tint") {
      const mask = `url("${icon.src}") center / contain no-repeat`;
      return (
        <span
          aria-hidden
          className="shrink-0 bg-[var(--text-primary)]"
          style={{ width: size, height: size, mask, WebkitMask: mask }}
        />
      );
    }
    return (
      <img
        src={icon.src}
        alt=""
        width={size}
        height={size}
        draggable={false}
        onError={() => setBroken(icon.src)}
        className={`shrink-0 rounded-[3px] object-contain ${look === "plate" ? "bg-[var(--text-primary)] p-px" : ""}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-[3px] font-bold leading-none text-white"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.66), background: linkTileColor(link) }}
    >
      {linkGlyph(link)}
    </span>
  );
}
