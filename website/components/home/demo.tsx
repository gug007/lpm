"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useInView } from "@/components/config/playground/hooks";
import {
  HOME_TOUR,
  type Tour,
  type TourHandle,
  type TourState,
} from "@/components/home/tour";
import { DemoCaption } from "@/components/home/demo-caption";
import { DemoFrame } from "@/components/home/demo-frame";
import { DemoLoadStatus } from "@/components/home/demo-load-status";
import { DemoSkeleton } from "@/components/home/demo-skeleton";
import { DemoAlertsToggle } from "@/components/home/demo-alerts-toggle";
import { DemoSteps } from "@/components/home/demo-steps";
import { NOT_LOADING } from "@/components/home/use-demo-frame";
import { useDemoAlerts } from "@/components/home/use-demo-alerts";
import { DesktopOnlyPrompt } from "@/components/home/desktop-only-prompt";
import { WINDOW_FRAME } from "@/components/home/demo-window";
import type { PhoneClip } from "@/components/home/phone-clip";
import { YouTubeVideo } from "@/components/youtube-video";
import { trackDemo } from "@/lib/analytics";
import type { YouTubeLessonId } from "@/lib/youtube-lessons";

// Set by .demo-stage in globals.css: capped where a 1040px stage keeps the
// app's 3:2 proportions.
const DEMO_HEIGHT_DESKTOP = "var(--demo-stage-h)";

// What a phone reads above the lesson it plays instead of the demo: a heading
// for that lesson, not for the tour it stands in for, and one line on what it
// shows.
const LESSON_CAPTION: Record<
  YouTubeLessonId,
  { heading: string; blurb: string }
