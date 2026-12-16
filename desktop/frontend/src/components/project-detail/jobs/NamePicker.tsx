import { RowMenu } from "./RowMenu";
import { NamePickerMenu, type LoadNames } from "./NamePickerMenu";

// Names an event listens to — branches, services, projects, labels — picked
// from the ones that exist, or typed when one isn't there yet. The row shows
// what's picked, or `anyLabel` when nothing is; a `required` one offers no
// "any" to pick.
export function NamePicker({
  ariaLabel,
  value,
  onChange,
  anyLabel,
  noun,
  load,
  required,
}: {
  ariaLabel: string;
  value: string[];
  onChange: (next: string[]) => void;
  anyLabel: string;
  noun: string;
  load?: LoadNames;
  required?: boolean;
}) {
  return (
    <RowMenu
      ariaLabel={ariaLabel}
      label={value.length > 0 ? value.join(", ") : anyLabel}
      menuClassName="flex w-[260px] flex-col overflow-hidden"
    >
      {() => (
        <NamePickerMenu
          value={value}
          onChange={onChange}
          anyLabel={required ? null : anyLabel}
          noun={noun}
          load={load}
        />
      )}
    </RowMenu>
  );
}
