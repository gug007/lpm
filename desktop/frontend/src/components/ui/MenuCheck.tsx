import { CheckIcon } from "../icons";

/** A menu row's trailing check, keeping its width when off so rows line up. */
export function MenuCheck({ on }: { on: boolean }) {
  return <span className="flex w-3 justify-end">{on && <CheckIcon />}</span>;
}