> = {
  "connect-iphone": {
    heading: "Pair your phone once, use it from anywhere",
    blurb: "A short video: pair lpm Link, set up Built-in Tailscale, and run Claude Code from your phone.",
  },
  "create-an-automation": {
    heading: "Let an agent check your code while you're away",
    blurb: "A short video: set up an automation, then read what it found.",
  },
  "run-any-ai-coding-agent": {
    heading: "Claude Code and Codex built in, any other agent one click away",
    blurb: "A short video: add Cursor and omp, then run them side by side.",
  },
  "lpm-in-3-minutes": {
    heading: "Your dev servers, Claude Code and Codex in one window",
    blurb:
      "A three-minute tour: start a stack, free a busy port, and run Claude Code and Codex side by side.",
  },
  "add-project": {
    heading: "Add a folder, and it becomes a project",
    blurb: "A short video: pick a folder or clone a repo, and it joins the sidebar.",
  },
  "start-project": {
    heading: "Every service starts with one click",
    blurb: "A short video: each service streams in a pane of its own.",
  },
  "edit-services": {
    heading: "Edit a service, add another, start both",
    blurb: "A short video: change a service, then add a second one.",
  },
  "add-action": {
    heading: "Turn a command into a button",
    blurb: "A short video: add an action, then run it with one click.",
  },
  "switch-profiles": {
    heading: "Run only the services you need",
    blurb: "A short video: a profile starts just the services it names.",
  },
  "parallel-agents": {
    heading: "One project, several copies, an agent in each",
    blurb: "A short video: duplicate a project so each agent has its own copy.",
  },
  "multiple-accounts": {
    heading: "A Claude account for each project, all signed in at once",
    blurb: "A short video: add a second account and switch a project to it when one runs low.",
  },
  "accounts-switching": {
    heading: "New Claude sessions move to the account with room",
    blurb: "A short video: add an account, give a project its own, and turn on switching.",
  },
  "codex-statusline": {
    heading: "Usage limits and context left, under the Codex prompt",
    blurb: "A short video: pick a Codex status line layout and open Codex again.",
  },
  "claude-statusline": {
    heading: "Usage limits and context left, under the Claude Code prompt",
    blurb: "A short video: pick a Claude Code status line and watch it fill in.",
  },
  "review-code-changes": {
    heading: "Read every change an agent made before you commit",
    blurb: "A short video: review Claude's edits, undo one file, commit the rest.",
  },
  "action-zones": {
    heading: "Group your buttons into zones, with layers to flip between",
    blurb: "A short video: start a zone from a button, add layers, and tidy the header.",
  },
  "auto-pull-complete-guide": {
    heading: "Your projects pull your teammates' commits by themselves",
    blurb: "A walkthrough: turn on auto pull, undo a pull, and see when it waits for your work.",
  },
  "dynamic-action-labels": {
    heading: "Buttons that show your last release, and update themselves",
    blurb: "A short video: put Git facts and a command's output in a label, and watch it change as the code does.",
  },
  "share-terminal-in-browser": {
    heading: "Share a terminal tab with anyone, right in their browser",
    blurb: "A short video: send an invite, let a teammate in from their browser, and let them type.",
  },
  "claude-code-codex-remote-server": {
    heading: "Run Claude Code and Codex on your own server",
    blurb: "A short video: set up a Linux host for many projects, or just SSH in to open one folder.",
  },
  "automations-that-ask-you-first": {
    heading: "Automations that ask before they decide",
    blurb: "A short video: an agent asks which release to make, you answer, and it carries on.",
  },
  "keep-agents-running-on-server": {
    heading: "Close the lid, come back to finished work",
    blurb: "A short video: start Claude Code and Codex on an always-on Mac, disconnect, and find both done.",
  },
  "run-agent-commands-in-one-click": {
    heading: "Run what your agent suggests in one click",
    blurb: "A short video: run the commands Claude Code and Codex suggest without copying them, and see risky ones ask first.",
  },
  "sync-ignored-files": {
    heading: "Your .env on every computer",
    blurb: "A short video: sync the files git ignores to another computer, compare .env files key by key, and keep them the same.",
  },
  "stop-mac-sleeping-while-agents-run": {
    heading: "Your Mac stays awake while agents work",
    blurb: "A short video: keep your Mac awake while an agent runs, for a set time, or until you turn it off.",
  },
  "switch-claude-account-mid-session": {
    heading: "Move a Claude tab to another account mid-task",
    blurb: "A short video: switch a running Claude Code tab to an account with usage left, and keep the conversation.",
  },
  "agents-other-computer": {
    heading: "Hand slow work to your other computer",
    blurb: "A short video: mid-session, an agent pushes a branch, your Mac mini runs the tests on it, and the agent keeps working here.",
  },
  "manage-claude-code-codex-skills": {
    heading: "One list for your Claude Code and Codex skills",
    blurb: "A short video: write a skill once, run it in both agents, and keep every skill you have in one place.",
  },
  "organize-claude-code-codex-skills-folders": {
    heading: "Sort a long list of skills into folders",
    blurb: "A short video: make folders, file your skills, and find them by folder in the slash menu.",
  },
  "six-action-button-ideas": {
    heading: "Six buttons that show live numbers, and a chart on hover",
    blurb: "A short video: six ideas for your header, and Claude Code building one from a single prompt.",
  },
  "archive-projects": {
    heading: "Archive finished projects, and free the disk space they hold",
    blurb: "A short video: archive a project, free node_modules from every archived one, and unarchive it later.",
  },
  "claude-code-codex-video-answers": {
    heading: "Ask Claude Code or Codex, and get the answer as a video",
    blurb: "A short video: turn on Video in the composer, ask as usual, and play the narrated answer inside lpm.",
  },
  "claude-code-codex-nano-banana-images": {
    heading: "Ask Claude Code or Codex for an image, made with Nano Banana",
    blurb: "A short video: ask in plain words, add your Google Gemini key once, and open the image inside lpm.",
  },
  "mini-apps": {
    heading: "Your own dashboard, one click away",
    blurb: "A short video: open a mini app in a tab, refresh its data, and have Claude Code build a new one.",
  },
  "project-rows": {
    heading: "See each project's branch, pull request and changes at a glance",
    blurb: "A short video: open the row builder, start from a preset, and drag details onto your project rows.",
  },
  "talk-start-agent": {
    heading: "Say one sentence, and an agent gets to work",
    blurb: "A short video: press Talk, check the three-line plan, approve, and do the same from your phone.",
  },
  "two-claude-accounts-chrome": {
    heading: "Give each Claude account its own Chrome",
    blurb: "A short video: add the account, pick it for a project, set up a Chrome profile, and turn Chrome on.",
  },
  todos: {
    heading: "Save work for later, then hand it to an agent",
    blurb: "A short video: save a prompt as a to-do, put it in order, run it with Claude Code, and review what it did.",
  },
  "project-about": {
    heading: "Note what each copy is for, with its links",
    blurb: "A short video: write an About when you duplicate a project, open its links from the sidebar, and read it all on hover.",
  },
  "chat-mode": {
    heading: "Read Claude Code's work as a chat",
    blurb: "A short video: start a prompt in the terminal, switch the tab to Chat, answer Claude's question with a click, and see the same chat on your phone.",
  },
  "lpm-read-aloud": {
    heading: "Hear Claude Code's answers read aloud",
    blurb: "A short video: click Read aloud under an answer in the chat, follow the marked sentence and word, pause, and read on from any word.",
  },
  "project-notifications": {
    heading: "Quiet a noisy project",
    blurb: "A short video: set a project to speak up only when it needs you, give it a sound of its own, and mute it until a time you pick.",
  },
  "claude-code-codex-apple-watch": {
    heading: "Answer Claude Code or Codex from your Apple Watch",
    blurb: "A short video: allow a permission, pick an answer to a question, reply to a finished agent, and start new work with Talk, all from the Watch.",
  },
  "claude-code-video-answer-chat": {
    heading: "Ask Claude Code, and watch the answer in the chat",
    blurb: "A short video: turn on Video, ask in Chat view, follow Claude's steps, and play the answer by chapter.",
  },
  "claude-code-cost-per-answer": {
    heading: "See what each Claude Code answer cost",
    blurb: "A short video: turn on Tokens and Cost under the replies in Chat view, hover for the full breakdown, and see the same under Codex answers.",
  },
  "claude-code-website-login": {
    heading: "Let Claude Code and Codex sign in to websites",
    blurb: "A short video: save a login for a project's agents, approve Claude's sign-in with one click, and see who signed in, all without the agent seeing the password.",
  },
  "lpm-board-every-agent": {
    heading: "See every agent on one board",
    blurb: "A short video: sixteen agents across projects and copies as cards, the ones that need you first, answered right on the board.",
  },
  "lpm-agent-kanban": {
    heading: "Take agent work from review to done",
    blurb: "A short video: answer an agent on its card, commit its work with an AI message, push it or merge its pull request, and mark it done.",
  },
  "claude-code-codex-multiple-computers": {
    heading: "Share heavy work between your computers",
    blurb: "A short video: Claude Code splits a test suite between two Macs, Codex builds on the other one, and you choose which computers help.",
  },
  "found-a-bug-in-lpm-let-your-agent-fix-it": {
    heading: "Found a bug in lpm? Let your agent fix it",
    blurb: "A short video: describe a bug in Support & Feedback with a screenshot, let your own agent find the cause and fix it, and say yes to open the pull request.",
  },
  "lpm-full-tutorial": {
    heading: "One message, six agents, and the rest of lpm",
    blurb: "The full tutorial: start your services, start six Claude Code jobs from one message, compare the designs, review and ship, and carry on from your phone.",
  },
  "lpm-run-heavy-work-on": {
    heading: "Make Claude Code and Codex faster with your other computers",
    blurb: "A short video: connect another computer, see the time it saved today, follow or stop a command on it, and choose which computers help.",
  },
  "mac-storage-full": {
    heading: "Free up space from Xcode, Docker and node_modules",
    blurb: "A short video: see what your dev files take up, clear what comes back by itself, and have lpm do it every week.",
  },
  "claude-code-codex-video-reply": {
    heading: "Turn any Claude Code or Codex answer into a video",
    blurb: "A short video: click Video before you ask or under an answer, pick the quality and how deep it goes, then watch it in the chat and ask about any moment.",
  },
};

