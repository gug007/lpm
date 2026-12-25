import type { ComponentProps } from "react";
import { RowMenu } from "./RowMenu";
import { RowMenuItem } from "./RowMenuItem";

// A custom right-aligned dropdown that replaces the native <select>: a quiet
// trigger showing the current value, opening an anchored, scrollable list with a
// check on the selection. Options with a `hint` say under their name what each
// one means.
export function RowSelect({
  value,
  onChange,
  options,
  ...trigger
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; hint?: string }[];
} & Pick<ComponentProps<typeof RowMenu>, "variant" | "icon" | "ariaLabel" | "tone">) {
  const selected = options.find((o) => o.value === value);
  return (
    <RowMenu
      {...trigger}
      label={selected?.label ?? ""}
      menuClassName={`overflow-y-auto p-1 ${
        options.some((o) => o.hint) ? "w-[min(320px,calc(100vw-32px))]" : "min-w-[200px]"
      }`}
    >
      {(close) =>
        options.map((o) => (
          <RowMenuItem
            key={o.value}
            label={o.label}
            hint={o.hint}
            active={o.value === value}
            onClick={() => {
              onChange(o.value);
              close();
            }}
          />
        ))
      }
    </RowMenu>
  );
}
