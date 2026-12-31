// `lpm generate` as the desktop sees it (src-tauri/src/generate): the requests
// waiting for a yes, the models and voices Settings offers, and the record of
// how a file was made.
import type { SpeechKeyId } from "./speech";

export const GENERATE_REQUEST_EVENT = "generate-request";

// A key's id: the cloud voices' (speech.ts) and the image models' alike.
export type GenerateProvider = SpeechKeyId;
export type GenerateApprovalMode = "each" | "project" | "always";
export type GenerateDecision = "deny" | "once" | "project" | "raise";

export interface GenerateAnswerGiven {
  id: string;
  decision: GenerateDecision;
  prompt?: string;
  key?: string;
}

// The image a request changes.
export interface GenerateSource {
  path: string;
  // The path as the project sees it.
  shown: string;
  // The new image is saved over it.
  replaced: boolean;
}

export interface GenerateRequest {
  id: string;
  kind: "image" | "speech";
  agent: string;
  project: string;
  prompt: string;
  model: string;
  provider: string;
  details: string[];
  cost: string;
  cents: number;
  out: string;
  source: GenerateSource | null;
  needsKey: GenerateProvider | null;
  keyLabel: string;
  projectGrant: boolean;
  overLimit: boolean;
  // The limit in dollars "Allow up to $5 today" would set.
  raise: number | null;
  today: string;
}

export interface GenerateChoice {
  id: string;
  label: string;
  provider: string;
  // About what one image costs at the default size: "about 3¢".
  cost: string;
}

export interface GenerateOptions {
  imageModels: GenerateChoice[];
  defaultImageModel: string;
  defaultLimit: number;
}

export interface GenerateUsage {
  images: number;
  clips: number;
  cents: number;
  todayCents: number;
}

export interface GeneratedRecord {
  at: number;
  kind: "image" | "speech";
  model: string;
  label: string;
  prompt: string;
  path: string;
  project: string;
  agent: string;
  cents: number;
  bytes: number;
  width?: number;
  height?: number;
  voice?: string;
}

export type GenerateKeys = Record<GenerateProvider, boolean>;

/** How a key was saved: unchecked when its provider couldn't be asked about it. */
export interface KeySaved {
  checked: boolean;
}

export function generateKeysOf(value: unknown): GenerateKeys {
  const v = (value ?? {}) as Partial<GenerateKeys>;
  return { gemini: v.gemini === true, openai: v.openai === true, "google-cloud": v["google-cloud"] === true };
}

export const DAILY_LIMITS = [1, 2, 5, 10, 0];

// "31¢", "$2.40".
export function money(cents: number): string {
  if (cents < 100) return `${Math.round(cents)}¢`;
  return `$${(cents / 100).toFixed(2)}`;
}

export function costLabel(cents: number): string {
  return cents < 1 ? "under 1¢" : `about ${money(cents)}`;
}

export function limitLabel(dollars: number): string {
  return dollars > 0 ? `$${dollars} a day` : "No limit";
}

export { capitalized } from "./speech";

export function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
