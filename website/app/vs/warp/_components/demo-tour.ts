import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

export const WARP_DEMO: PageDemo = {
  heading: "Add a folder, start its servers, then give an agent the work",
  blurb: "It's lpm itself with sample projects. Click around.",
  lesson: "add-project",
  tour: defineTour([
    {
      id: "addProject",
      folder: "bookshelf",
      title: "Add a folder",
      body: "lpm reads it and lists what it runs. There's no TOML to write first.",
    },
    {
      id: "openProject",
      project: "saas-app",
      title: "Open saas-app",
      body: "The sidebar keeps every project you've added, with a dot on the ones that are running.",
    },
    {
      id: "start",
      title: "Start it",
      body: "web and api come up together. Each has its own tab, with its port on it.",
    },
    {
      id: "agent",
      title: "Open Claude Code",
      body: "One click opens it in the project's folder, signed in the way it already is.",
    },
    {
      id: "prompt",
      title: "Ask for a change",
      body: "The tab says Working, then Done or Needs you, so you can look at something else meanwhile.",
    },
  ]),
};
