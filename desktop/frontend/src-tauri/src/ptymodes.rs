// The terminal modes a program switches on once and never announces again,
// followed as its output streams past.
//
// A replay is only the tail of a terminal's output. A full-screen program enters
// the alternate screen and turns on mouse reporting at startup, and those bytes
// scrolled out of the tail long ago — so a viewer rebuilt from the tail sits on
// the normal screen while the program draws as if it owned the alternate one. In
// xterm.js that is enough to break the mouse: plain clicks on the normal screen
// select text instead of reaching the program, while the wheel still scrolls it.
// `prelude` puts the modes back ahead of the replay.
//
// The mouse modes follow xterm.js, the emulator every viewer runs: the last
// tracking mode set wins, and resetting any one of them turns tracking off. So do
// the keyboard ones: each screen has its own, which a program puts on top of what
// was there and takes off as it quits.

use std::borrow::Borrow;

const MAX_PARAMS: usize = 16;
const MAX_KEYS: usize = 16;

#[derive(Clone, Copy, Default, PartialEq)]
enum Scan {
    #[default]
    Ground,
    Esc,
    Csi,
    /// Past the marker that makes a command a private one.
    Private(u8),
}

/// How one screen has keys written (the kitty keyboard protocol), without which
/// ⌃↵ is a plain Enter: the flags in force, over the ones to go back to.
#[derive(Clone, Default)]
struct Keys {
    touched: bool,
    flags: u16,
    under: Vec<u16>,
}

impl Keys {
    fn apply(&mut self, marker: u8, params: &[u16]) {
        self.touched = true;
        let first = params.first().copied().unwrap_or(0);
        match (marker, params.get(1)) {
            (b'>', _) => {
                if self.under.len() == MAX_KEYS {
                    self.under.remove(0);
                }
                self.under.push(self.flags);
                self.flags = first;
            }
            (b'<', _) => {
                for _ in 0..first.max(1) {
                    let Some(flags) = self.under.pop() else { break };
                    self.flags = flags;
                }
                if self.under.is_empty() {
                    self.flags = 0;
                }
            }
            (_, Some(2)) => self.flags |= first,
            (_, Some(3)) => self.flags &= !first,
            _ => self.flags = first,
        }
    }

    fn clear(&mut self) {
        self.flags = 0;
        self.under.clear();
    }

    fn prelude(&self) -> String {
        if !self.touched {
            return String::new();
        }
        let mut out = format!("\x1b[<{MAX_KEYS}u");
        let mut held = self.under.iter().chain([&self.flags]);
        if let Some(first) = held.next().filter(|&&flags| flags != 0) {
            out.push_str(&format!("\x1b[={first}u"));
        }
        for flags in held {
            out.push_str(&format!("\x1b[>{flags}u"));
        }
        out
    }
}

#[derive(Clone, Default)]
pub struct Modes {
    scan: Scan,
    params: Vec<u16>,
    param: u16,
    alt_screen: bool,
    // `None` until the stream has touched the mode; the inner value is its state.
    mouse_tracking: Option<Option<u16>>,
    mouse_encoding: Option<Option<u16>>,
    flags: Vec<(u16, bool)>,
    keys: Keys,
    alt_keys: Keys,
}

impl Modes {
    pub fn feed(&mut self, bytes: impl IntoIterator<Item = impl Borrow<u8>>) {
        for b in bytes {
            self.step(*b.borrow());
        }
    }

    fn step(&mut self, b: u8) {
        self.scan = match (self.scan, b) {
            (_, 0x1b) => Scan::Esc,
            (Scan::Esc, b'[') => Scan::Csi,
            // A full reset, which is how a keyboard a crashed program left behind
            // is put right.
            (Scan::Esc, b'c') => {
                self.keys.clear();
                self.alt_keys.clear();
                Scan::Ground
            }
            (Scan::Csi, b'?' | b'<' | b'=' | b'>') => {
                self.params.clear();
                self.param = 0;
                Scan::Private(b)
            }
            (Scan::Private(_), b'0'..=b'9') => {
                self.param = self
                    .param
                    .saturating_mul(10)
                    .saturating_add((b - b'0') as u16);
                self.scan
            }
            (Scan::Private(_), b';') => {
                self.end_param();
                self.scan
            }
            (Scan::Private(b'?'), b'h' | b'l') => {
                self.end_param();
                let set = b == b'h';
                for mode in std::mem::take(&mut self.params) {
                    self.apply(mode, set);
                }
                Scan::Ground
            }
            (Scan::Private(marker @ (b'<' | b'=' | b'>')), b'u') => {
                self.end_param();
                let keys = if self.alt_screen {
                    &mut self.alt_keys
                } else {
                    &mut self.keys
                };
                keys.apply(marker, &self.params);
                Scan::Ground
            }
            _ => Scan::Ground,
        };
    }

