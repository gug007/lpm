import type { StackProblem } from "./problems";

export const STACK_GROUPS = [
  "JavaScript and TypeScript",
  "Python",
  "Ruby and PHP",
  "Java, .NET and Elixir",
  "Go and Rust",
  "Apps and sites",
  "Containers",
] as const;

export type StackGroup = (typeof STACK_GROUPS)[number];

// Text in `backticks` renders as code.
export type StackCopy = {
  slug: string;
  name: string;
  group: StackGroup;
  title: string;
  metaTitle: string;
  description: string;
  intro: string;
  reads: string[];
  copies: string;
  actions: string;
  keywords: string[];
};

export type DetectedService = {
  name: string;
  cmd: string;
  port: number | null;
};

export type Detected = {
  project: string;
  files: string[];
  services: DetectedService[];
  yaml: string;
};

export type Stack = StackCopy & Detected & { problems: StackProblem[] };
