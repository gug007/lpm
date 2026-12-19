use crate::pull_request::GH_QUIET;

const STARRED_ENDPOINT: &str = "user/starred/gug007/lpm";

/// Whether the account signed in to the `gh` CLI has starred lpm on GitHub.
/// False both when it hasn't and when that can't be told: no `gh`, signed
/// out, or offline.
#[tauri::command(async)]
pub fn github_starred() -> bool {
    gh(&[STARRED_ENDPOINT]).is_ok()
}

/// Stars lpm, or takes the star back, as the account signed in to `gh`, and
/// names that account.
#[tauri::command(async)]
pub fn github_set_star(starred: bool) -> Result<String, String> {
    let login = gh(&["user", "--jq", ".login"])?;
    let method = if starred { "PUT" } else { "DELETE" };
    gh(&["-X", method, STARRED_ENDPOINT])?;
    Ok(login)
}

/// `gh api` on github.com with `args`; its output.
pub(crate) fn gh(args: &[&str]) -> Result<String, String> {
    if !crate::git::check_ghcli() {
        return Err("gh isn't installed".into());
    }
    let mut cmd = crate::osproc::command("gh");
    cmd.args(["api", "--hostname", "github.com"])
        .args(args)
        .envs(GH_QUIET);
    crate::git::command_out(cmd, "gh")
}