// The frame sits in the first viewport, so the observer fires on load. Waiting
// for an idle slot keeps the demo app's load off the critical path — the drawn
// placeholder is what the visitor sees while the page settles.
function useIdle() {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const request = window.requestIdleCallback;
    if (!request) {
      const timer = window.setTimeout(() => setIdle(true), 300);
      return () => window.clearTimeout(timer);
    }
    const handle = request(() => setIdle(true), { timeout: 1500 });
    return () => window.cancelIdleCallback?.(handle);
  }, []);
  return idle;
}

function DemoStage({
  tour: script,
  lesson,
  clip,
  firstScreen,
}: {
  tour: Tour;
  lesson: YouTubeLessonId;
  clip?: PhoneClip;
  firstScreen: boolean;
}) {
  // null until the media query is read on the client. While null, both shells
  // stay mounted and CSS picks the visible one, so the first paint matches the
  // server HTML at every width (hidden subtrees don't fetch their media); once
  // detection resolves, the losing subtree unmounts entirely.
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);
  const { ref, inView } = useInView<HTMLDivElement>("600px 0px");
  const idle = useIdle();
  const [tour, setTour] = useState<TourState>({ stage: 0, playing: false });
  const tourRef = useRef<TourHandle>(null);
  const alerts = useDemoAlerts();
  // The video a visitor picked over waiting for the demo.
  const [watching, setWatching] = useState(false);
  const runStep = useCallback((index: number) => {
    setWatching(false);
    tourRef.current?.run(index);
  }, []);
  // A fresh key remounts the demo at its first frame, tour and all — the only
  // reset that cannot leave a stray tab or a half-run cursor behind.
  const [demoRun, setDemoRun] = useState(0);
  const restart = useCallback(() => {
    setTour({ stage: 0, playing: false });
    setWatching(false);
    setDemoRun((n) => n + 1);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const steps = (
    <DemoSteps
      steps={script.steps}
      tour={tour}
      done={script.done}
      onRun={runStep}
      onRestart={restart}
      className={firstScreen ? "mt-4" : "mb-4"}
    />
  );

  return (
    <div ref={ref} className="demo-stage mx-auto max-w-(--demo-stage-w)">
      {isDesktop !== true && (
        <div className={isDesktop === null ? "md:hidden" : undefined}>
          <DesktopOnlyPrompt
            lesson={lesson}
            message="lpm is a desktop app with a multi-pane terminal workspace. Open this page on your computer to try the interactive demo."
            clip={clip}
            deferMedia={isDesktop === null}
            posterPriority={firstScreen}
          />
        </div>
      )}
      {isDesktop !== false && (
        <div className={isDesktop === null ? "hidden md:block" : undefined}>
          <a
            href="#demo-next"
            className="sr-only focus:not-sr-only focus:mb-3 focus:inline-block focus:rounded-full focus:bg-gray-900 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white dark:focus:bg-white dark:focus:text-gray-900"
          >
            Skip the interactive demo
          </a>
          {!firstScreen && steps}
          {isDesktop && inView && idle ? (
            <DemoFrame
              key={demoRun}
              height={DEMO_HEIGHT_DESKTOP}
              tour={script}
              tourRef={tourRef}
              onTour={setTour}
              onTurnEnd={alerts.onTurnEnd}
              placeholder={(load) => (
                <DemoSkeleton
                  load={load}
                  working={script.working}
                  status={
                    <DemoLoadStatus
                      load={load}
                      lesson={lesson}
                      onWatch={() => {
                        setWatching(true);
                        trackDemo("watch");
                      }}
                    />
                  }
                />
              )}
              cover={
                watching ? (
                  <div className="flex h-full items-center bg-[#1a1a1a]">
                    <YouTubeVideo
                      lesson={lesson}
                      autoPlay
                      className="w-full bg-[#1a1a1a]!"
                    />
                  </div>
                ) : undefined
              }
            />
          ) : (
            <div
              className={WINDOW_FRAME}
              style={{ height: DEMO_HEIGHT_DESKTOP }}
            >
              <DemoSkeleton
                load={NOT_LOADING}
                working={script.working}
                status={<DemoLoadStatus load={NOT_LOADING} />}
              />
            </div>
          )}
          {firstScreen && steps}
          {isDesktop && <DemoAlertsToggle alerts={alerts} />}
          <div id="demo-next" tabIndex={-1} className="outline-none" />
        </div>
      )}
    </div>
  );
}

// What a page's demo shows: the tour it walks through (see the tours defined
// in components/home/tour.ts, or build one with defineTour), the caption above
// it, and the lesson a phone plays in its place, or the short clip it loops
// there instead.
export type PageDemo = {
  tour?: Tour;
  heading?: string;
  // The desktop line beside the heading.
  blurb?: string;
  lesson?: YouTubeLessonId;
  clip?: PhoneClip;
};

// firstScreen is for a page whose demo follows its hero: the window comes
// straight after it, with the steps underneath and no heading of its own.
export function DemoSection({
  tour = HOME_TOUR,
  heading = "Claude Code and Codex at work, next to your dev servers",
  blurb = "Click a step to run it, or anything in the window. It all runs in your browser.",
  lesson = "lpm-in-3-minutes",
  clip,
  firstScreen = false,
}: PageDemo & { firstScreen?: boolean }) {
  const headingId = useId();
  return (
    <section
      id="demo"
      aria-labelledby={headingId}
      className="scroll-mt-20 pb-16 sm:pb-20"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <DemoCaption
          heading={heading}
          blurb={blurb}
          phoneHeading={clip?.heading ?? LESSON_CAPTION[lesson].heading}
          phoneBlurb={clip?.blurb ?? LESSON_CAPTION[lesson].blurb}
          headingId={headingId}
          phoneOnly={firstScreen}
        />
        <div data-nosnippet>
          <DemoStage
            tour={tour}
            lesson={lesson}
            clip={clip}
            firstScreen={firstScreen}
          />
        </div>
      </div>
    </section>
  );
}
