import { readFile } from "node:fs/promises";
import { join } from "node:path";

const font = (file: string) => readFile(join(process.cwd(), "public/og", file));

const [regular, bold] = await Promise.all([
  font("Geist-Regular.ttf"),
  font("Geist-Bold.ttf"),
]);

// Passing fonts replaces next/og's bundled Geist Regular, so Regular comes too.
export const OG_FONTS = [
  { name: "Geist", data: regular, weight: 400 as const, style: "normal" as const },
  { name: "Geist", data: bold, weight: 700 as const, style: "normal" as const },
];
