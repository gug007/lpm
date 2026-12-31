import YAML from "yaml";

export type ParsedActionYaml = { payload: Record<string, unknown> } | { problem: string };

export function parseActionYaml(text: string): ParsedActionYaml {
  let parsed: unknown;
  try {
    parsed = YAML.parse(text);
  } catch (err) {
    return { problem: err instanceof Error ? err.message : "Invalid YAML" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { problem: "YAML must be a mapping of action fields" };
  }
  return { payload: parsed as Record<string, unknown> };
}

// The problem in one line: YAML's own messages go on to quote the text.
export function actionYamlProblem(text: string): string | null {
  const parsed = parseActionYaml(text);
  return "problem" in parsed ? parsed.problem.split("\n")[0].replace(/:$/, "") : null;
}
