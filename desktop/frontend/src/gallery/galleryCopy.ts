import { count } from "../generate";
import type { GalleryItem, GalleryKindFilter } from "./galleryModel";

export function gallerySummary(items: GalleryItem[], project: string | null): string {
  if (project === null) {
    const projects = new Set(items.map((i) => i.project).filter(Boolean)).size;
    return `Everything your agents have made: ${count(items.length, "item", "items")} across ${count(projects, "project", "projects")}.`;
  }
  if (items.length === 0) return "Images and videos agents make in this project show up here.";
  const images = items.filter((i) => i.kind === "image").length;
  return `${count(images, "image", "images")} and ${count(items.length - images, "video", "videos")} made in this project.`;
}

export interface GalleryEmptyCopy {
  title: string;
  body: string;
  // Nothing has been made at all, so it says how.
  howTo: boolean;
}

// `scoped` is everything in the scope before the kind and search narrow it;
// `projectName` names the project in scope, null for every project.
export function galleryEmpty(
  scoped: number,
  kind: GalleryKindFilter,
  query: string,
  projectName: string | null,
): GalleryEmptyCopy {
  const q = query.trim();
  if (q) {
    return { title: `Nothing matches “${q}”`, body: "Search looks through prompts, file names and projects.", howTo: false };
  }
  if (scoped === 0) {
    return {
      title: projectName ? `Nothing made in ${projectName} yet` : "Nothing made yet",
      body: "Ask an agent for an image or a video. It lands here with the prompt that made it.",
      howTo: true,
    };
  }
  return {
    title: `No ${kind === "image" ? "images" : "videos"} here yet`,
    body: projectName
      ? `Nothing of this kind has been made in ${projectName}.`
      : "Nothing of this kind has been made yet.",
    howTo: false,
  };
}
