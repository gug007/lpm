import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ConversationFeed } from "../../conversation/useConversationFeed";
import type { ConversationFind } from "./useConversationFind";

/** Typing stopped: until then a word is only looked for in the loaded part. */
export const TYPED_MS = 400;
/** Find draws every entry it looks through, so one further back than this many
 *  is gone to with find shut. */
export const FIND_DRAWS = 400;

export interface FurtherBack {
  /** Said in place of the number of matches. */
  note: string | null;
  looking: boolean;
  /** The match before the one shown, further back when that's the first loaded. */
  previous: () => void;
}

// Where find goes on from the part of the chat that's loaded: with no match in
// it, once typing stops, and from its first match on Previous. It loads back to
// the nearest entry that says the words, and says there's none only once the
// chat was read to its start. Typing again or shutting find stops it.
export function useFindFurtherBack(
  find: ConversationFind,
  { list, lookBack }: Pick<ConversationFeed, "list" | "lookBack">,
  on: boolean,
  goFar: (id: string) => void,
): FurtherBack {
  const { searching, count, current } = find;
  const words = find.query.trim();
  const first = list.items[0]?.id;
  const [looking, setLooking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // Words the whole chat was read for in vain: longer ones hold them too.
  const [missing, setMissing] = useState<string | null>(null);
  const nowhere = !list.more || (missing !== null && words.includes(missing));
  const stop = useRef(() => {});
  // What was just loaded back to, until find has looked through it.
  const landing = useRef<{ sought: string; above: boolean } | null>(null);
  const latest = useRef({ find, lookBack, goFar, first, more: list.more });
  useLayoutEffect(() => {
    latest.current = { find, lookBack, goFar, first, more: list.more };
  });

  const look = useCallback(async (sought: string, above: boolean) => {
    stop.current();
    let wanted = true;
    stop.current = () => {
      wanted = false;
      landing.current = null;
      setLooking(false);
    };
    setLooking(true);
    setFailed(null);
    const from = latest.current.first;
    const back = await latest.current.lookBack({ words: sought }, () => wanted);
    if (!wanted) return;
    // The words turned up meanwhile in what's loaded, as the rest of a long prompt
    // was read or entries came in.
    if (!above && latest.current.find.count > 0) return stop.current();
    // Entries went in above meanwhile, as the reader got near the top: what was
    // read goes on from where the chat no longer starts.
    if (latest.current.first !== from) return void look(sought, above);
    if (!back?.id) {
      stop.current();
      (back ? setMissing : setFailed)(sought);
      if (back && above) latest.current.find.step(-1);
    } else if (back.entries > FIND_DRAWS) {
      stop.current();
      latest.current.find.close();
      latest.current.goFar(back.id);
      back.show();
    } else {
      landing.current = { sought, above };
      latest.current.find.aim(above ? "above" : { entry: back.id });
      back.show();
    }
  }, []);

  // Find looks through what was loaded a frame after it's drawn. Words that are
  // only in what the entry is written with aren't on show: it goes on from there.
  useEffect(() => {
    if (!landing.current) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const landed = landing.current;
        if (!landed) return;
        const { find: now, more } = latest.current;
        if (landed.above && now.current === 0 && more) void look(landed.sought, true);
        else stop.current();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [first, look]);

  useEffect(() => () => stop.current(), [words, on]);

  const wants = on && searching && list.loaded && count === 0 && !nowhere && failed !== words;
  useEffect(() => {
    if (!wants || looking) return;
    const timer = setTimeout(() => void look(words, false), TYPED_MS);
    return () => clearTimeout(timer);
  }, [wants, looking, words, look]);

  const previous = () => {
    if (looking) return;
    if (current === 0 && !nowhere && failed !== words) void look(words, true);
    else find.step(-1);
  };
  if (failed === words && count === 0) return { note: "Couldn't look further back", looking, previous };
  return { note: looking || wants ? "Looking further back…" : null, looking: looking || wants, previous };
}
