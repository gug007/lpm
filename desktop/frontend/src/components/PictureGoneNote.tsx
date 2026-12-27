import { wasPasted } from "./composerGonePictures";

// What the preview of a picture that is no longer on disk says instead.
export function PictureGoneNote({ path }: { path: string }) {
  const pasted = wasPasted(path);
  return (
    <div className="flex w-[270px] flex-col gap-[3px] px-[5px] pb-1 pt-[3px]">
      <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
        {pasted ? "This picture was deleted" : "This picture was moved or deleted"}
      </span>
      <span className="text-[12px] leading-[1.4] text-[var(--text-muted)] [overflow-wrap:anywhere]">
        {pasted
          ? "Pasted pictures are kept for a day. Paste it again, or remove it here."
          : `It's no longer at ${path}. Add it again, or remove it here.`}
      </span>
    </div>
  );
}
