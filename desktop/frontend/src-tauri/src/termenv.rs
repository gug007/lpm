use portable_pty::CommandBuilder;

/// How a terminal tab introduces itself to the programs in it. The tabs draw
/// 24-bit color, and COLORTERM is where a program looks to find that out:
/// without it they settle for 256 colors.
pub const TERMINAL_ENV: [(&str, &str); 3] = [
    ("TERM", "xterm-256color"),
    ("TERM_PROGRAM", "kitty"),
    ("COLORTERM", "truecolor"),
];

pub fn apply(builder: &mut CommandBuilder) {
    for (name, value) in TERMINAL_ENV {
        builder.env(name, value);
    }
}

/// The part of it ssh leaves behind: only TERM reaches the other computer.
pub fn over_ssh() -> impl Iterator<Item = (String, String)> {
    TERMINAL_ENV
        .iter()
        .filter(|(name, _)| *name != "TERM")
        .map(|(name, value)| (name.to_string(), value.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_tab_says_it_draws_every_color() {
        let mut builder = CommandBuilder::new("sh");
        builder.env("COLORTERM", "");
        apply(&mut builder);
        let env = |name: &str| builder.get_env(name).and_then(|v| v.to_str());
        assert_eq!(env("COLORTERM"), Some("truecolor"));
        assert_eq!(env("TERM"), Some("xterm-256color"));
        assert_eq!(env("TERM_PROGRAM"), Some("kitty"));
    }

    #[test]
    fn a_remote_shell_is_told_what_ssh_does_not_forward() {
        let env: Vec<_> = over_ssh().collect();
        assert_eq!(
            env,
            [
                ("TERM_PROGRAM".to_string(), "kitty".to_string()),
                ("COLORTERM".to_string(), "truecolor".to_string()),
            ]
        );
    }
}
