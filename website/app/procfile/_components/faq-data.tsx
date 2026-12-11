import Link from "next/link";
import { LINK } from "@/components/prose";
import type { FaqItem } from "@/components/vs/faq";
import { docsPath } from "@/lib/docs-pages";
import { LINUX_HOST_PATH } from "@/lib/links";

export const PROCFILE_FAQ: FaqItem[] = [
  {
    question: "Foreman or Overmind: which should I use?",
    answer:
      "Overmind, if you want to restart or attach to one process without touching the rest: it runs each one in its own tmux window, and it can restart a crashed process with -r. Foreman, if one merged stream is enough, if you would rather not install tmux, or if your deploy depends on foreman export. lpm, if you want each process in a tab of a desktop app, several projects in one window, or a coding agent beside them.",
  },
  {
    question: "Does lpm keep in step with my Procfile?",
    answer:
      "No. It reads the file once, when you add the folder, and keeps its own list from then on. If you add a line to the Procfile later, add the service in lpm too. The Procfile itself is never changed.",
  },
  {
    question: "Can my team share the lpm setup?",
    answer: (
      <>
        Yes. Commit a{" "}
        <Link href={docsPath("layers")} className={LINK}>
          .lpm.yml
        </Link>{" "}
        with the same services, and it can sit next to the Procfile for
        whoever stays on Foreman or Overmind.
      </>
    ),
    answerText:
      "Yes. Commit a .lpm.yml with the same services, and it can sit next to the Procfile for whoever stays on Foreman or Overmind.",
  },
  {
    question: "What about Redis, Postgres and Docker Compose?",
    answer:
      "Add each one as a service, such as redis-server, and list it under dependsOn so it starts first. If the folder has a compose file, lpm already adds a docker compose up service beside the Procfile lines. It orders the starts but doesn't wait for a database to be ready; lpm wait --port 5432 does that in a script.",
  },
  {
    question: "Does it work on Windows, Linux or a remote box?",
    answer: (
      <>
        Yes. The desktop app runs on macOS, and in beta on Windows 11 and
        64-bit x86 Linux. It can also{" "}
        <Link href={LINUX_HOST_PATH} className={LINK}>
          run your processes on a Linux server
        </Link>{" "}
        and show them in the same sidebar. It needs a desktop somewhere to
        drive it, so on a box you only reach by SSH, Overmind is the better
        fit.
      </>
    ),
    answerText:
      "Yes. The desktop app runs on macOS, and in beta on Windows 11 and 64-bit x86 Linux. It can also run your processes on a Linux server and show them in the same sidebar. It needs a desktop somewhere to drive it, so on a box you only reach by SSH, Overmind is the better fit.",
  },
];
