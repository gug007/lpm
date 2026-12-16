//! `lpm exec --parts N`: one command split into parts that each run on the first
//! free computer (agentany.rs), with `{part}` and `{parts}` in it and in its
//! `--bring` paths standing for their numbers. The parts share the code they run
//! on, so all of them see the same, and a person's answer, so it is asked once.
use crate::agentexec::Ask;
use crate::runfolder::Sent;
use crate::runsetup::Setup;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

/// As `lpm exec` allows.
const MOST: u32 = 64;

/// Which of the parts a command is; both 0 when it wasn't split.
#[derive(Deserialize, Clone, Copy, Default, Debug)]
#[serde(default)]
pub(crate) struct Part {
    part: u32,
    parts: u32,
}

impl Part {
    /// How many there are, when the command was split.
    pub(crate) fn of(&self) -> Option<u32> {
        (self.parts > 0).then_some(self.parts)
    }

    pub(crate) fn check(&self) -> Result<(), String> {
        let known = self.parts <= MOST && (1..=self.parts).contains(&self.part);
        if self.parts == 0 || known {
            return Ok(());
        }
        Err(format!("there is no part {} of {}", self.part, self.parts))
    }

    pub(crate) fn number(&self, text: &str) -> String {
        if self.parts == 0 {
            return text.to_string();
        }
        text.replace("{parts}", &self.parts.to_string())
            .replace("{part}", &self.part.to_string())
    }
}

/// The code as it was, and the setup script that went with it.
type Frozen = (Sent, Option<Setup>);

#[derive(Default)]
pub(crate) struct Batch {
    code: Mutex<Option<Frozen>>,
    /// What the person said about each computer.
    answers: Mutex<HashMap<String, bool>>,
}

impl Batch {
    /// The code every part runs on, as it was for the first one.
    pub(crate) fn code(
        &self,
        freeze: impl FnOnce() -> Result<Frozen, String>,
    ) -> Result<Frozen, String> {
        let mut code = self.code.lock().unwrap();
        if let Some(known) = code.as_ref() {
            return Ok(known.clone());
        }
        Ok(code.insert(freeze()?).clone())
    }

    pub(crate) fn answer(&self, computer: &str) -> Option<bool> {
        self.answers.lock().unwrap().get(computer).copied()
    }

    pub(crate) fn answered(&self, computer: &str, yes: bool) {
        self.answers
            .lock()
            .unwrap()
            .insert(computer.to_string(), yes);
    }
}

/// The `lpm exec` the parts come from, and what it runs where: an answer to one
/// command never answers for another.
#[derive(PartialEq)]
struct Key {
    process: (u32, u64),
    parts: u32,
    command: String,
    cwd: String,
    bring: Vec<String>,
}

static BATCHES: Mutex<Vec<(Key, Arc<Batch>)>> = Mutex::new(Vec::new());

/// What `ask`, as `lpm exec` wrote it, shares with the other parts. Nothing when
/// it wasn't split, or the process `peer` it comes from isn't known.
pub(crate) fn of(peer: Option<u32>, ask: &Ask) -> Arc<Batch> {
    let start = |pid| crate::osproc::start_of(pid);
    let mut all = BATCHES.lock().unwrap();
    all.retain(|(key, _)| start(key.process.0) == Some(key.process.1));
    let process = peer.and_then(|pid| Some((pid, start(pid)?)));
    let (Some(process), Some(parts)) = (process, ask.part.of()) else {
        return Arc::default();
    };
    let key = Key {
        process,
        parts,
        command: ask.command.clone(),
        cwd: ask.cwd.clone(),
        bring: ask.bring.clone(),
    };
    if let Some((_, batch)) = all.iter().find(|(known, _)| *known == key) {
        return batch.clone();
    }
    let batch = Arc::<Batch>::default();
    all.push((key, batch.clone()));
    batch
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn ask(command: &str, part: u32, parts: u32) -> Ask {
        serde_json::from_value(json!({ "on": "any", "command": command, "part": part,
            "parts": parts }))
        .unwrap()
    }

    #[test]
    fn each_part_gets_its_number() {
        let part = ask("x", 3, 8).part;
        assert_eq!(part.number("--shard={part}/{parts}"), "--shard=3/8");
        assert_eq!(part.of(), Some(8));
        let whole = ask("x", 0, 0).part;
        assert_eq!(whole.number("echo {part}"), "echo {part}");
        assert_eq!(whole.of(), None);
        assert!(part.check().is_ok() && whole.check().is_ok());
        for (part, parts) in [(0, 8), (9, 8), (1, 65), (1, 0)] {
            let known = ask("x", part, parts).part.check().is_ok();
            assert_eq!(known, parts == 0, "{part}/{parts}");
        }
    }

    #[test]
    fn the_parts_of_one_command_share_the_code_and_the_answer() {
        let me = Some(std::process::id());
        let first = of(me, &ask("npm test {part}", 1, 2));
        let sent = |head: &str| {
            let head = head.into();
            let snapshot = None;
            (Sent { head, snapshot }, None)
        };
        assert!(first.code(|| Err("no repository".into())).is_err());
        assert_eq!(first.code(|| Ok(sent("a"))).unwrap().0.head, "a");
        first.answered("studio", true);
        let second = of(me, &ask("npm test {part}", 2, 2));
        assert_eq!(second.code(|| Ok(sent("b"))).unwrap().0.head, "a");
        assert_eq!(second.answer("studio"), Some(true));
        assert_eq!(second.answer("mini"), None);
        for other in [
            of(me, &ask("rm -rf {part}", 1, 2)),
            of(me, &ask("npm test {part}", 1, 3)),
            of(Some(std::process::id() + 1), &ask("npm test {part}", 1, 2)),
            of(None, &ask("npm test {part}", 1, 2)),
            of(me, &ask("npm test", 0, 0)),
        ] {
            assert_eq!(other.answer("studio"), None, "another command");
        }
    }
}
