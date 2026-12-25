import { Monitor, Smartphone, Tablet } from "lucide-react";

export const PAGE_SIZES: { size: number | null; Icon: typeof Monitor; title: string }[] = [
  { size: null, Icon: Monitor, title: "Full width" },
  { size: 768, Icon: Tablet, title: "Tablet width, 768 px" },
  { size: 390, Icon: Smartphone, title: "Phone width, 390 px" },
];

/** Why a page is narrower than the width picked for it. */
export function squeezedText(squeezed: number, width: number): string {
  return `The page is ${squeezed} px wide. This pane has no room for ${width}.`;
}
