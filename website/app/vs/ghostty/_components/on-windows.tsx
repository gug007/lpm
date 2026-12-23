import { SectionHeader } from "@/components/section-header";

const OPTIONS = [
  {
    name: "Windows Terminal",
    href: "https://github.com/microsoft/terminal",
    body: "Comes with Windows 11. The closest thing to Ghostty's idea of sensible defaults, with tabs and panes.",
  },
  {
    name: "WezTerm",
    href: "https://wezterm.org/",
    body: "The one to choose if you want one config file for Windows, Mac and Linux.",
  },
  {
    name: "Alacritty",
    href: "https://github.com/alacritty/alacritty",
    body: "Small and quick, and as plain as it gets. Panes are up to tmux or your window manager.",
  },
  {
    name: "lpm",
    body: "Choose it for the work around the terminal: servers, copies of a project, and agents. Shells open in Git Bash, and projects inside WSL run there.",
  },
];

export default function OnWindows() {
  return (
    <section id="windows" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-4xl px-6">
        <SectionHeader
          eyebrow="Ghostty on Windows"
          title="What to use until it arrives"
          description="Ghostty's own feature list says a Windows version is planned. These run there today, and all four are free and open source."
          className="mb-10"
        />
        <ul className="grid gap-4 sm:grid-cols-2">
          {OPTIONS.map(({ name, href, body }) => (
            <li
              key={name}
              className="rounded-2xl border border-gray-200 p-6 dark:border-gray-800"
            >
              <h3 className="font-semibold text-gray-900 dark:text-gray-100">
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline-offset-4 hover:underline"
                  >
                    {name}
                  </a>
                ) : (
                  name
                )}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {body}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
