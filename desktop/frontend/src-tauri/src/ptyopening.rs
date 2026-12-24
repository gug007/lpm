//! What a terminal writes before its pane listens. A quick shell draws its prompt,
//! and an ssh to a server nearby asks for a password, sooner than the new tab is on
//! screen: nobody hears it, and the tab stays blank. So it is kept until a pane says
//! it hears the terminal, and sent again then.

/// More than the windows are sent without acking any of it (`HIGH_WATERMARK` and a
/// flush), so only a terminal some other screen acks for outgrows it.
const CAP: usize = 256 * 1024;

/// All of it, or nothing once it isn't wanted any more or was too much to keep.
pub(crate) struct Opening(Option<String>);

impl Opening {
    /// `awaited` for a new terminal; one taken back is replayed instead.
    pub(crate) fn new(awaited: bool) -> Self {
        Opening(awaited.then(String::new))
    }

    pub(crate) fn add(&mut self, text: &str) {
        let Some(kept) = &mut self.0 else {
            return;
        };
        if kept.len() + text.len() > CAP {
            self.0 = None;
        } else {
            kept.push_str(text);
        }
    }

    pub(crate) fn take(&mut self) -> String {
        self.0.take().unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_pane_is_given_the_start_and_no_other() {
        let mut opening = Opening::new(true);
        opening.add("dev@box's ");
        opening.add("password: ");
        assert_eq!(opening.take(), "dev@box's password: ");
        opening.add("\r\n$ ");
        assert_eq!(opening.take(), "");
    }

    #[test]
    fn a_start_too_long_to_keep_is_not_sent_in_part() {
        let mut opening = Opening::new(true);
        opening.add("$ ");
        opening.add(&"x".repeat(CAP));
        opening.add("later");
        assert_eq!(opening.take(), "");
    }

    #[test]
    fn a_terminal_taken_back_has_none() {
        let mut opening = Opening::new(false);
        opening.add("$ ");
        assert_eq!(opening.take(), "");
    }
}
