import type { ActionInfo } from "../types";

/** "Patch, Stable": the answers a wait was given, as its questions offered them. */
export function choicesText(action: Pick<ActionInfo, "inputs">, values: Record<string, string>): string {
  return (action.inputs ?? [])
    .map((input) => {
      const value = values[input.key];
      if (!value || input.type === "password") return "";
      const picked = input.options?.find((o) => o.value === value);
      return picked ? picked.label.split(" — ")[0].trim() : value;
    })
    .filter(Boolean)
    .join(", ");
}
