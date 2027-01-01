// Just enough IMAP to listen to a Gmail inbox: sign in with an app password,
// open the inbox read-only (EXAMINE), wait with IDLE for Gmail to say mail
// came, search with Gmail's own words (X-GM-RAW) and fetch with BODY.PEEK, so
// nothing in the mailbox changes, not even what's unread.
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

pub(crate) const GMAIL: &str = "imap.gmail.com";
const PORT: u16 = 993;
const DIAL: Duration = Duration::from_secs(15);
/// How long a read waits before handing back, so whoever listens can look at
/// the clock and whether the connection is still wanted.
pub(crate) const WAIT: Duration = Duration::from_secs(30);
/// Enough of a message for its headers and the start of what it says.
const FETCH_BYTES: usize = 256 * 1024;
const MAX_LITERAL: usize = 1024 * 1024;

pub(crate) type Tls = rustls::StreamOwned<rustls::ClientConnection, TcpStream>;

#[derive(Debug)]
pub(crate) enum Error {
    /// The app password isn't one the server takes, any more or at all.
    WrongPassword,
    /// The server turned the sign-in down for another reason.
    Refused(String),
    /// The server answered a command with NO or BAD.
    Said(String),
    Broken(String),
}

impl Error {
    pub(crate) fn text(&self) -> String {
        match self {
            Error::WrongPassword => {
                "Gmail didn't accept the app password. Make a new one and sign in again.".into()
            }
            Error::Refused(text) | Error::Said(text) => format!("Gmail said: {text}"),
            Error::Broken(text) => text.clone(),
        }
    }
}

impl From<io::Error> for Error {
    fn from(e: io::Error) -> Self {
        Error::Broken(format!("The connection to Gmail broke: {e}"))
    }
}

pub(crate) struct Mailbox {
    pub(crate) validity: u32,
    /// The newest message's UID, or 0 for an empty mailbox.
    pub(crate) last: u32,
}

#[derive(Debug)]
struct Reply {
    /// The response with each literal's bytes taken out.
    text: String,
    literals: Vec<Vec<u8>>,
}

