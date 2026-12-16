import { useState } from "react";
import { useKeepAwakeSession } from "../../hooks/useKeepAwakeSession";
import { KeepAwakeMenu } from "../KeepAwakeMenu";
import { KeepAwakePanel } from "../KeepAwakePanel";
import { RowLink } from "./RowLink";

// A connected computer's Keep awake, set from here: keep a desk machine awake
// for an agent left working on it. Absent while it can't be kept awake, or
// runs an lpm too old to say.
export function KeepAwakeLink({ slug, name }: { slug: string; name: string }) {
  const session = useKeepAwakeSession(slug);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { state } = session;
  if (!state?.supported) return null;
  const on = state.mode !== "off";

  return (
    <>
      <RowLink
        label={on ? "Kept awake…" : "Keep it awake…"}
        active={on}
        expanded={anchor !== null}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      />
      {anchor && (
        <KeepAwakeMenu place={{ anchor }} align="start" onClose={() => setAnchor(null)}>
          <KeepAwakePanel session={session} title={`Keep ${name} awake`} machine={name} slug={slug} />
        </KeepAwakeMenu>
      )}
    </>
  );
}
