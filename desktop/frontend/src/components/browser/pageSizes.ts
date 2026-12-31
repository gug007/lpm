import { Monitor, Smartphone, Tablet } from "lucide-react";

export const PAGE_SIZES: { size: number | null; Icon: typeof Monitor; title: string }[] = [
  { size: null, Icon: Monitor, title: "Full width" },
  { size: 768, Icon: Tablet, title: "Tablet width, 768 px" },
  { size: 390, Icon: Smartphone, title: "Phone width, 390 px" },
];

/** How a page wider than its pane is shown, such as "768 at 65%". */
export function fittedWidth(width: number, fit: number): string {
  return `${width} at ${Math.round(fit * 100)}%`;
}
