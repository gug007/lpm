// The files each agent keeps its MCP servers in, for one project (or none):
// every Claude Code account's `.claude.json`, the project's `.mcp.json` and
// Claude settings, and Codex's own `config.toml` and the project's.
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub struct Places {
    /// Each Claude Code account lpm knows, by login id, with its `.claude.json`.
    pub claude_accounts: Vec<(String, PathBuf)>,
    /// The names given to accounts in Settings, by login id.
    pub account_names: HashMap<String, String>,
    /// Where Claude Code reads its user settings (`settings.json`).
    pub claude_config_dir: Option<PathBuf>,
    pub codex_home: Option<PathBuf>,
    /// The project's folder on this computer, None with no project open.
    pub root: Option<PathBuf>,
    /// The spellings an agent may have filed the project under in its own
    /// per-folder settings: as configured, with links resolved, and with
    /// forward slashes on Windows.
    pub keys: Vec<String>,
    /// Whether an agent started in a folder would find a program by its name.
    pub has_program: fn(&str, Option<&Path>) -> bool,
}

impl Places {
    /// What a message calls an account: its name in Settings, else its file.
    pub fn account_name(&self, id: &str) -> String {
        if let Some(name) = self.account_names.get(id).filter(|n| !n.trim().is_empty()) {
            return name.clone();
        }
        if id == crate::claude_dirs::MAIN_LOGIN {
            return crate::claude_dirs::MAIN_LOGIN_NAME.into();
        }
        self.claude_accounts
            .iter()
            .find(|(account, _)| account == id)
            .map(|(_, file)| shown(file))
            .unwrap_or_default()
    }

    pub fn mcp_json(&self) -> Option<PathBuf> {
        self.root.as_ref().map(|r| r.join(".mcp.json"))
    }

    pub fn claude_local_settings(&self) -> Option<PathBuf> {
        self.root
            .as_ref()
            .map(|r| r.join(".claude").join("settings.local.json"))
    }

    pub fn claude_settings(&self) -> Vec<PathBuf> {
        let mut out = Vec::new();
        if let Some(local) = self.claude_local_settings() {
            out.push(local);
        }
        if let Some(r) = &self.root {
            out.push(r.join(".claude").join("settings.json"));
        }
        if let Some(dir) = &self.claude_config_dir {
            out.push(dir.join("settings.json"));
        }
        out
    }

    pub fn codex_user(&self) -> Option<PathBuf> {
        self.codex_home.as_ref().map(|h| h.join("config.toml"))
    }

    pub fn codex_project(&self) -> Option<PathBuf> {
        self.root
            .as_ref()
            .map(|r| r.join(".codex").join("config.toml"))
    }

    /// The key a new per-folder entry is filed under: the resolved path, the
    /// one the agent sees as its working folder.
    pub fn new_key(&self) -> Option<&str> {
        self.keys.last().map(String::as_str)
    }
}

pub fn keys_of(root: &Path) -> Vec<String> {
    let mut keys = crate::agent_sessions::root_spellings(&root.to_string_lossy());
    if cfg!(windows) {
        let slashed: Vec<String> = keys.iter().map(|k| k.replace('\\', "/")).collect();
        keys.extend(slashed);
    }
    let mut seen = Vec::new();
    keys.retain(|k| {
        let new = !seen.contains(k);
        seen.push(k.clone());
        new
    });
    keys
}

/// The Claude Code accounts on this computer: the main login, each one added
/// in Settings, and the folder `CLAUDE_CONFIG_DIR` points the login shell at.
/// Only files that exist, except the main login's when none does.
fn claude_accounts() -> Vec<(String, PathBuf)> {
    let mut out: Vec<(String, PathBuf)> = Vec::new();
    let mut add = |id: String, file: PathBuf| {
        if !out.iter().any(|(_, f)| f == &file) {
            out.push((id, file));
        }
    };
    for id in crate::agent_limits_login::login_ids() {
        add(
            id.clone(),
            crate::claude_pool_members::claude_json_path(&id),
        );
    }
    if let Some(dir) = crate::agentdirs::claude_config_dir() {
        add("shell".into(), dir.join(".claude.json"));
    }
    let main = out.first().cloned();
    out.retain(|(_, f)| f.exists());
    if out.is_empty() {
        out.extend(main);
    }
    out
}

pub fn for_root(root: Option<PathBuf>) -> Places {
    let keys = root.as_deref().map(keys_of).unwrap_or_default();
    Places {
        claude_accounts: claude_accounts(),
        account_names: crate::remote_claude::labels(),
        claude_config_dir: crate::agentdirs::claude_config_dir()
            .map(Path::to_path_buf)
            .or_else(|| dirs::home_dir().map(|h| h.join(".claude"))),
        codex_home: crate::agentdirs::codex_home().map(Path::to_path_buf),
        root,
        keys,
        has_program: crate::startcheck::has_program,
    }
}

/// `~/…` for a file in the home folder, as a message names it.
pub fn shown(path: &Path) -> String {
    let text = path.to_string_lossy().into_owned();
    match dirs::home_dir() {
        Some(home) => {
            let home = home.to_string_lossy().into_owned();
            match text.strip_prefix(&home) {
                Some(rest) if !home.is_empty() => format!("~{rest}"),
                _ => text,
            }
        }
        None => text,
    }
}
