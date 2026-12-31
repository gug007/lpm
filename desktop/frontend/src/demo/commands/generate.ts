import type { CommandMap } from "../backend";
import { listDemoVideos } from "./makingVideos";

// The sample Mac has an OpenAI key and no Google ones, so Settings shows both
// states; nothing waits for an answer and nothing has been made yet.
const keys: Record<string, boolean> = { gemini: false, openai: true, "google-cloud": false };
let allowed: string[] = [];

export const generateCommands: CommandMap = {
  generate_requests: () => [],
  generate_answer: () => null,
  generate_key_status: () => ({ ...keys }),
  set_generate_key: ({ provider }) => {
    if (typeof provider === "string" && provider in keys) keys[provider] = true;
    return { checked: true };
  },
  clear_generate_key: ({ provider }) => {
    if (typeof provider === "string" && provider in keys) keys[provider] = false;
    return null;
  },
  generate_options: () => ({
    imageModels: [
      { id: "nano-banana", label: "Nano Banana 2.1", provider: "Google", cost: "about 3¢" },
      { id: "nano-banana-pro", label: "Nano Banana Pro", provider: "Google", cost: "about 13¢" },
      { id: "gpt-image", label: "GPT Image 2", provider: "OpenAI", cost: "about 5¢" },
    ],
    defaultImageModel: "nano-banana",
    defaultLimit: 2,
  }),
  generate_usage: () => ({ images: 0, clips: 0, cents: 0, todayCents: 0 }),
  generated_file_record: () => null,
  gallery_media: () => [],
  videos_making: () => listDemoVideos(),
  gallery_trash: () => null,
  note_video_request: () => null,
  generate_allowed_projects: () => [...allowed],
  generate_forget_projects: () => {
    allowed = [];
    return null;
  },
};
