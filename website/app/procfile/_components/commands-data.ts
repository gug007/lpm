export type CommandRow = {
  from: string;
  // null where lpm has nothing that does it.
  to: string | null;
  note?: string;
};

export type ToolCommands = {
  id: "foreman" | "overmind" | "pm2";
  name: string;
  intro: string;
  rows: CommandRow[];
  keep: string;
};

export const TOOL_COMMANDS: ToolCommands[] = [
  {
    id: "foreman",
    name: "Foreman",
    intro:
      "Foreman runs every line in one terminal and merges their output into one stream. When one process exits, it stops the rest.",
    rows: [
      {
        from: "foreman start",
        to: "lpm start",
        note: "Or press Start in the app.",
      },
      {
        from: "bin/dev",
        to: "lpm start",
        note: "Rails' bin/dev runs Foreman with Procfile.dev.",
      },
      {
        from: "foreman start web",
        to: "lpm service web start",
        note: "Starts web and whatever it depends on.",
      },
      {
        from: "foreman start -m all=1,worker=0",
        to: "lpm start --profile no-worker",
        note: "Save the subset once as a profile, then start it by name.",
      },
      {
        from: "foreman run rake db:migrate",
        to: 'lpm run --command "rake db:migrate"',
        note: "Runs in a new terminal tab in the project.",
      },
      { from: "Ctrl-C", to: "lpm stop" },
      { from: "foreman export systemd", to: null },
    ],
    keep: "Keep Foreman if your deploy uses foreman export, or if one merged stream in one terminal is all you want.",
  },
  {
    id: "overmind",
    name: "Overmind",
    intro:
      "Overmind runs each line in a tmux window, so you can restart one process or attach to it. tmux has to be installed first.",
    rows: [
      {
        from: "overmind start",
        to: "lpm start",
        note: "Or press Start in the app.",
      },
      {
        from: "overmind start -l web,worker",
        to: "lpm start --profile api",
        note: "Save the subset once as a profile, then start it by name.",
      },
      { from: "overmind restart web", to: "lpm service web restart" },
      { from: "overmind stop worker", to: "lpm service worker stop" },
      {
        from: "overmind connect web",
        to: "lpm logs web -n 500",
        note: "Or open web's tab. Both only read: lpm can't type into a running process.",
      },
      {
        from: "overmind run yarn install",
        to: 'lpm run --command "yarn install"',
        note: "Runs in a new terminal tab in the project.",
      },
      {
        from: "overmind start -D",
        to: "lpm start",
        note: "Services already run in the background, and stay up when you quit lpm.",
      },
      { from: "overmind quit", to: "lpm stop" },
      {
        from: "overmind start -r web",
        to: "restart: on-crash",
        note: "A line in web's config, or the Start again if it crashes switch. After an error lpm tries five times, while it's open.",
      },
      { from: "overmind start -m web=2", to: null },
    ],
    keep: "Keep Overmind if you type into running processes (a pry or byebug session), scale with -m, or work on *BSD or ARM Linux.",
  },
  {
    id: "pm2",
    name: "PM2",
    intro:
      "PM2 doesn't use a Procfile. It keeps Node apps and other processes alive, mostly in production, and many people run it locally for the background processes.",
    rows: [
      {
        from: "pm2 start ecosystem.config.js",
        to: "lpm start",
        note: "lpm doesn't read the ecosystem file. It lists the dev commands it finds in the folder, and you add the rest.",
      },
      { from: "pm2 start … --only web", to: "lpm service web start" },
      {
        from: "pm2 list",
        to: "lpm list",
        note: "Every project, with how many of its services are up.",
      },
      { from: "pm2 logs web --lines 200", to: "lpm logs web --lines 200" },
      { from: "pm2 restart web", to: "lpm service web restart" },
      { from: "pm2 stop all", to: "lpm stop" },
      { from: "pm2 monit", to: null },
      { from: "pm2 startup && pm2 save", to: null },
      { from: "pm2 start app.js -i max", to: null },
    ],
    keep: "Keep PM2 for anything that has to stay up by itself: start at boot, cluster mode, log files, and restarts with no app open. lpm brings a crashed service back only while lpm is open. Plenty of people run PM2 on the server and lpm on their own computer.",
  },
];
