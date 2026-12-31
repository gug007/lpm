//! `lpm completions <shell>` prints the script that makes Tab complete `lpm`, and
//! `--install` has every new terminal load it. The script asks the hidden
//! `lpm __complete` what may come next (complete.rs), so it never goes stale.

use crate::error::RunError;
use crate::util::shorten_home;

#[path = "../../desktop/frontend/src-tauri/src/shell_setup.rs"]
mod shell_setup;

use shell_setup::{Homes, Shell as Setup};

#[derive(clap::ValueEnum, Clone, Copy)]
pub enum Shell {
    Zsh,
    Bash,
    Fish,
}

impl Shell {
    fn setup(self) -> Setup {
        match self {
            Shell::Zsh => Setup::Zsh,
            Shell::Bash => Setup::Bash,
            Shell::Fish => Setup::Fish,
        }
    }

    fn script(self) -> &'static str {
        match self {
            Shell::Zsh => include_str!("completions/lpm.zsh"),
            Shell::Bash => include_str!("completions/lpm.bash"),
            Shell::Fish => include_str!("completions/lpm.fish"),
        }
    }
}

pub fn run(shell: Shell, install: bool) -> Result<(), RunError> {
    if !install {
        print!("{}", shell.script());
        return Ok(());
    }
    let homes = Homes::from_env()
        .ok_or_else(|| RunError::Internal("no home folder to set completions up in".into()))?;
    let file = homes.file(shell.setup());
    let shown = shorten_home(&file.to_string_lossy());
    let added = shell_setup::add(&file, shell.setup())
        .map_err(|e| RunError::Internal(format!("couldn't add completions to {shown}: {e}")))?;
    if added {
        println!("Added to {shown}. Open a new terminal to use it.");
    } else {
        println!("Already in {shown}.");
    }
    Ok(())
}
