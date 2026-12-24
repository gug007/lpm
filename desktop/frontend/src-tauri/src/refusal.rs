//! Why the app turned down an agent's `lpm` command. The CLI gives what was typed
//! wrong its own exit code, so a script can tell it from a run that went badly.

use serde_json::{json, Value};

#[derive(Debug)]
pub(crate) struct Refusal {
    pub(crate) why: String,
    /// What was asked for is wrong or isn't there: asking again changes nothing.
    pub(crate) usage: bool,
}

impl Refusal {
    pub(crate) fn usage(why: impl Into<String>) -> Refusal {
        Refusal {
            why: why.into(),
            usage: true,
        }
    }

    pub(crate) fn reply(&self) -> Value {
        json!({ "ok": false, "usage": self.usage, "error": self.why })
    }
}

impl<T: Into<String>> From<T> for Refusal {
    fn from(why: T) -> Refusal {
        Refusal {
            why: why.into(),
            usage: false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_what_was_typed_wrong_is_marked() {
        let typed = || -> Result<(), Refusal> { Err(Refusal::usage("no computer called \"x\"")) };
        let ran = || -> Result<(), Refusal> { Err("the connection was lost")? };
        assert_eq!(typed().unwrap_err().reply()["usage"], true);
        assert_eq!(ran().unwrap_err().reply()["usage"], false);
        assert_eq!(
            ran().unwrap_err().reply()["error"],
            "the connection was lost"
        );
    }
}
