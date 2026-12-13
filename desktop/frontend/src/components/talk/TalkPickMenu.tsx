import type { ReactNode } from "react";
import { TalkMenu } from "./TalkMenu";
import { TalkMenuOption } from "./TalkMenuOption";

interface TalkPick {
  id: string;
  label: string;
}

interface TalkPickMenuProps {
  // What the menu changes, for a screen reader.
  ariaLabel: string;
  picks: TalkPick[];
  picked: string;
  onPick: (id: string) => void;
  // The trigger's look: a row's title or its value (talkStyles).
  className: string;
  children: ReactNode;
}

// A part of a plan row that is also its menu: the choices for it, one picked.
export function TalkPickMenu({ ariaLabel, picks, picked, onPick, className, children }: TalkPickMenuProps) {
  return (
    <TalkMenu ariaLabel={ariaLabel} className={className} trigger={children}>
      {(close) =>
        picks.map((pick, i) => (
          <TalkMenuOption
            key={pick.id}
            label={pick.label}
            on={pick.id === picked}
            autoFocus={pick.id === picked || (picked === "" && i === 0)}
            onClick={() => {
              onPick(pick.id);
              close();
            }}
          />
        ))
      }
    </TalkMenu>
  );
}
