import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

// Three processes run the way a Procfile runs them, a tab each, then a Rails
// app taken in from its Procfile.dev. The folder is added last: the demo app
// loses track of which project is open right after one is added, and a step
// that followed would never land.
export const PROCFILE_DEMO: PageDemo = {
  heading: "Run every process in its own tab, then add a Rails app",
  blurb: "Click a step to run it, or anything in the window.",
  lesson: "add-project",
  tour: defineTour(
    [
      {
        id: "openProject",
        project: "auth-service",
        title: "Open an app",
        body: "auth-service has three processes, as a three-line Procfile would: server, postgres and redis.",
        leadMs: 2600,
      },
      {
        id: "start",
        title: "Start all three",
        body: "One click, where you would run foreman start. All shows the three side by side.",
      },
      {
        id: "serviceTab",
        service: "postgres",
        title: "Read one on its own",
        body: "postgres has a tab of its own, with nothing from the other two mixed in.",
      },
      {
        id: "restartService",
        service: "redis",
        title: "Restart one alone",
        body: "Switch redis off and on in the Services menu. server and postgres keep running.",
      },
      {
        id: "addProject",
        folder: "bookshelf",
        title: "Add your Rails app",
        body: "lpm reads its Procfile.dev and lists web, css and worker. auth-service keeps running.",
      },
    ],
    {
      hint: {
        short: "Open an app and start it",
        long: "Open an app and start its three processes. Click anything.",
      },
      done: "bookshelf came in with its three Procfile lines. Press Start to run them.",
    },
  ),
};
