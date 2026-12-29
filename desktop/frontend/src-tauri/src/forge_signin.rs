// Whether this computer can ask GitHub or GitLab about their CI, pull requests
// and issues, for an automation one of those starts: their CLI does the asking,
// so it has to be here and signed in.
use std::process::Stdio;

use crate::pull_request::GH_QUIET;
use crate::pull_request_list::{signed_out, PullsProblem};

const GITLAB: &str = "gitlab";

/// What keeps `kind`'s CLI from asking here; none when nothing does, or when
/// that can't be told, as while offline. Asked fresh each time: the user may
/// have just installed it or signed in.
#[tauri::command(async)]
pub fn forge_problem(kind: String, host: String) -> Option<PullsProblem> {
    let (cli, mut args) = match kind.as_str() {
        GITLAB => ("glab", vec!["api", "user"]),
        _ => ("gh", vec!["api", "user", "--jq", ".login"]),
    };
    if !crate::sys::which(cli) {
        return Some(PullsProblem::NoCli);
    }
    if kind == GITLAB && !host.is_empty() {
        args.extend(["--hostname", host.as_str()]);
    }
    let mut cmd = crate::osproc::command(cli);
    cmd.args(&args)
        .envs(GH_QUIET)
        .envs([("NO_PROMPT", "1"), ("GLAB_CHECK_UPDATE", "false")])
        .stdin(Stdio::null());
    let error = crate::git::command_out(cmd, cli).err()?;
    signed_out(&error).then_some(PullsProblem::SignedOut)
}
