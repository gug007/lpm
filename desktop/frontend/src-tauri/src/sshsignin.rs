//! How far an SSH terminal is with coming up. ssh may ask for a password first, or
//! about the server's key, and a command typed then answers that question instead of
//! reaching a shell. So the remote command prints a mark of its own, which xterm
//! never draws, when it starts on the server: everything before it is ssh talking.
use serde::Serialize;

const MARK: &str = "\x1b]7705;\x07";

/// Goes last before the server's shell. No single quotes, as statusfwd.rs asks.
pub(crate) const ANNOUNCE: &str = r#"printf "\033]7705;\007"; "#;

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SignIn {
    /// ssh is connecting, or asking something.
    #[default]
    Login,
    /// Logged in, with nothing of the server's shell to see yet.
    Starting,
    Ready,
}

pub(crate) struct Watch {
    state: SignIn,
    /// The end of what was read, which a mark may have begun in.
    tail: String,
}

impl Watch {
    pub(crate) fn new() -> Watch {
        Watch {
            state: SignIn::Login,
            tail: String::new(),
        }
    }

    /// For a terminal that was up before this lpm was.
    pub(crate) fn over() -> Watch {
        Watch {
            state: SignIn::Ready,
            tail: String::new(),
        }
    }

    pub(crate) fn state(&self) -> SignIn {
        self.state
    }

    pub(crate) fn feed(&mut self, text: &str) {
        match self.state {
            SignIn::Ready => {}
            SignIn::Starting if text.is_empty() => {}
            SignIn::Starting => self.state = SignIn::Ready,
            SignIn::Login => {
                self.tail.push_str(text);
                let Some(at) = self.tail.find(MARK) else {
                    let mut from = self.tail.len().saturating_sub(MARK.len() - 1);
                    while !self.tail.is_char_boundary(from) {
                        from += 1;
                    }
                    self.tail.drain(..from);
                    return;
                };
                self.state = if self.tail.len() > at + MARK.len() {
                    SignIn::Ready
                } else {
                    SignIn::Starting
                };
                self.tail = String::new();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn after(chunks: &[&str]) -> SignIn {
        let mut watch = Watch::new();
        chunks.iter().for_each(|c| watch.feed(c));
        watch.state()
    }

    #[test]
    fn what_ssh_asks_is_no_shell() {
        assert_eq!(after(&[]), SignIn::Login);
        assert_eq!(after(&["dev@box's password: "]), SignIn::Login);
        assert_eq!(after(&["é".repeat(40).as_str()]), SignIn::Login);
    }

    #[test]
    fn a_shell_is_ready_once_it_draws() {
        assert_eq!(after(&["Password: ", "\r\n", MARK]), SignIn::Starting);
        assert_eq!(after(&[MARK, "dev@box:~$ "]), SignIn::Ready);
        assert_eq!(after(&["\r\n\x1b]7705;\x07$ "]), SignIn::Ready);
    }

    #[test]
    fn a_mark_split_across_chunks_is_found() {
        assert_eq!(after(&["motd é\x1b]77", "05", ";\x07"]), SignIn::Starting);
    }

    #[cfg(unix)]
    #[test]
    fn the_announcement_prints_the_mark() {
        let script = format!("{ANNOUNCE}true");
        for shell in ["sh", "bash"] {
            let out = std::process::Command::new(shell)
                .args(["-c", &script])
                .output()
                .unwrap();
            assert_eq!(String::from_utf8_lossy(&out.stdout), MARK);
        }
        assert!(!ANNOUNCE.contains('\''));
    }
}
