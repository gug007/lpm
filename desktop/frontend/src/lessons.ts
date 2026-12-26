import type { SocialNetwork } from "./socialPost";

export interface Lesson {
  id: string;
  title: string;
  published: string;
}

// Every video in the playlist, newest first, as the Send feedback window
// lists them. The lesson-publish skill prints the entry to add at the top.
export const LESSONS: readonly Lesson[] = [
  {
    id: "cMpDHIUvYr0",
    title: "Claude Code and Codex Reply with a Video Instead of Text",
    published: "2026-12-26",
  },
  {
    id: "xW-XbPxwmZY",
    title: "Mac Storage Full? Free Up Space from Xcode, Docker & node_modules",
    published: "2026-12-26",
  },
  {
    id: "wBPfwVvk14Y",
    title: "Make Claude Code and Codex Faster with Your Other Computers",
    published: "2026-12-25",
  },
  {
    id: "DN3ofCAi9uk",
    title: "lpm Tutorial in 8 Minutes: Run Claude Code and Codex in Parallel",
    published: "2026-12-20",
  },
  {
    id: "zQoeNveyx-Q",
    title: "Found a Bug in lpm? Let Your Agent Fix It",
    published: "2026-12-19",
  },
  {
    id: "TfRiVOWrGQo",
    title: "Let Claude Code and Codex Use Multiple Computers for Heavy Builds and Tests",
    published: "2026-12-16",
  },
  {
    id: "5ywd3YtNf8A",
    title: "A Kanban Board for Your AI Coding Agents (Claude Code, Codex) | lpm",
    published: "2026-12-13",
  },
  {
    id: "eSthfTnolZg",
    title: "See All Your AI Coding Agents at Once (Claude Code, Codex & More)",
    published: "2026-12-10",
  },
  {
    id: "voJdyeR5G9k",
    title: "Let Claude Code and Codex Log In to Websites Without Seeing Your Password",
    published: "2026-12-09",
  },
  {
    id: "kPiPnZyB7J0",
    title: "See the Cost and Tokens of Every Claude Code and Codex Answer in lpm",
    published: "2026-12-09",
  },
  {
    id: "THBbxadALVQ",
    title: "Ask Claude in the lpm Terminal, Get a Video Back",
    published: "2026-12-09",
  },
  {
    id: "Pzxf6uRMTrc",
    title: "Answer Claude Code or Codex from your Apple Watch",
    published: "2026-12-08",
  },
  {
    id: "eJyedRCZsWs",
    title: "Quiet a Noisy Project in lpm: Per-Project Notifications, Timed Mutes and Custom Sounds",
    published: "2026-12-06",
  },
  {
    id: "udCe4e3vP3k",
    title: "Read Aloud in lpm: Hear Claude Code's Answers in the Chat",
    published: "2026-12-04",
  },
  {
    id: "oTP6osD_7K4",
    title: "Chat Mode in lpm: Read Claude Code and Codex as a Conversation",
    published: "2026-12-03",
  },
  {
    id: "Iwvyw-PbeRI",
    title: "Project About in lpm: Keep Each Copy's Ticket and Links in the Sidebar",
    published: "2026-12-02",
  },
  {
    id: "-NWRB1Qi5Ro",
    title: "To-dos in lpm: Save Work for Later, Then Hand It to Claude Code or Codex",
    published: "2026-12-02",
  },
  {
    id: "ArWuXIQ_ddU",
    title: "How to Use 2 Claude Code Accounts with Chrome in lpm",
    published: "2026-11-29",
  },
  {
    id: "EOjNrue4WD8",
    title: "Talk in lpm: Put an Agent to Work With One Sentence",
    published: "2026-11-28",
  },
  {
    id: "4wywPQufylo",
    title: "Customize Project Rows in lpm: Branch, PR and Changes at a Glance",
    published: "2026-11-22",
  },
  {
    id: "BSkOBv56AcI",
    title: "Mini Apps in lpm: Your Own Dashboards, One Click Away",
    published: "2026-11-21",
  },
  {
    id: "wchpqSE2PRg",
    title: "Generate Images in Claude Code and Codex with Nano Banana",
    published: "2026-11-20",
  },
  {
    id: "JRf26eXi_ik",
    title: "Any AI Coding Agent Can Answer with a Video: lpm's Video Request Mode",
    published: "2026-11-20",
  },
  {
    id: "aJLIUPsDN1c",
    title: "How to Archive Projects in lpm (and Free Up Disk Space)",
    published: "2026-11-18",
  },
  {
    id: "5VWI8ln_zAQ",
    title: "6 Action Button Ideas for lpm: Live Charts on Your Buttons",
    published: "2026-11-06",
  },
  {
    id: "MI_GqFpr6ms",
    title: "How to Organize Claude Code and Codex Skills in Folders",
    published: "2026-11-05",
  },
  {
    id: "GY0USUZz2ZM",
    title: "Manage Claude Code and Codex Skills in One Place",
    published: "2026-11-04",
  },
  {
    id: "52ZBcHKb9AA",
    title: "Let Claude Code or Codex Run Commands and Copy Files on Your Other Mac or Server",
    published: "2026-11-04",
  },
  {
    id: "W0bAReCOh1Y",
    title: "Switch Claude Code Account Mid-Session Without Losing Your Conversation",
    published: "2026-11-02",
  },
  {
    id: "a24mYAVAZQU",
    title: "Stop Your Mac Sleeping While Coding Agents Run",
    published: "2026-11-02",
  },
  {
    id: "Kyrp0XHf_70",
    title: "Run Commands From Claude Code & Codex Output in One Click — No More Copy-Paste",
    published: "2026-10-30",
  },
  {
    id: "NREK5dZTpj4",
    title: "Automations That Ask You First: Answer and the Agent Keeps Going",
    published: "2026-10-30",
  },
  {
    id: "uiOIrquoGwg",
    title: "Run Claude Code & Codex on a Server — Keep Agents Running When You Close Your Laptop",
    published: "2026-10-30",
  },
  {
    id: "C2VwywMpLK8",
    title: "Run Claude Code and Codex on a Remote Server from Your Mac",
    published: "2026-10-30",
  },
  {
    id: "pxhm-rVTcF8",
    title: "Share Your Claude Code Terminal with Anyone, Right in Their Browser",
    published: "2026-10-30",
  },
  {
    id: "PFqMprk44cs",
    title: "Dynamic Action Labels in lpm: Buttons That Show Live Info",
    published: "2026-10-30",
  },
  {
    id: "qH5J5hdOqYw",
    title: "Auto Git Pull in lpm: The Complete Guide",
    published: "2026-10-30",
  },
  {
    id: "0sH6QHobYbo",
    title: "Run Any AI Coding Agent in lpm: Claude Code, Codex, Cursor and More",
    published: "2026-10-30",
  },
  {
    id: "2Ov4_0Hu1jQ",
    title: "Create an Automation",
    published: "2026-10-30",
  },
  {
    id: "5r3Rx55xgtk",
    title: "Switch Claude Code Accounts Automatically Before You Hit a Limit",
    published: "2026-10-30",
  },
  {
    id: "6tiTDB6XynM",
    title: "Run Claude Code from Your iPhone: Connect lpm Link to Your Mac with Built-in Tailscale",
    published: "2026-10-30",
  },
  {
    id: "7JkFgwb8R2s",
    title: "Let Claude Code Start Its Own Parallel Claude Codes with the lpm CLI",
    published: "2026-10-30",
  },
  {
    id: "4eY0Jik3J8w",
    title: "Claude Code Effort Levels Explained: Low vs Max vs Ultracode on Opus 5.5",
    published: "2026-10-30",
  },
  {
    id: "a5VXnVppGp4",
    title: "Use Claude Code and Codex Together: Claude Writes, Codex Reviews",
    published: "2026-10-30",
  },
  {
    id: "Owx2b6s5QDU",
    title: "Claude Code Notifications When Done: Sounds and Badges for Codex Too",
    published: "2026-10-30",
  },
  {
    id: "_F_JhurA2vw",
    title: "Claude Code Resume Session: Find Any Past Conversation (Codex Too)",
    published: "2026-10-30",
  },
  {
    id: "3kr1qX1dZTo",
    title: "Claude Code Auto Resume After Limit Reset (Works for Codex Too)",
    published: "2026-10-30",
  },
  {
    id: "exMMrKMddHY",
    title: "Turn Your Best Claude Code Prompt Into a Button: Saved Prompts, Questions and Shortcuts",
    published: "2026-10-30",
  },
  {
    id: "NaX3C4ZYu50",
    title: "Port 3000 Already in Use? See Who Holds It and Free It in One Click",
    published: "2026-10-30",
  },
  {
    id: "mbOih5HiU7w",
    title: "Action Zones in lpm: Stack Your Buttons in Rows and Layers",
    published: "2026-10-30",
  },
  {
    id: "052osNYl05U",
    title: "Review Code Changes in the lpm Terminal",
    published: "2026-10-30",
  },
  {
    id: "TosPjfynD5o",
    title: "Use Multiple Claude Code Accounts on One Mac",
    published: "2026-10-30",
  },
  {
    id: "n_YupNvB0iM",
    title: "Claude Code Statusline: Show Usage Limits and Context Left in lpm",
    published: "2026-10-30",
  },
  {
    id: "DjqD9-ZWjXs",
    title: "Codex Statusline: Show Usage Limits and Context Left in lpm",
    published: "2026-10-30",
  },
  {
    id: "dAR_ztnB3pU",
    title: "Claude Code + Codex Usage Monitor: Will You Run Out Before the Reset?",
    published: "2026-10-30",
  },
  {
    id: "EPKvt3N4mq0",
    title: "Git Worktree Alternative: Duplicate Your Project with .env, node_modules and Uncommitted Work",
    published: "2026-10-30",
  },
  {
    id: "CeCJYMt6c_c",
    title: "lpm Prompt Box Tour: @-Files, Voice, AI Rewrites, Drafts, History, Fork Sessions, Model Picker",
    published: "2026-10-30",
  },
  {
    id: "CIg-rOI1rR4",
    title: "Run Agents in Parallel in lpm: Duplicate Your Project into Two, Three, or More Copies",
    published: "2026-10-30",
  },
  {
    id: "vxMuocYi-OE",
    title: "Switch Between Profiles in lpm: Run Only the Services You Need",
    published: "2026-10-30",
  },
  {
    id: "N2aFWV_dYqI",
    title: "Add an Action in lpm: Turn Any Command Into a One-Click Button",
    published: "2026-10-30",
  },
  {
    id: "IBuykjB50pQ",
    title: "Edit and Add Services in lpm",
    published: "2026-10-30",
  },
  {
    id: "-QsKc192DJ4",
    title: "Start and Stop Your Dev Server in lpm: No Config, Just Click Start",
    published: "2026-10-30",
  },
  {
    id: "AWd3UbKqCSI",
    title: "Add Your First Project in lpm: Pick a Local Folder or Clone a Git Repository",
    published: "2026-10-30",
  },
  {
    id: "hM9ArXSLITo",
    title: "lpm in 3 Minutes: Dev Servers, Claude Code and Codex in One Window",
    published: "2026-10-28",
  },
  {
    id: "S0NgdCHmof8",
    title: "Sync Ignored Files in lpm: Keep Your .env the Same on Every Computer",
    published: "2026-10-27",
  },
];

export const MAKER_X_URL = "https://x.com/gurgenabagyan";
export const MAKER_LINKEDIN_URL = "https://www.linkedin.com/in/gug007/";

/** Where lpm's news is posted. */
export const MAKER_NETWORKS: { network: SocialNetwork; name: string; url: string }[] = [
  { network: "x", name: "X", url: MAKER_X_URL },
  { network: "linkedin", name: "LinkedIn", url: MAKER_LINKEDIN_URL },
];

export const lessonUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export const lessonThumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

/** "Oct 21". Read as a calendar day so the viewer's time zone can't move it. */
export function lessonDate(published: string): string {
  const [year, month, day] = published.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
