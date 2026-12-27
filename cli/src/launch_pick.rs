//! `--model` and `--effort` of `lpm run`, `lpm duplicate` and `lpm worktree`: what
//! the agent they start runs on, for that tab alone. The app knows which agent an
//! action starts and what it takes, so it does the checking.

use crate::statussock::text_opt;
use serde_json::Value;

#[derive(clap::Args, Debug, Default)]
pub struct LaunchPick {
    #[arg(
        long,
        value_parser = one_word,
        help = "Model to start Claude Code or Codex on, such as opus or gpt-6-astra, in place of the one the action or command names. Only for the tab it opens"
    )]
    pub model: Option<String>,
    #[arg(
        long,
        value_name = "LEVEL",
        value_parser = one_word,
        help = "Effort to start Claude Code or Codex at: low, medium, high, xhigh, or a higher one the model takes. Only for the tab it opens"
    )]
    pub effort: Option<String>,
}

fn one_word(value: &str) -> Result<String, String> {
    let value = value.trim();
    if value.is_empty() || value.contains(|c: char| c.is_whitespace() || c.is_control()) {
        return Err("give its id, one word such as opus or high".into());
    }
    Ok(value.to_string())
}

impl LaunchPick {
    pub fn is_empty(&self) -> bool {
        self.model.is_none() && self.effort.is_none()
    }

    pub fn options(&self) -> String {
        [("model", &self.model), ("effort", &self.effort)]
            .into_iter()
            .filter_map(|(name, value)| Some(text_opt(name, value.as_deref()?)))
            .collect()
    }

    /// An app too old for these starts the agent all the same, on its own model.
    pub fn missed(&self, reply: &Value) -> Option<&'static str> {
        (!self.is_empty() && reply.get("launchModel").is_none()).then_some(
            "the running lpm app is too old for --model and --effort, so the agent started on its own. Update the app, or restart it if it's updated already.",
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use clap::Parser;
    use serde_json::json;

    #[derive(Parser)]
    struct Cli {
        #[command(flatten)]
        pick: LaunchPick,
    }

    fn pick(args: &[&str]) -> Result<LaunchPick, clap::Error> {
        Cli::try_parse_from([&["t"], args].concat()).map(|cli| cli.pick)
    }

    #[test]
    fn only_what_was_given_is_sent() {
        assert_eq!(pick(&[]).unwrap().options(), "");
        let effort = pick(&["--effort", "high"]).unwrap().options();
        assert!(
            effort.contains("--effort=") && !effort.contains("--model"),
            "{effort}"
        );
        let both = pick(&["--model", "opus[1m]", "--effort", "max"]).unwrap();
        assert!(both.options().contains("--model-hex=6f7075735b316d5d"));
    }

    #[test]
    fn a_blank_or_several_words_are_refused() {
        for bad in ["", " ", "Opus 5", "opus\nx"] {
            assert!(pick(&["--model", bad]).is_err(), "{bad:?}");
            assert!(pick(&["--effort", bad]).is_err(), "{bad:?}");
        }
    }

    #[test]
    fn an_app_too_old_for_them_is_told_by_its_reply() {
        let asked = pick(&["--model", "opus"]).unwrap();
        assert!(asked.missed(&json!({ "ok": true })).is_some());
        let understood = json!({ "launchModel": { "model": "opus", "effort": "" } });
        assert_eq!(asked.missed(&understood), None);
        assert_eq!(LaunchPick::default().missed(&json!({ "ok": true })), None);
    }
}
