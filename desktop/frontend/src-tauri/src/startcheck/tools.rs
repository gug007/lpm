//! Programs a command names that aren't on this machine. Only well-known ones
//! are looked for: any other word may be an alias, a function or a script the
//! user's shell knows and lpm doesn't.
use super::command::{env_changed, Step};
use std::path::Path;

pub(super) struct Tool {
    pub name: &'static str,
    /// What the user would look for to get it.
    pub label: &'static str,
    /// What Homebrew calls it, where that's the usual way to get it.
    pub brew: &'static str,
}

const fn tool(name: &'static str, label: &'static str, brew: &'static str) -> Tool {
    Tool { name, label, brew }
}

const TOOLS: &[Tool] = &[
    tool("node", "Node.js", "node"),
    tool("npm", "Node.js", "node"),
    tool("npx", "Node.js", "node"),
    tool("pnpm", "pnpm", "pnpm"),
    tool("yarn", "Yarn", "yarn"),
    tool("bun", "Bun", "oven-sh/bun/bun"),
    tool("bunx", "Bun", "oven-sh/bun/bun"),
    tool("deno", "Deno", "deno"),
    tool("docker", "Docker", ""),
    tool("docker-compose", "Docker Compose", "docker-compose"),
    tool("python3", "Python 3", "python"),
    tool("uv", "uv", "uv"),
    tool("poetry", "Poetry", "poetry"),
    tool("pipenv", "Pipenv", "pipenv"),
    tool("bundle", "Bundler", ""),
    tool("php", "PHP", "php"),
    tool("composer", "Composer", "composer"),
    tool("go", "Go", "go"),
    tool("cargo", "Rust", ""),
    tool("mix", "Elixir", "elixir"),
    tool("dotnet", ".NET", ""),
    tool("gradle", "Gradle", "gradle"),
    tool("mvn", "Maven", "maven"),
    tool("just", "just", "just"),
    tool("hivemind", "Hivemind", "hivemind"),
    tool("overmind", "Overmind", "overmind"),
    tool("foreman", "Foreman", ""),
    tool("mprocs", "mprocs", "mprocs"),
    tool("caddy", "Caddy", "caddy"),
    tool("ngrok", "ngrok", ""),
    tool("stripe", "the Stripe CLI", "stripe/stripe-cli/stripe"),
    tool("supabase", "the Supabase CLI", "supabase/tap/supabase"),
    tool("redis-server", "Redis", "redis"),
];

/// Files that hand a folder its own programs once a shell steps into it.
const OWN_TOOLS: &[&str] = &[
    ".tool-versions",
    "mise.toml",
    ".mise.toml",
    "mise/config.toml",
    ".mise/config.toml",
    ".config/mise.toml",
    ".config/mise/config.toml",
    ".envrc",
    "devbox.json",
    "flake.nix",
    "shell.nix",
    "devenv.nix",
    ".sdkmanrc",
    "pkgx.yaml",
    ".hermit",
    "bin/hermit",
];

const SHIMS: &[&str] = &[
    ".asdf/shims",
    ".local/share/mise/shims",
    ".local/share/rtx/shims",
    ".rbenv/shims",
    ".pyenv/shims",
    ".nodenv/shims",
    ".volta/bin",
    ".nix-profile/bin",
    ".local/share/pnpm",
    ".deno/bin",
    ".bun/bin",
    ".cargo/bin",
    ".rd/bin",
    ".orbstack/bin",
    ".docker/bin",
];

/// The tool the command at `at` needs and this machine doesn't have.
pub(super) fn missing(
    steps: &[Step],
    at: usize,
    has: &dyn Fn(&str) -> bool,
) -> Option<&'static Tool> {
    let step = &steps[at];
    if step.by_path() || env_changed(steps, at) {
        return None;
    }
    let tool = TOOLS.iter().find(|t| t.name == step.program)?;
    (!brings_own(&step.dir) && !has(tool.name)).then_some(tool)
}

fn brings_own(folder: &Path) -> bool {
    std::iter::once(folder.to_path_buf())
        .chain(super::folders_above(folder))
        .any(|dir| OWN_TOOLS.iter().any(|file| dir.join(file).exists()))
}

/// Whether a shell in `folder` would find `program`, as far as anyone can tell
/// without asking one.
pub(crate) fn has_program(program: &str, folder: Option<&Path>) -> bool {
    folder.is_some_and(brings_own) || here(program)
}

/// Whether `program` is here, as far as anyone can tell without asking a shell.
/// Yes when the user's own PATH couldn't be read: nothing is called missing on
/// a guess.
pub(super) fn here(program: &str) -> bool {
    !crate::sys::login_path_known()
        || crate::sys::which(program)
        || dirs::home_dir().is_some_and(|home| {
            SHIMS
                .iter()
                .any(|shims| home.join(shims).join(program).exists())
        })
}

pub(super) fn brew_here() -> bool {
    cfg!(target_os = "macos") && crate::sys::which("brew")
}
