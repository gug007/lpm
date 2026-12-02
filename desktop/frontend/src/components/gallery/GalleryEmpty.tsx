import { Images } from "lucide-react";
import type { GalleryEmptyCopy } from "../../gallery/galleryCopy";
import { EmptyState } from "../ui/EmptyState";

const HOW_TO = ["lpm generate image", "/explaincast"];

export function GalleryEmpty({ copy }: { copy: GalleryEmptyCopy }) {
  return (
    <EmptyState icon={<Images size={20} strokeWidth={1.8} />} title={copy.title} body={copy.body}>
      {copy.howTo && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {HOW_TO.map((how) => (
            <code
              key={how}
              className="rounded-md bg-[var(--bg-active)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)]"
            >
              {how}
            </code>
          ))}
        </div>
      )}
    </EmptyState>
  );
}
