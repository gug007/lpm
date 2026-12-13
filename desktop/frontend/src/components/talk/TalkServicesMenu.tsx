import { TalkMenu } from "./TalkMenu";
import { TalkMenuOption } from "./TalkMenuOption";
import { TALK_VALUE_MENU } from "./talkStyles";

interface TalkServicesMenuProps {
  // Every service the project has, and the ones the step is for (none = all).
  services: string[];
  picked: string[];
  onChange: (picked: string[]) => void;
}

// The services a step starts, stops or restarts, several at once; it stays
// open while they're ticked.
export function TalkServicesMenu({ services, picked, onChange }: TalkServicesMenuProps) {
  const all = picked.length === 0;
  const toggle = (name: string) => {
    const next = picked.includes(name) ? picked.filter((s) => s !== name) : [...picked, name];
    onChange(next.length === services.length ? [] : services.filter((s) => next.includes(s)));
  };

  return (
    <TalkMenu
      ariaLabel="Change the services"
      listLabel="Services"
      multiple
      width={220}
      className={TALK_VALUE_MENU}
      trigger={<span className="truncate">{all ? "every service" : picked.join(", ")}</span>}
    >
      {() => (
        <>
          <TalkMenuOption label="Every service" on={all} autoFocus onClick={() => onChange([])} />
          {services.map((name) => (
            <TalkMenuOption key={name} label={name} on={!all && picked.includes(name)} onClick={() => toggle(name)} />
          ))}
        </>
      )}
    </TalkMenu>
  );
}
