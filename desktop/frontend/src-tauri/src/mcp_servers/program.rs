// The program a server is started with, when it isn't on this computer. Only
// what's certain counts: a command lpm can't follow is never called missing.
use super::def::{Def, Transport};
use super::found::Found;
use super::places::Places;
use std::path::Path;

fn follows_path(command: &str) -> bool {
    command.contains('/') || (cfg!(windows) && command.contains('\\'))
}

/// A file started by its path, which Windows also finds without its extension.
fn is_program(path: &Path) -> bool {
    path.is_file()
        || (cfg!(windows)
            && ["exe", "cmd", "bat", "com"]
                .iter()
                .any(|ext| path.with_extension(ext).is_file()))
}

/// What `def` names that isn't here. Its own PATH, a variable or a folder of
/// its own to start in could each lead to a program this can't see.
fn missing_in(def: &Def, own_folder: bool, places: &Places) -> Option<String> {
    let command = def.command.trim();
    let unclear = command.is_empty()
        || command.starts_with('~')
        || command.contains(['$', '%'])
        || def.env.iter().any(|(k, _)| k.eq_ignore_ascii_case("PATH"));
    if def.transport != Transport::Stdio || unclear {
        return None;
    }
    if follows_path(command) {
        let path = Path::new(command);
        let full = match &places.root {
            _ if path.is_absolute() => path.to_path_buf(),
            Some(root) if !own_folder => root.join(path),
            _ => return None,
        };
        return (!is_program(&full)).then(|| command.to_string());
    }
    let program = command.split_whitespace().next()?;
    (!(places.has_program)(program, places.root.as_deref())).then(|| program.to_string())
}

/// The program none of the agents that have this server on would find.
pub fn missing(sources: &[&Found], places: &Places) -> Option<String> {
    let mut gone = None;
    for f in sources.iter().filter(|f| f.on) {
        let def = f.def.as_ref().ok()?;
        let program = missing_in(def, f.raw.get("cwd").is_some(), places)?;
        gone.get_or_insert(program);
    }
    gone
}