    fn end_param(&mut self) {
        if self.params.len() < MAX_PARAMS {
            self.params.push(self.param);
        }
        self.param = 0;
    }

    fn apply(&mut self, mode: u16, set: bool) {
        match mode {
            47 | 1047 | 1049 => self.alt_screen = set,
            9 | 1000 | 1002 | 1003 => self.mouse_tracking = Some(set.then_some(mode)),
            1006 | 1016 => self.mouse_encoding = Some(set.then_some(mode)),
            1 | 25 | 1004 | 2004 => match self.flags.iter_mut().find(|(m, _)| *m == mode) {
                Some(flag) => flag.1 = set,
                None => self.flags.push((mode, set)),
            },
            _ => {}
        }
    }

    /// Whether the program has bracketed paste on, so text typed in on its behalf
    /// must be wrapped for its newlines to stay part of the text.
    pub fn bracketed_paste(&self) -> bool {
        self.flags.iter().any(|&(mode, set)| mode == 2004 && set)
    }

    /// Whether the program asked to be told of focus, as agents do for as long as
    /// they run, and a shell doesn't.
    pub fn focus_reports(&self) -> bool {
        self.flags.iter().any(|&(mode, set)| mode == 1004 && set)
    }

    /// The sequences that restore these modes on a screen just cleared back to
    /// the normal buffer, ahead of the replayed tail. Only modes the stream has
    /// touched are named, so a viewer whose emulator survived also drops a mode
    /// the program turned off while it was away.
    pub fn prelude(&self) -> String {
        let mut out = self.keys.prelude();
        if self.alt_screen {
            out.push_str("\x1b[?1049h");
            out.push_str(&self.alt_keys.prelude());
        }
        match self.mouse_tracking {
            Some(Some(mode)) => out.push_str(&format!("\x1b[?{mode}h")),
            Some(None) => out.push_str("\x1b[?1000l"),
            None => {}
        }
        match self.mouse_encoding {
            Some(Some(mode)) => out.push_str(&format!("\x1b[?{mode}h")),
            Some(None) => out.push_str("\x1b[?1006l"),
            None => {}
        }
        for (mode, set) in &self.flags {
            out.push_str(&format!("\x1b[?{mode}{}", if *set { 'h' } else { 'l' }));
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::Modes;

    fn modes_after(chunks: &[&str]) -> Modes {
        let mut modes = Modes::default();
        for chunk in chunks {
            modes.feed(chunk.as_bytes());
        }
        modes
    }

    // Claude Code's fullscreen renderer announces all of this once, at startup.
    #[test]
    fn a_fullscreen_program_gets_its_screen_and_mouse_back() {
        let modes = modes_after(&[
            "\x1b[?1049h\x1b[?1000h\x1b[?1002h\x1b[?1003h\x1b[?1006h\x1b[?2004h",
            "frame after frame of redraws",
        ]);
        assert_eq!(
            modes.prelude(),
            "\x1b[?1049h\x1b[?1003h\x1b[?1006h\x1b[?2004h"
        );
    }

    #[test]
    fn bracketed_paste_follows_the_last_switch() {
        assert!(!modes_after(&["$ "]).bracketed_paste());
        assert!(modes_after(&["\x1b[?2004h"]).bracketed_paste());
        assert!(!modes_after(&["\x1b[?2004h", "\x1b[?2004l"]).bracketed_paste());
    }

    #[test]
    fn focus_reports_last_until_the_agent_quits() {
        assert!(!modes_after(&["$ claude"]).focus_reports());
        assert!(modes_after(&["\x1b[?1004h\x1b[?2004h"]).focus_reports());
        assert!(!modes_after(&["\x1b[?1004h", "\x1b[?1004l\x1b[?2004h"]).focus_reports());
    }

    #[test]
    fn a_plain_shell_needs_nothing_restored() {
        assert_eq!(modes_after(&["$ ls\r\nfile\r\n$ "]).prelude(), "");
    }

    #[test]
    fn a_sequence_split_across_chunks_still_counts() {
        let modes = modes_after(&["text\x1b[?10", "49h more"]);
        assert_eq!(modes.prelude(), "\x1b[?1049h");
    }

    #[test]
    fn several_modes_in_one_sequence_all_apply() {
        let modes = modes_after(&["\x1b[?1049;1003;1006h"]);
        assert_eq!(modes.prelude(), "\x1b[?1049h\x1b[?1003h\x1b[?1006h");
    }

    // The program exited back to the shell: a viewer that still has the old modes
    // on must be told to drop them, or clicks at the prompt type escape codes.
    #[test]
    fn modes_a_program_turned_off_are_reset() {
        let modes = modes_after(&[
            "\x1b[?1049h\x1b[?1003h\x1b[?1006h\x1b[?25l",
            "\x1b[?1003l\x1b[?1006l\x1b[?25h\x1b[?1049l$ ",
        ]);
        assert_eq!(modes.prelude(), "\x1b[?1000l\x1b[?1006l\x1b[?25h");
    }

    // xterm.js keeps one tracking mode, not a flag per mode: resetting any of them
    // turns tracking off, whichever was set last.
    #[test]
    fn resetting_any_tracking_mode_turns_the_mouse_off() {
        let modes = modes_after(&["\x1b[?1003h\x1b[?1000l"]);
        assert_eq!(modes.prelude(), "\x1b[?1000l");
    }

    // Claude Code's start, typing and exit, as it writes them.
    #[test]
    fn a_program_gets_its_keyboard_back_until_it_quits() {
        let start = "\x1b[?u\x1b[<u\x1b[>5u\x1b[>4;2m";
        let running = modes_after(&[start, "frames", "\x1b[<u\x1b[>5u"]);
        assert_eq!(running.prelude(), "\x1b[<16u\x1b[>5u");
        let quit = modes_after(&[start, "\x1b[>4m\x1b[<u$ "]);
        assert_eq!(quit.prelude(), "\x1b[<16u");
    }

    #[test]
    fn a_fullscreen_program_keeps_its_keyboard_to_its_own_screen() {
        let shell = "\x1b[=1u$ ";
        let start = "\x1b[?1049h\x1b[<u\x1b[>5u";
        assert_eq!(
            modes_after(&[shell, start]).prelude(),
            "\x1b[<16u\x1b[=1u\x1b[?1049h\x1b[<16u\x1b[>5u"
        );
        assert_eq!(
            modes_after(&[shell, start, "\x1b[<u\x1b[?1049l"]).prelude(),
            "\x1b[<16u\x1b[=1u"
        );
    }

    #[test]
    fn keyboards_come_off_in_the_order_they_went_on() {
        let nested = "\x1b[>1u\x1b[>5u\x1b[=2;2u\x1b[=1;3u";
        assert_eq!(
            modes_after(&[nested]).prelude(),
            "\x1b[<16u\x1b[>1u\x1b[>6u"
        );
        assert_eq!(
            modes_after(&[nested, "\x1b[<u"]).prelude(),
            "\x1b[<16u\x1b[>1u"
        );
        assert_eq!(modes_after(&[nested, "\x1b[<9u"]).prelude(), "\x1b[<16u");
    }

    // The app taking terminals back after a restart records the host's replay, and
    // hands phones and connected computers its own replay of that.
    #[test]
    fn a_replay_of_a_replay_restores_the_same_modes() {
        let first = modes_after(&["\x1b[=1u\x1b[?1049h\x1b[>1u\x1b[>5u\x1b[?1003h"]).prelude();
        assert_eq!(modes_after(&[&first]).prelude(), first);
    }

    #[test]
    fn a_full_reset_puts_the_keyboard_right() {
        assert_eq!(modes_after(&["\x1b[>5u", "\x1bc$ "]).prelude(), "\x1b[<16u");
    }

    #[test]
    fn other_sequences_leave_the_modes_alone() {
        let modes =
            modes_after(&["\x1b[1049h\x1b[?1049$p\x1b[>4;2m\x1b[?u\x1b]0;title\x07\x1b[2J"]);
        assert_eq!(modes.prelude(), "");
    }
}