#[derive(Clone, Copy)]
enum Arg<'a> {
    Atom(&'a str),
    Text(&'a str),
}
use Arg::{Atom, Text};

pub(crate) struct Imap<S: Read + Write> {
    io: BufReader<S>,
    tag: u32,
    /// A line a quiet spell cut short, finished by the next read.
    partial: Vec<u8>,
    idling: Option<String>,
}

pub(crate) fn connect(address: &str, password: &str) -> Result<Imap<Tls>, Error> {
    let unreachable = |e: String| Error::Broken(format!("Can't reach Gmail: {e}"));
    let addrs = (GMAIL, PORT)
        .to_socket_addrs()
        .map_err(|e| unreachable(e.to_string()))?;
    let mut last = "it has no address".to_string();
    let mut tcp = None;
    for addr in addrs {
        match TcpStream::connect_timeout(&addr, DIAL) {
            Ok(stream) => {
                tcp = Some(stream);
                break;
            }
            Err(e) => last = e.to_string(),
        }
    }
    let tcp = tcp.ok_or_else(|| unreachable(last))?;
    tcp.set_read_timeout(Some(WAIT))?;
    tcp.set_write_timeout(Some(WAIT))?;
    let config = crate::sharerelaydial::tls_config().map_err(unreachable)?;
    let name = rustls::pki_types::ServerName::try_from(GMAIL.to_string())
        .map_err(|e| unreachable(e.to_string()))?;
    let conn =
        rustls::ClientConnection::new(config, name).map_err(|e| unreachable(e.to_string()))?;
    let mut imap = Imap::new(rustls::StreamOwned::new(conn, tcp));
    imap.greeting()?;
    imap.login(address, password)?;
    Ok(imap)
}

/// Signs in and opens the inbox once, as connecting an account does.
pub(crate) fn check(address: &str, password: &str) -> Result<(), Error> {
    let mut imap = connect(address, password)?;
    imap.examine_inbox()?;
    imap.logout();
    Ok(())
}

fn timed_out(e: &io::Error) -> bool {
    matches!(
        e.kind(),
        io::ErrorKind::WouldBlock | io::ErrorKind::TimedOut
    )
}

fn closed() -> Error {
    Error::Broken("Gmail closed the connection.".into())
}

/// `{123}` at a line's end: a literal of that many bytes follows.
fn literal_at_end(line: &str) -> Option<(&str, usize)> {
    let open = line.strip_suffix('}')?.rfind('{')?;
    let n = line[open + 1..line.len() - 1].parse().ok()?;
    Some((&line[..open], n))
}

fn quotable(text: &str) -> bool {
    text.bytes().all(|b| (0x20..0x7f).contains(&b))
}

fn quoted(text: &str) -> String {
    format!("\"{}\"", text.replace('\\', "\\\\").replace('"', "\\\""))
}

/// The number in `[NAME 123]` inside a reply.
fn code(replies: &[Reply], name: &str) -> Option<u32> {
    let key = format!("[{name} ");
    replies.iter().find_map(|r| {
        let at = r.text.find(&key)? + key.len();
        r.text[at..].split(']').next()?.trim().parse().ok()
    })
}

/// Whether a refused sign-in is about the password, going by the response code
/// (RFC 5530) and by what Gmail says under a plain `[ALERT]`. Too many
/// connections or an account without IMAP are refusals a new password won't fix.
fn about_the_password(said: &str) -> bool {
    let said = said.to_ascii_lowercase();
    [
        "[authenticationfailed]",
        "[expired]",
        "invalid credentials",
        "application-specific password required",
    ]
    .iter()
    .any(|sign| said.contains(sign))
}

fn searched(replies: &[Reply]) -> Vec<u32> {
    replies
        .iter()
        .filter_map(|r| r.text.strip_prefix("* SEARCH"))
        .flat_map(|rest| rest.split_whitespace().filter_map(|n| n.parse().ok()))
        .collect()
}

fn uid_set(uids: &[u32]) -> String {
    uids.iter()
        .map(u32::to_string)
        .collect::<Vec<_>>()
        .join(",")
}

impl<S: Read + Write> Imap<S> {
    fn new(stream: S) -> Self {
        Imap {
            io: BufReader::new(stream),
            tag: 0,
            partial: Vec::new(),
            idling: None,
        }
    }

    fn read_line(&mut self) -> Result<Option<Vec<u8>>, Error> {
        match self.io.read_until(b'\n', &mut self.partial) {
            Ok(_) if self.partial.ends_with(b"\n") => Ok(Some(std::mem::take(&mut self.partial))),
            Ok(_) => Err(closed()),
            Err(e) if timed_out(&e) && self.partial.len() < MAX_LITERAL => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    /// The next response; None when `may_wait` and nothing came for a while.
    fn next_reply(&mut self, may_wait: bool) -> Result<Option<Reply>, Error> {
        let mut text = String::new();
        let mut literals = Vec::new();
        loop {
            let Some(line) = self.read_line()? else {
                if may_wait && text.is_empty() && literals.is_empty() {
                    return Ok(None);
                }
                return Err(Error::Broken("Gmail stopped answering.".into()));
            };
            let line = String::from_utf8_lossy(&line);
            let line = line.trim_end_matches(['\r', '\n']);
            match literal_at_end(line) {
                Some((head, n)) if n <= MAX_LITERAL => {
                    text.push_str(head);
                    let mut bytes = vec![0; n];
                    self.io.read_exact(&mut bytes)?;
                    literals.push(bytes);
                }
                Some(_) => return Err(Error::Broken("Gmail sent more than lpm reads.".into())),
                None => {
                    text.push_str(line);
                    return Ok(Some(Reply { text, literals }));
                }
            }
        }
    }

    fn reply(&mut self) -> Result<Reply, Error> {
        self.next_reply(false)?.ok_or_else(closed)
    }

    fn write(&mut self, bytes: &[u8]) -> Result<(), Error> {
        let stream = self.io.get_mut();
        stream.write_all(bytes)?;
        stream.flush()?;
        Ok(())
    }

    fn greeting(&mut self) -> Result<(), Error> {
        let reply = self.reply()?;
        if reply.text.starts_with("* OK") || reply.text.starts_with("* PREAUTH") {
            Ok(())
        } else {
            Err(closed())
        }
    }

    /// Sends a command, text that can't be quoted going as a literal once the
    /// server says to go ahead. Returns its tag.
    fn send(&mut self, args: &[Arg]) -> Result<String, Error> {
        self.tag += 1;
        let tag = format!("a{}", self.tag);
        let mut out = tag.clone().into_bytes();
        for arg in args {
            out.push(b' ');
            match *arg {
                Atom(atom) => out.extend_from_slice(atom.as_bytes()),
                Text(text) if quotable(text) => out.extend_from_slice(quoted(text).as_bytes()),
                Text(text) => {
                    out.extend_from_slice(format!("{{{}}}\r\n", text.len()).as_bytes());
                    self.write(&out)?;
                    out.clear();
                    self.go_ahead(&tag)?;
                    out.extend_from_slice(text.as_bytes());
                }
            }
        }
        out.extend_from_slice(b"\r\n");
        self.write(&out)?;
        Ok(tag)
    }

    fn go_ahead(&mut self, tag: &str) -> Result<(), Error> {
        loop {
            let reply = self.reply()?;
            if reply.text.starts_with('+') {
                return Ok(());
            }
            if let Some(rest) = reply
                .text
                .strip_prefix(tag)
                .and_then(|r| r.strip_prefix(' '))
            {
                return Err(Error::Said(rest.to_string()));
            }
        }
    }

    /// The untagged responses up to the command's own end.
    fn finish(&mut self, tag: &str) -> Result<Vec<Reply>, Error> {
        let mut untagged = Vec::new();
        loop {
            let reply = self.reply()?;
            if let Some(rest) = reply
                .text
                .strip_prefix(tag)
                .and_then(|r| r.strip_prefix(' '))
            {
                return match rest.strip_prefix("OK") {
                    Some(_) => Ok(untagged),
                    None => Err(Error::Said(
                        rest.trim_start_matches("NO ")
                            .trim_start_matches("BAD ")
                            .to_string(),
                    )),
                };
            }
            if reply.text.starts_with("* BYE") {
                return Err(closed());
            }
            untagged.push(reply);
        }
    }

    fn run(&mut self, args: &[Arg]) -> Result<Vec<Reply>, Error> {
        let tag = self.send(args)?;
        self.finish(&tag)
    }

    fn login(&mut self, user: &str, password: &str) -> Result<(), Error> {
        match self.run(&[Atom("LOGIN"), Text(user), Text(password)]) {
            Ok(_) => Ok(()),
            Err(Error::Said(text)) if about_the_password(&text) => Err(Error::WrongPassword),
            Err(Error::Said(text)) => Err(Error::Refused(text)),
            Err(e) => Err(e),
        }
    }

    pub(crate) fn examine_inbox(&mut self) -> Result<Mailbox, Error> {
        let replies = self.run(&[Atom("EXAMINE"), Atom("INBOX")])?;
        let validity = code(&replies, "UIDVALIDITY").unwrap_or(0);
        let last = match code(&replies, "UIDNEXT") {
            Some(next) => next.saturating_sub(1),
            None => {
                let newest = self.run(&[Atom("UID"), Atom("SEARCH"), Atom("UID"), Atom("*")])?;
                searched(&newest).into_iter().max().unwrap_or(0)
            }
        };
        Ok(Mailbox { validity, last })
    }

    /// The UIDs of the messages after `last`, oldest first.
    pub(crate) fn after(&mut self, last: u32) -> Result<Vec<u32>, Error> {
        let range = format!("{}:*", last.saturating_add(1));
        let replies = self.run(&[Atom("UID"), Atom("SEARCH"), Atom("UID"), Atom(&range)])?;
        let mut uids: Vec<u32> = searched(&replies)
            .into_iter()
            .filter(|u| *u > last)
            .collect();
        uids.sort_unstable();
        uids.dedup();
        Ok(uids)
    }

    /// Which of `uids` Gmail's search `words` finds.
    pub(crate) fn matching(&mut self, uids: &[u32], words: &str) -> Result<Vec<u32>, Error> {
        if uids.is_empty() {
            return Ok(Vec::new());
        }
        let set = uid_set(uids);
        let mut args = vec![Atom("UID"), Atom("SEARCH")];
        if !words.is_ascii() {
            args.extend([Atom("CHARSET"), Atom("UTF-8")]);
        }
        args.extend([Atom("UID"), Atom(&set), Atom("X-GM-RAW"), Text(words)]);
        let replies = self.run(&args)?;
        Ok(searched(&replies)
            .into_iter()
            .filter(|u| uids.contains(u))
            .collect())
    }

    /// The start of a message as it was sent, without marking it read.
    pub(crate) fn fetch(&mut self, uid: u32) -> Result<Option<Vec<u8>>, Error> {
        let uid = uid.to_string();
        let what = format!("(BODY.PEEK[]<0.{FETCH_BYTES}>)");
        let replies = self.run(&[Atom("UID"), Atom("FETCH"), Atom(&uid), Atom(&what)])?;
        Ok(replies
            .into_iter()
            .find(|r| r.text.contains(" FETCH ") && !r.literals.is_empty())
            .and_then(|r| r.literals.into_iter().next()))
    }

    pub(crate) fn idle(&mut self) -> Result<(), Error> {
        let tag = self.send(&[Atom("IDLE")])?;
        self.go_ahead(&tag)?;
        self.idling = Some(tag);
        Ok(())
    }

    /// What came while idling: true when the inbox grew, None after a quiet WAIT.
    pub(crate) fn news(&mut self) -> Result<Option<bool>, Error> {
        let Some(reply) = self.next_reply(true)? else {
            return Ok(None);
        };
        if reply.text.starts_with("* BYE") {
            return Err(closed());
        }
        Ok(Some(
            reply.text.starts_with("* ") && reply.text.ends_with(" EXISTS"),
        ))
    }

    pub(crate) fn done(&mut self) -> Result<(), Error> {
        let Some(tag) = self.idling.take() else {
            return Ok(());
        };
        self.write(b"DONE\r\n")?;
        self.finish(&tag).map(drop)
    }

    pub(crate) fn logout(&mut self) {
        if self.done().is_ok() {
            let _ = self.run(&[Atom("LOGOUT")]);
        }
    }
}

mod recent;
pub(crate) use recent::Head;

#[cfg(test)]
#[path = "mail_imap_tests.rs"]
mod tests;
