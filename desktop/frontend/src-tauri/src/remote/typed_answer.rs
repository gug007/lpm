//! An answer typed into a question's text box: sent only once the box shows it, as an
//! agent that was busy reads the Enter with the words and leaves both in the box.
//! The twin of src/agentDialogWrite.ts.
use super::agent_screen::until;
use crate::agent_dialog::{self, AgentDialog, Holds};
use crate::status::now_millis;
use std::time::Duration;

/// Between the writes of one answer, so the terminal reads each key apart.
pub(super) const WRITE_GAP: Duration = Duration::from_millis(60);
/// For the box to show the words. Past it they go anyway: the paste is whole by then.
const SHOWS: Duration = Duration::from_millis(1500);
/// For a pick-many box to be ticked by them, before Submit is pressed.
const TICKS: Duration = Duration::from_millis(800);
const OPENS: Duration = Duration::from_millis(1500);
const EMPTIES: Duration = Duration::from_millis(800);
/// For the question to go once they are sent.
const GOES: Duration = Duration::from_millis(800);

const CHANGED: &str = "The question changed. Check it again before answering.";

pub(super) fn write_apart(
    press: impl Fn(&str) -> Result<(), String>,
    writes: &[String],
    gap: Duration,
) -> Result<(), String> {
    for (i, keys) in writes.iter().enumerate() {
        if i > 0 {
            std::thread::sleep(gap);
        }
        press(keys)?;
    }
    Ok(())
}

/// The terminal a question is on.
pub(super) struct AskedIn<'a> {
    pub read: &'a dyn Fn() -> Option<AgentDialog>,
    pub rows: &'a dyn Fn() -> Vec<String>,
    pub press: &'a dyn Fn(&str) -> Result<(), String>,
    /// When it last drew something.
    pub drew_at: &'a dyn Fn() -> i64,
}

impl AskedIn<'_> {
    fn write(&self, writes: &[String]) -> Result<(), String> {
        write_apart(self.press, writes, WRITE_GAP)
    }

    /// What became of `text`, typed into `key`'s box of `asked`.
    fn holds(&self, asked: &AgentDialog, key: &str, text: &str) -> Holds {
        agent_dialog::holds((self.read)().as_ref(), &(self.rows)(), asked, key, text)
    }

    /// Leaves `text` in `key`'s box of `asked`, the question on screen, and sends it,
    /// with the `writes` that do.
    pub(super) fn send(
        &self,
        asked: &AgentDialog,
        key: &str,
        text: &str,
        mut writes: Vec<String>,
    ) -> Result<(), String> {
        let option = asked.options.iter().find(|o| o.key == key);
        if option.is_some_and(|o| o.checked.is_some()) {
            self.write(&writes)?;
            until(TICKS, || {
                (self.holds(asked, key, text) != Holds::NotYet).then_some(())
            });
            return Ok(());
        }
        let sends = writes.pop().ok_or(CHANGED)?;
        if option.is_some_and(|o| o.amends) {
            let words = writes.pop().ok_or(CHANGED)?;
            self.write(&writes)?;
            until(OPENS, || self.opened(asked, key).then_some(())).ok_or(CHANGED)?;
            writes = vec![words];
        }
        self.write(&writes)?;
        let became = || self.holds(asked, key, text);
        let shown = until(SHOWS, || {
            let now = (self.read)();
            let became = agent_dialog::holds(now.as_ref(), &(self.rows)(), asked, key, text);
            (became == Holds::Shown).then_some(now)
        });
        if shown.is_none() && became() == Holds::Gone {
            return Err(CHANGED.into());
        }
        let sent_at = now_millis();
        (self.press)(&sends)?;
        let Some(filled) = shown.flatten() else {
            until(GOES, || (became() != Holds::Shown).then_some(()));
            return Ok(());
        };
        // A second key would answer what comes after, which can ask the same thing and
        // say the words too, as in a command: only the very question they were typed in
        // gets one, on a terminal that drew since and so has read the first.
        let went = until(GOES, || {
            ((self.read)().as_ref() != Some(&filled)).then_some(())
        });
        if went.is_none() && (self.drew_at)() > sent_at {
            (self.press)(&sends)?;
        }
        Ok(())
    }

    /// Whether the box Tab opens on a yes or no is open.
    fn opened(&self, asked: &AgentDialog, key: &str) -> bool {
        (self.read)().is_some_and(|now| {
            agent_dialog::still_asks(&now, asked, key)
                && !now.options.iter().any(|o| o.key == key && o.amends)
        })
    }

    /// Empties the box whose words would go along with `option`, picked in its place on
    /// the dialog `shown` names. Which one it is then: an emptied box leaves room for
    /// rows that were folded away.
    pub(super) fn empty_box(&self, shown: &str, option: &str) -> Result<String, String> {
        let Some(now) =
            (self.read)().filter(|now| agent_dialog::still_answers(now, shown, Some(option)))
        else {
            return Ok(shown.into());
        };
        let picked = now.options.iter().find(|o| o.key == option);
        let Some(held) = picked.and_then(|o| agent_dialog::box_to_empty(&now, o)) else {
            return Ok(shown.into());
        };
        self.write(&agent_dialog::input_writes(&now, held, "", false))?;
        let asks = || {
            (self.read)().filter(|after| {
                agent_dialog::still_asks(after, &agent_dialog::unfolded(&now, after), &held.key)
            })
        };
        until(EMPTIES, || {
            let after = asks();
            let left = after.iter().flat_map(|after| &after.options);
            let mut left = left.filter(|o| o.key == held.key);
            (!left.any(|o| o.text.as_deref().is_some_and(|text| !text.is_empty()))).then_some(())
        });
        asks()
            .map(|after| agent_dialog::fingerprint(&after))
            .ok_or_else(|| CHANGED.into())
    }
}

#[cfg(test)]
#[path = "typed_answer_tests.rs"]
mod tests;
