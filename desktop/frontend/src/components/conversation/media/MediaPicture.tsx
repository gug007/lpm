import { useState } from "react";
import { ImageOff } from "lucide-react";

// A picture filling the box it's given: a soft shimmer while it loads, and a
// quiet note once the file is gone.
export function MediaPicture({ src, small }: { src: string | null; small?: boolean }) {
  const [state, setState] = useState<"loading" | "shown" | "gone">("loading");
  return (
    <>
      {state !== "shown" && (
        <span
          className={`absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[var(--bg-active)] text-[var(--text-muted)] ${
            state === "loading" ? "motion-safe:animate-pulse" : ""
          }`}
        >
          {state === "gone" && (
            <>
              <ImageOff size={small ? 15 : 18} />
              {!small && <span className="text-[12px]">Moved or deleted</span>}
            </>
          )}
        </span>
      )}
      {src && state !== "gone" && (
        <img
          src={src}
          alt=""
          draggable={false}
          onLoad={() => setState("shown")}
          onError={() => setState("gone")}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
            state === "shown" ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </>
  );
}
