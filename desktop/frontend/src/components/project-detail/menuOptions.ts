// A row of the wizard's menu options, as far as whether it can be saved goes.
export interface MenuOptionText {
  label: string;
  cmd: string;
  // It opens a page or a menu of its own, which only the YAML can say.
  yamlOnly?: boolean;
}

/** Named, with nothing to run. An untouched row is no option at all. */
export function lacksCommand(option: MenuOptionText): boolean {
  return option.label.trim() !== "" && option.cmd.trim() === "";
}

/** What holds a save back: "Staging needs a command". A save would drop it. */
export function menuOptionProblem(options: readonly MenuOptionText[]): string | null {
  const open = options.find(lacksCommand);
  if (!open) return null;
  const label = open.label.trim();
  return open.yamlOnly ? `Only the YAML tab can save ${label}` : `${label} needs a command`;
}
