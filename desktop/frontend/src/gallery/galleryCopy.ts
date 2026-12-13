import { count } from "../generate";
import type { GalleryKindFilter } from "./galleryModel";

// `projects` is how many projects made something, while every project is in
// scope; null while one project is.
export function gallerySummary(counts: Record<GalleryKindFilter, number>, projects: number | null): string {
  if (projects !== null) {
    const across = projects > 0 ? ` across ${count(projects, "project", "projects")}` : "";
    return `Everything your agents have made: ${count(counts.all, "item", "items")}${across}.`;
  }
  if (counts.all === 0) return "Images and videos agents make in this project show up here.";
  return `${count(counts.image, "image", "images")} and ${count(counts.video, "video", "videos")} made in this project.`;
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
