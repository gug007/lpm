import type { SavingKind } from "../store/composerSavingImages";
import { createImageChip } from "./composerEditor";

const WAITING_CLASSES = ["animate-pulse"];

const thumbOf = (chip: HTMLElement) => chip.querySelector<HTMLElement>("[data-img-ph]");

// An attachment's chip while it is saved or uploaded; its "×" gives up on it.
export function markSavingChip(chip: HTMLElement, kind: SavingKind): void {
  if (chip.dataset.saving === kind) return;
  chip.dataset.saving = kind;
  chip.setAttribute("aria-busy", "true");
  const label = chip.querySelector<HTMLElement>("[data-img-label]");
  if (label) label.textContent = `Adding ${kind}…`;
  thumbOf(chip)?.classList.add(...WAITING_CLASSES);
}

export function clearSavingChip(chip: HTMLElement): void {
  if (!chip.dataset.saving) return;
  delete chip.dataset.saving;
  chip.removeAttribute("aria-busy");
  thumbOf(chip)?.classList.remove(...WAITING_CLASSES);
}

export function createSavingChip(token: number, kind: SavingKind): HTMLSpanElement {
  const chip = createImageChip(token);
  markSavingChip(chip, kind);
  return chip;
}
