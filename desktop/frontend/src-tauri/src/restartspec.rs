// A service's `restart` as the config spells it: `on-crash`, or `never`, which
// is also what leaving it out means and what turns off a lower file's on-crash.
// The CLI compiles this same file (cli/src/restart.rs); keep it free of anything
// app-only.
use serde::Deserialize;

#[derive(Deserialize, Clone, Debug, PartialEq)]
#[serde(untagged)]
pub enum RestartSpec {
    Text(String),
    // Anything else still loads the project; it resolves to an error instead.
    Invalid(serde::de::IgnoredAny),
}

impl RestartSpec {
    pub fn on_crash(&self) -> Result<bool, String> {
        match self {
            RestartSpec::Text(text) if text == "on-crash" => Ok(true),
            RestartSpec::Text(text) if text == "never" => Ok(false),
            _ => Err("expected on-crash or never".into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(yaml: &str) -> Result<bool, String> {
        serde_norway::from_str::<RestartSpec>(yaml)
            .unwrap()
            .on_crash()
    }

    #[test]
    fn only_the_two_words_mean_something() {
        assert_eq!(parse("on-crash"), Ok(true));
        assert_eq!(parse("never"), Ok(false));
        assert!(parse("always").is_err());
        assert!(parse("true").is_err());
        assert!(parse("[on-crash]").is_err());
    }
}
