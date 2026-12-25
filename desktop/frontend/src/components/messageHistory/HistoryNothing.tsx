import { COLLECTION_ALL, COLLECTION_DRAFTS, COLLECTION_FAVORITES } from "../../store/messageHistory";
import { enterHint } from "../../shortcutHints";
import { FolderIcon, HistoryIcon, SquarePenIcon, StarIcon } from "../icons";
import { Kbd } from "../ui/Kbd";
import { HistoryEmpty } from "./HistoryEmpty";

// A collection with nothing in it, and how to put something there.
export function HistoryNothing({ collection }: { collection: string }) {
  if (collection === COLLECTION_FAVORITES) {
    return (
      <HistoryEmpty
        icon={<StarIcon />}
        title="No favorites yet"
        hint="Hover a message and click the star to keep it here."
      />
    );
  }
  if (collection === COLLECTION_DRAFTS) {
    return (
      <HistoryEmpty
        icon={<SquarePenIcon />}
        title="No drafts yet"
        hint={
          <>
            Write a prompt in the composer and press <Kbd>{enterHint({ meta: true })}</Kbd> to save it here for later
            instead of sending it.
          </>
        }
      />
    );
  }
  if (collection !== COLLECTION_ALL) {
    return (
      <HistoryEmpty
        icon={<FolderIcon />}
        title="Folder is empty"
        hint="Hover a message and use the folder button to file it here."
      />
    );
  }
  return (
    <HistoryEmpty
      icon={<HistoryIcon />}
      title="Nothing sent yet"
      hint="Prompts you send from the composer will show up here."
    />
  );
}
