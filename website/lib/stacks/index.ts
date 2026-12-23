import detected from "@/lib/stacks-detected.json";
import { APP_STACKS } from "./apps";
import { BACKEND_STACKS } from "./backend";
import { JAVASCRIPT_STACKS } from "./javascript";
import { STACK_PROBLEMS } from "./problems";
import { PYTHON_STACKS } from "./python";
import { STACK_GROUPS, type Detected, type Stack, type StackGroup } from "./types";

export type { StackProblem } from "./problems";
export type { Stack } from "./types";

const DETECTED: Record<string, Detected> = detected;

export const STACKS: Stack[] = [
  ...JAVASCRIPT_STACKS,
  ...PYTHON_STACKS,
  ...BACKEND_STACKS,
  ...APP_STACKS,
].map((copy) => {
  const found = DETECTED[copy.slug];
  if (!found) throw new Error(`No detection result for stack "${copy.slug}"`);
  return { ...copy, ...found, problems: STACK_PROBLEMS[copy.slug] ?? [] };
});

export const findStack = (slug: string): Stack | undefined =>
  STACKS.find((stack) => stack.slug === slug);

export const stacksIn = (group: StackGroup): Stack[] =>
  STACKS.filter((stack) => stack.group === group);

export const STACKS_BY_GROUP = STACK_GROUPS.map((group) => ({
  group,
  stacks: stacksIn(group),
}));

export const servicesSummary = (stack: Stack): string =>
  stack.services
    .map((s) => (s.port ? `${s.name} :${s.port}` : s.name))
    .join(" · ");

export const plainText = (text: string): string => text.replace(/`/g, "");
