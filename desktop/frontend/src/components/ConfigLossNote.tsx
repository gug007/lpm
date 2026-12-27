import { Fragment } from "react";
import { groupLosses, type Loss } from "../configLosses";

interface ConfigLossNoteProps {
  // Null when the two configs can't be compared.
  losses: readonly Loss[] | null;
}

const joint = (i: number, count: number) => (i === 0 ? " " : i === count - 1 ? " and " : ", ");

// What replacing the config with a generated one takes away, by name.
export function ConfigLossNote({ losses }: ConfigLossNoteProps) {
  if (!losses) return <>Replaces your current config.</>;
  if (losses.length === 0) {
    return <>Replaces your current config. Nothing goes missing: your services, actions, variables and profiles are all in the new one.</>;
  }
  const groups = groupLosses(losses);
  return (
    <>
      Replaces your current config. The new one leaves out
      {groups.map(({ count, owner, names }, i) => (
        <Fragment key={i}>
          {joint(i, groups.length)}
          {count}
          {owner && (
            <>
              {" of "}
              <b className="font-semibold">{owner}</b>
            </>
          )}
          {` (${names})`}
        </Fragment>
      ))}
      .
    </>
  );
}
