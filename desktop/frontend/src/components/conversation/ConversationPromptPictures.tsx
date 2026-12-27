import { ConversationImage } from "./ConversationImage";
import { useMediaViewer, type ViewedMedia } from "./media/useMediaViewer";
import { usePromptPictures } from "./usePromptPictures";

const nameOf = (index: number) => `Image ${index + 1}`;

// The pictures pasted with a prompt, in a row; a click opens the viewer an
// answer's pictures open in, on this prompt's alone.
export function ConversationPromptPictures({ item, count }: { item: string; count: number }) {
  const pictures = usePromptPictures(item, count);
  const shown: ViewedMedia[] = pictures.flatMap(({ failed }, i) =>
    failed ? [] : [{ kind: "image", path: String(i), name: nameOf(i) }],
  );
  const { open, viewer } = useMediaViewer(shown, (path) => pictures[Number(path)]?.url ?? null);
  return (
    <div className="-mx-1.5 mb-1.5 mt-0.5 flex flex-wrap justify-end gap-1.5">
      {pictures.map((picture, i) => (
        <ConversationImage
          key={i}
          picture={picture}
          name={nameOf(i)}
          onOpen={() => open(shown.findIndex(({ path }) => path === String(i)))}
        />
      ))}
      {viewer}
    </div>
  );
}
