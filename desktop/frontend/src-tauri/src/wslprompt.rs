// What runs in front of a WSL terminal's shell. Windows sees only wsl.exe, so
// lpm asks the distro, the way Unix asks the tty (pty.rs): the terminal's login
// shell is the oldest process there that carries its LPM_PANE_ID, has a
// terminal and whose parent doesn't carry it, and the shell is at its prompt
// while its own process group holds that terminal.
#![cfg_attr(not(windows), allow(dead_code))]

/// Run by `sh` in the distro with the pane id as $1: `prompt` or `busy`, then
/// the command line of what holds the terminal. Nothing when no such shell runs.
pub(crate) const SCRIPT: &str = r#"want="LPM_PANE_ID=$1"
pids=" $(grep -lzxF "$want" /proc/[0-9]*/environ 2>/dev/null | sed 's|^/proc/||; s|/environ$||' | tr '\n' ' ')"
best=
for p in $pids; do
  set -- $(sed 's/^.*) //' "/proc/$p/stat" 2>/dev/null)
  [ $# -ge 20 ] && [ "$6" -gt 0 ] || continue
  case "$pids " in *" $2 "*) continue ;; esac
  if [ -z "$best" ] || [ "${20}" -lt "$start" ]; then best=$p start=${20} group=$3 front=$6; fi
done
[ -n "$best" ] || exit 0
if [ "$group" = "$front" ]; then echo prompt; else echo busy; fi
tr '\0' ' ' < "/proc/$front/cmdline" 2>/dev/null
echo"#;

#[derive(Debug, PartialEq)]
pub(crate) struct Foreground {
    pub at_prompt: bool,
    pub command: String,
}

pub(crate) fn parse(out: &str) -> Option<Foreground> {
    let mut lines = out.lines();
    let at_prompt = match lines.next()?.trim() {
        "prompt" => true,
        "busy" => false,
        _ => return None,
    };
    let command = lines.next().unwrap_or_default().trim().to_string();
    Some(Foreground { at_prompt, command })
}

#[cfg(windows)]
fn distros() -> &'static std::sync::Mutex<std::collections::HashMap<String, String>> {
    static DISTROS: std::sync::OnceLock<
        std::sync::Mutex<std::collections::HashMap<String, String>>,
    > = std::sync::OnceLock::new();
    DISTROS.get_or_init(Default::default)
}

/// Notes that the terminal `pane_id` runs in `distro`.
#[cfg(windows)]
pub(crate) fn remember(pane_id: &str, distro: &str) {
    distros()
        .lock()
        .unwrap()
        .insert(pane_id.to_string(), distro.to_string());
}

/// None for a terminal outside WSL, or when its distro doesn't answer in time.
#[cfg(windows)]
pub(crate) fn foreground(pane_id: &str) -> Option<Foreground> {
    const ASK_WITHIN: std::time::Duration = std::time::Duration::from_secs(5);
    let distro = distros().lock().unwrap().get(pane_id).cloned()?;
    let mut cmd = crate::osproc::command(crate::wsl::exe());
    cmd.args(["-d", &distro, "--exec", "sh", "-c", SCRIPT, "sh", pane_id])
        .env("WSL_UTF8", "1");
    let out = crate::statusfwd::run_with_timeout(cmd, ASK_WITHIN)?;
    parse(&crate::wsl::decode(&out))
}

#[cfg(test)]
#[path = "wslprompt_tests.rs"]
mod tests;
