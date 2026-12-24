import { servicesSummary, STACKS_BY_GROUP, type Stack, type StackGroup } from "@/lib/stacks";
import { stackLogo } from "@/lib/stacks/logos";

// What a card shows and what the filter reads. The stacks themselves carry
// whole pages of copy, which the browser has no use for here.
export type StackSummary = {
  slug: string;
  name: string;
  logo: string | null;
  cmd: string;
  services: string;
  search: string;
};

export type StackSummaryGroup = {
  group: StackGroup;
  label: string;
  stacks: StackSummary[];
};

const LABELS: Record<StackGroup, string> = {
  "JavaScript and TypeScript": "JavaScript",
  Python: "Python",
  "Ruby and PHP": "Ruby & PHP",
  "Java, .NET and Elixir": "Java, .NET & Elixir",
  "Go and Rust": "Go & Rust",
  "Apps and sites": "Apps & sites",
  Containers: "Containers",
};

// Words people look a stack up by that its own copy may not use. The groups
// that mix languages have none, or "ruby" would find Laravel.
const GROUP_WORDS: Partial<Record<StackGroup, string>> = {
  "JavaScript and TypeScript": "javascript typescript node",
  Python: "python",
};
const STACK_WORDS: Record<string, string> = {
  rails: "ruby",
  laravel: "php",
  symfony: "php",
  "spring-boot": "java kotlin",
  dotnet: "c# csharp asp.net",
  phoenix: "elixir",
  go: "golang",
  rust: "cargo",
  expo: "javascript typescript react native mobile ios android",
  flutter: "dart mobile ios android",
  tauri: "javascript typescript rust desktop",
  hugo: "static site",
  "docker-compose": "containers",
};

function summarize(stack: Stack): StackSummary {
  return {
    slug: stack.slug,
    name: stack.name,
    logo: stackLogo(stack.slug),
    cmd: stack.services[0].cmd,
    services: servicesSummary(stack),
    search: [
      stack.name,
      stack.slug,
      GROUP_WORDS[stack.group] ?? "",
      STACK_WORDS[stack.slug] ?? "",
      stack.title,
      ...stack.keywords,
      ...stack.files,
      ...stack.services.map((service) => `${service.name} ${service.cmd} ${service.port ?? ""}`),
    ]
      .join(" ")
      .toLowerCase(),
  };
}

export const STACK_SUMMARIES: StackSummaryGroup[] = STACKS_BY_GROUP.map(({ group, stacks }) => ({
  group,
  label: LABELS[group],
  stacks: stacks.map(summarize),
}));
