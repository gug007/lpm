export const FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: "How do I check how much Claude Code usage I have left?",
    answer:
      "Run /usage in Claude Code. On a Claude plan it shows how much of your 5-hour and weekly limits you've used, with reset times and a breakdown of what used them; with an API key it shows the session's tokens and cost instead. claude.ai shows the same bars under Settings > Usage. /status shows your version, model and account, not usage. On Pro, Max and Ultra you can also put the percentages in your statusline, and lpm shows them as live meters with a pace verdict, next to your token totals by project.",
  },
  {
    question: "Can I check my Claude usage on the free plan?",
    answer:
      "Yes, on claude.ai under Settings > Usage. The free plan has a five-hour session limit and a weekly limit, and that page shows them as bars with the time left, not as tokens. The free plan doesn't include Claude Code, so there's no /usage: Claude Code needs a Pro, Max, Ultra, Team, Enterprise or Console account. Once you use it, /usage shows your plan bars and lpm's Stats view counts the tokens each session used.",
  },
  {
    question:
      "What's the difference between /usage, /cost and /stats in Claude Code?",
    answer:
      "There isn't one anymore. Since Claude Code 2.1.118, /cost and /stats are aliases of /usage. /stats opens the same screen on its Stats tab, where r switches between Last 7 days, Last 30 days and All time. The dollar figure is an estimate at list prices, and on a subscription it isn't what you're billed.",
  },
  {
    question: "How do I check my Codex usage and rate limits?",
    answer:
      "In Codex CLI, run /status. It lists the limits your plan reports, usually a 5-hour and a weekly window, as percent left with reset times. /statusline pins limit items to the footer, and /usage shows daily, weekly or cumulative token activity when you're signed in with ChatGPT. On the web, open chatgpt.com/codex/settings/usage. lpm reads Codex limits with no setup and shows them as percent used, beside Claude's.",
  },
  {
    question: "How does the Claude Code 5-hour limit work?",
    answer:
      "On a Claude plan, usage counts against a session window that starts with your first message and resets in full five hours later, plus a weekly limit across all models. Verified Ultra accounts have only the weekly limit. Both are shared with claude.ai, Claude Desktop and the IDE extensions, and Anthropic doesn't publish a token number for either. An API-key login has no plan windows: you pay per token, and lpm's Claude card says there are no limits to show.",
  },
  {
    question: "How many tokens do you get on Claude Pro, Max or Ultra?",
    answer:
      "Anthropic doesn't publish a token number for any plan. It describes them as multiples of Pro: Max gives five times Pro's usage every five hours and every week, and Ultra, formerly Max 20x, gives ten times Pro's weekly usage. How far that goes depends on the model, the effort level and how much of each request is read from cache. To see what you actually used, run /usage in Claude Code for the percentages, or open lpm's Stats view for token totals by project and session.",
  },
  {
    question: "What is the token limit in Claude and Claude Code?",
    answer:
      "There are two. The context window is how much one conversation can hold: Claude Code's current models run with a 1 million token window by default, and /context shows how full it is. The usage limits are how much you can use over time, set as a 5-hour session and a weekly allowance rather than a token number; /usage shows them as percentages. For a running count, Claude Code shows the current turn's output tokens beside the spinner, and lpm can show the tokens and cost under every Claude Code and Codex answer.",
  },
  {
    question: "How do I get a Claude Code token usage report?",
    answer:
      "Run /stats in Claude Code: it opens the Stats tab of /usage, where r switches between Last 7 days, Last 30 days and All time. For a report split by project, lpm's Stats view totals the input, cached, output and reasoning tokens of every Claude Code and Codex session on this computer, with an estimated cost. If you need JSON to script against, ccusage exports it from the same session files.",
  },
  {
    question: "How many tokens does Claude Code use per day?",
    answer:
      "It depends on how you work, and Anthropic sets no daily limit: plans have 5-hour and weekly limits instead. To see your own number, lpm's Stats chart shows Claude Code and Codex tokens per day with a dashed line at your average, and hovering a day shows its estimated cost. ccusage daily prints daily totals in the terminal. Most of a big total is usually cache reads, which count as input but cost far less than new input.",
  },
  {
    question: "How do I track token spend per task across Claude Code and Codex?",
    answer:
      "Per answer, in lpm: switch a Claude Code or Codex tab to Chat, click the three dots under a reply, choose Customize footer and turn on Tokens and Cost. Every answer then shows its tokens and estimated cost, and hovering splits them into tokens written, read new and read from cache. Per session and per project, lpm's Stats view adds up both tools. Inside Claude Code, /usage shows the current session's tokens and cost by model, and /clear starts that count over for the next task.",
  },
  {
    question: "How do I see Codex token usage by model?",
    answer:
      "Codex's /status shows the session's model and token usage, and /usage shows your account's daily, weekly or cumulative token activity. For totals split by model, ccusage's Codex reports, such as ccusage codex daily, break each day down by model from the session files on your computer; its Codex support is still in beta. In lpm's Stats view, each recent Claude Code and Codex session shows its model, and opening it shows its input, cached, output and reasoning tokens; the cost estimate is priced per model.",
  },
  {
    question: "Can I see token usage in the Claude desktop app?",
    answer:
      "Claude Desktop and claude.ai show plan usage under Settings > Usage as bars with reset times, not a token count. Token totals exist for Claude Code, because it writes them to session files on your computer: /usage reads them inside Claude Code, and lpm's Stats view adds them up by project.",
  },
  {
    question: "When does the Claude Code weekly limit reset?",
    answer:
      "At a fixed day and time each week that Anthropic assigns to your account, not seven days after you start. /usage and claude.ai Settings > Usage show the next reset. In lpm, the Weekly meter shows it as a countdown and a date, such as “resets in 3d 19h · Sep 27, 4:30 PM”, and the sidebar meter shows the weekly window by default.",
  },
  {
    question: "Does Claude Code share usage limits with claude.ai?",
    answer:
      "Yes. Claude Code, claude.ai, Claude Desktop and the IDE extensions draw on one plan allowance. lpm's 5-hour and weekly meters include your claude.ai use too, because the percentages come from Claude Code itself. A separate Fable weekly limit, if your plan has one, shows in /usage and claude.ai Settings > Usage, not in lpm. Its Stats view counts only the Claude Code and Codex sessions on this computer, so claude.ai chats use up your limit without appearing in Stats.",
  },
  {
    question: "How do I get more Claude usage after hitting the limit?",
    answer:
      "On Pro, Max and Ultra, turn on usage credits under Settings > Usage on claude.ai, or run /usage-credits in Claude Code to open that page. Your work then continues at standard API rates, up to any monthly spend limit you set. You can also upgrade, and the new plan's limits apply right away, use a limit reset if you have one, or sign in with a Console account and pay per token. Team and Enterprise members without billing access can send their admin a request with /usage-credits.",
  },
  {
    question: "What can I do when I hit my Claude Code or Codex usage limit?",
    answer:
      "Wait for the reset, use a free reset if you have one, or pay to keep going. Claude Code 2.1.234 and later can wait in the open session and continue the interrupted task after the reset, and /rate-limit-options lists the other choices. Anthropic occasionally gives eligible plans a free limit reset, used from Settings > Usage on claude.ai or in Claude Desktop, and paid plans can turn on usage credits or upgrade. When Codex hits a limit, its usage dashboard shows when it resets; you can redeem an earned reset from /usage if you have one, Plus and Pro can use credits, or you can switch to an API key. In lpm, press ⌥↵ (Alt+Enter on Windows and Linux) and choose Limit resets: your next prompt goes out 30 seconds after the window resets, once the agent is idle, in a local Claude Code or Codex terminal.",
  },
  {
    question: "How much does Claude Code cost, and is lpm's estimate my bill?",
    answer:
      "Claude Code comes with Claude's Pro, Max and Ultra plans, which cost $20, $100 and $200 a month in the US as of December 2026, and with Team and Enterprise plans; with an API key you pay per token instead. lpm's figure is not a bill. It's what your tokens would cost at the API list prices built into lpm for each model, with cache reads and writes priced separately, so it can lag behind price changes, and Codex prices are approximate. On a subscription, treat it as a yardstick for how heavy your usage is.",
  },
  {
    question: "Can I see Claude Code token usage by project?",
    answer:
      "Yes. lpm's Stats view matches the Claude Code and Codex sessions on this computer to the lpm project whose folder it ran in, including sessions started from another terminal or editor and ones from before you installed lpm. Copies and worktrees you make in lpm are projects of their own, so their tokens are counted separately; when project folders nest, the deepest one gets the session. Sort projects by tokens, sessions or name, and open a recent session to see its input, cached, output and reasoning tokens. SSH projects and projects on other computers or Linux servers aren't counted.",
  },
  {
    question: "What do too fast, on pace and will last mean?",
    answer:
      "lpm divides the share of a window you've used by the share of time that has passed. Above 1.15 reads “too fast”, below 0.85 reads “will last”, and anything between is “on pace”; in the first 5% of a window there's no pace verdict, only “limit reached” at 100%. When it reads too fast and the current rate would use up the window before it resets, the meter adds an estimate such as “runs out in ~1h 4m, before reset”.",
  },
  {
    question: "Why is Claude Code using so many tokens?",
    answer:
      "Mostly because every request carries the whole conversation. Claude Code re-reads that history from the prompt cache on each turn, so a long session adds up quickly even when your messages are short. Cache reads are priced far below fresh input, which is why a huge total can come with a modest cost estimate. lpm's Input tile shows how much came from cache, and starting a fresh session with /clear when you switch tasks keeps it down.",
  },
  {
    question: "Why don't I see my Claude limits in lpm?",
    answer:
      "Open Usage and press Enable on the Claude card. lpm then wraps the statusline in ~/.claude/settings.json and keeps your existing one running inside it. Limits arrive once a Claude Code session in an lpm terminal gets a reply, and only for Pro, Max and Ultra logins: Claude Code leaves plan windows out of the statusline data for API-key logins and Team or Enterprise seats, though Stats still counts their tokens. Turning it off restores your previous statusline exactly.",
  },
  {
    question: "Is lpm an alternative to ccusage or CodexBar?",
    answer:
      "It covers similar ground in a different way. ccusage is a command-line report for many agent CLIs, with JSON export and 5-hour blocks estimated from logs. CodexBar is a menu-bar app that fetches limits for many providers through their accounts or browser cookies, even with no CLI running. lpm is the desktop app you run Claude Code and Codex in: it shows the limits the two CLIs report, judges pace, splits tokens by project, and can send a prompt when a limit resets. All three are free and open source.",
  },
  {
    question: "Does lpm send my prompts or usage anywhere?",
    answer:
      "No. Stats reads only the usage fields in Claude Code and Codex session files, not prompts or responses, and the limit meters use what the two CLIs report while they run. lpm doesn't contact Anthropic or OpenAI for these numbers and needs no account. If you pair the lpm Link phone app, it gets the same numbers straight from your computer over your network or tailnet, with no cloud relay.",
  },
  {
    question: "Why doesn't All time go further back?",
    answer:
      "lpm can only count the session files still on disk, and Claude Code deletes them after 30 days by default. To keep more history, set cleanupPeriodDays in ~/.claude/settings.json to a larger number, such as 365. Codex keeps its session files, but lpm reads only ~/.codex/sessions, so archived sessions and sessions under a custom CODEX_HOME aren't counted.",
  },
];
