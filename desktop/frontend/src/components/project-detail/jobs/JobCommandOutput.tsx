import { useMemo } from "react";
import { commandLog } from "../../../jobCommandLog";
import { CopyMessageButton } from "./CopyMessageButton";
import { JobLogBox } from "./JobLogBox";

// What a finished command printed, to read as it was and copy as it's shown.
export function JobCommandOutput({ raw }: { raw: string }) {
  const text = useMemo(() => commandLog(raw), [raw]);
  if (!text) return null;
  return (
    <div className="mt-2">
      <JobLogBox text={text} />
      <div className="mt-1.5 flex items-center">
        <CopyMessageButton text={text} label="Copy output" />
      </div>
    </div>
  );
}
