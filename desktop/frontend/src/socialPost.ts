export type SocialNetwork = "x" | "linkedin";

const COMPOSE: Record<SocialNetwork, (text: string) => string> = {
  x: (text) => `https://x.com/intent/post?text=${encodeURIComponent(text)}`,
  linkedin: (text) =>
    `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`,
};

/** A new post on `network`, filled in with `text` and left for its author to send. */
export function socialPostUrl(network: SocialNetwork, text: string): string {
  return COMPOSE[network](text);
}
