import { useRef, useState } from "react";
import { movedPlace, portProblem, serverProblem, settled, type SshPlace } from "../../sshPlace";
import { sshPlaceIn } from "../../visualConfigYaml";
import { ConfigField } from "./ConfigField";
import { ConfigInput } from "./ConfigInput";
import { ConfigNote } from "./ConfigNote";

// Where an SSH project lives: its folder beside the project's name, then the
// server and how to sign in to it on a row of their own.
export function SshPlaceFields({
  place,
  saved,
  onChange,
}: {
  place: SshPlace;
  // The file as it is on disk.
  saved: string;
  onChange: (place: SshPlace) => void;
}) {
  // Compared with the file as it was when this opened: saving it doesn't move
  // what is already running.
  const [before] = useState(() => sshPlaceIn(saved));
  const moved = before && !serverProblem(place.server) && movedPlace(before, place);
  const typedServer = useRef(false);
  const change = (patch: Partial<SshPlace>) => onChange({ ...place, ...patch });

  return (
    <>
      <ConfigField label="Folder on the server">
        <ConfigInput value={place.dir} onChange={(dir) => change({ dir })} placeholder="/srv/web" />
      </ConfigField>
      <div className="col-span-2 grid grid-cols-[2fr_1fr_2fr] gap-4">
        <ConfigField label="Server">
          <ConfigInput
            value={place.server}
            onChange={(server) => {
              typedServer.current = true;
              change({ server });
            }}
            onBlur={() => {
              if (typedServer.current) onChange(settled(place));
              typedServer.current = false;
            }}
            placeholder="deploy@staging"
          />
          <ConfigNote>{serverProblem(place.server)}</ConfigNote>
        </ConfigField>
        <ConfigField label="Port">
          <ConfigInput
            value={place.port}
            onChange={(port) => change({ port: port.replace(/\D/g, "") })}
            placeholder="22"
          />
          <ConfigNote>{portProblem(place.port)}</ConfigNote>
        </ConfigField>
        <ConfigField label="Identity file">
          <ConfigInput value={place.key} onChange={(key) => change({ key })} placeholder="~/.ssh/id_ed25519" />
        </ConfigField>
      </div>
      {moved && (
        <p role="status" className="col-span-2 -mt-1 text-[11px] text-[var(--text-muted)]">
          Terminals and services already running stay where they are until you restart them.
        </p>
      )}
    </>
  );
}
