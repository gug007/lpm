import { useEffect, useRef, useState } from "react";
import type { TabAccountQuestion } from "../store/claudeAccountPick";
import { awayChanges, changeAwayToo, type AwayClaudeTabs } from "../store/awayClaudeTabs";
import type { BusyClaudeTabs } from "./useBusyClaudeTabs";

export interface TabMoveTicks {
  // The ticked tabs that can move.
  going: string[];
  // Whether every tab that can move is ticked, and how many can.
  all: boolean;
  movable: number;
  toggle: (tab: string) => void;
  toggleAll: () => void;
  // Whether a connected computer's projects change account too, and setting it.
  isOn: (away: AwayClaudeTabs) => boolean;
  use: (away: AwayClaudeTabs, on: boolean) => void;
}

const idsThere = (a: AwayClaudeTabs) =>
  a.account ? (a.tabs ?? []).flatMap((p) => p.tabs.filter((t) => t.from !== a.account).map((t) => t.id)) : [];

/** What is ticked in the question about moving tabs: at first each project's
 *  selected tab where Claude runs or, after lpm switched accounts itself, every
 *  idle one. Nothing that isn't running, is in a copy with its own account, or is
 *  on another computer is ticked by itself. */
export function useTabMoveTicks(
  question: TabAccountQuestion | null,
  away: AwayClaudeTabs[],
  busy: BusyClaudeTabs,
): TabMoveTicks {
  const [ticked, setTicked] = useState<string[]>([]);
  // Select all, a computer that has yet to say its tabs included.
  const [everything, setEverything] = useState(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    const { working, waiting } = busyRef.current;
    const first = question?.asked.flatMap((p) =>
      p.tabs.filter((t) => {
        if (t.closed || p.own) return false;
        return question.choice ? t.id === p.selected && t.from !== question.account : !working.has(t.id) && !waiting.has(t.id);
      }),
    );
    setTicked(first?.map((t) => t.id) ?? []);
    setEverything(false);
  }, [question]);

  const here = (question?.asked ?? []).flatMap((p) =>
    p.tabs.filter((t) => t.from !== question?.account).map((t) => t.id),
  );
  const movable = [...here, ...away.flatMap(idsThere)];
  const movableRef = useRef(movable);
  movableRef.current = movable;
  useEffect(() => {
    if (everything) setTicked(movableRef.current);
  }, [everything, away]);

  const going = ticked.filter((id) => movable.includes(id));
  const all = going.length === movable.length;

  return {
    going,
    all,
    movable: movable.length,
    toggle: (id) => {
      setEverything(false);
      setTicked((was) => (was.includes(id) ? was.filter((t) => t !== id) : [...was, id]));
    },
    toggleAll: () => {
      setEverything(!all);
      if (!all) return;
      setTicked([]);
      for (const a of away) changeAwayToo(a.slug, false);
    },
    isOn: (a) => awayChanges(a, going),
    use: (a, on) => {
      const theirs = idsThere(a);
      const first = (a.tabs ?? []).flatMap((p) => (p.own ? [] : p.tabs.filter((t) => t.id === p.selected && !t.closed)));
      setEverything(false);
      changeAwayToo(a.slug, on);
      setTicked((was) => [
        ...was.filter((id) => !theirs.includes(id)),
        ...(on ? first.map((t) => t.id).filter((id) => theirs.includes(id)) : []),
      ]);
    },
  };
}
