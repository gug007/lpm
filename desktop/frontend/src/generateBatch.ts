import { capitalized, costLabel, count, type GenerateRequest } from "./generate";

// The requests one card answers: the oldest, with the others its agent waits for
// in the same project. One that needs a key or is past the limit is asked alone.
export function askedTogether(requests: GenerateRequest[]): GenerateRequest[] {
  const [first, ...rest] = requests;
  if (!first) return [];
  const alone = (r: GenerateRequest) => r.needsKey !== null || r.overLimit;
  if (alone(first)) return [first];
  return [
    first,
    ...rest.filter(
      (r) =>
        !alone(r) &&
        r.agent === first.agent &&
        r.project === first.project &&
        r.projectGrant === first.projectGrant,
    ),
  ];
}

// "3 images", "2 images and 1 clip".
export function batchCount(batch: GenerateRequest[]): string {
  const clips = batch.filter((r) => r.kind === "speech").length;
  const images = batch.length - clips;
  return [images > 0 && count(images, "image", "images"), clips > 0 && count(clips, "clip", "clips")]
    .filter(Boolean)
    .join(" and ");
}

export function batchTitle(batch: GenerateRequest[]): string {
  const changes = batch.every((r) => r.source !== null);
  return `${batch[0].agent || "An agent"} wants to ${changes ? "change" : "make"} ${batchCount(batch)}`;
}

export function batchCost(batch: GenerateRequest[]): string {
  const cents = batch.reduce((sum, r) => sum + r.cents, 0);
  return `${batchCount(batch)}, ${costLabel(cents)}`;
}

// What the requests have in common, for the card's chips. The rest is said
// beside each file.
export function batchFacts(batch: GenerateRequest[]): { shared: string[]; own: Map<string, string[]> } {
  const factsOf = (r: GenerateRequest) => [`${r.model} · ${r.provider}`, ...r.details];
  const shared = factsOf(batch[0]).filter((fact) => batch.every((r) => factsOf(r).includes(fact)));
  return {
    shared,
    own: new Map(batch.map((r) => [r.id, factsOf(r).filter((fact) => !shared.includes(fact)).map(capitalized)])),
  };
}
