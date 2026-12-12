import { todoImages, todoTitleParts } from "../../todoImages";
import { TodoImageChip } from "./TodoImageChip";

// A to-do's title in its row: its words, and each image as the chip the
// composer showed it as.
export function TodoTitle({ text }: { text: string }) {
  const parts = todoTitleParts(text);
  const paths = parts.some((p) => p.image) ? todoImages(text) : [];
  return (
    <>
      {parts.map((part, i) =>
        part.image ? (
          <TodoImageChip key={i} path={part.image} index={part.index} paths={paths} />
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}
