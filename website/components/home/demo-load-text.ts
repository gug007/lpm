import type { DemoLoad } from "./use-demo-frame";

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);

export function loadedText({ fraction, total }: DemoLoad): string {
  if (!total) return `${Math.round(fraction * 100)}%`;
  return `${megabytes(fraction * total)} of ${megabytes(total)} MB`;
}
