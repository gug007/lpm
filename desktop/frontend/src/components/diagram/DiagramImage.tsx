import type { DiagramPicture } from "./diagramPicture";

// A diagram shrinks to fit the column and this height, but no smaller than its
// words can be read at; one still too wide scrolls.
const MAX_HEIGHT = 720;
const SMALLEST = 0.75;

const roomFor = (code: string) => Math.min(Math.max(code.split("\n").length * 32, 120), 400);

// A diagram in its block, or the room it's taken to need until it's drawn.
export function DiagramImage({ code, picture }: { code: string; picture: DiagramPicture | undefined }) {
  if (!picture) return <div style={{ height: roomFor(code) }} className="bg-[var(--bg-primary)]" />;
  const scale = Math.min(1, Math.max(SMALLEST, MAX_HEIGHT / picture.height));
  return (
    <div className="overflow-x-auto bg-[var(--bg-primary)] p-3">
      <img
        src={picture.src}
        alt="Diagram"
        draggable={false}
        className="mx-auto block h-auto max-w-full"
        style={{
          width: picture.width * scale,
          minWidth: picture.width * SMALLEST,
          aspectRatio: `${picture.width} / ${picture.height}`,
        }}
      />
    </div>
  );
}
