use super::*;
use std::io::Cursor;

/// A server that says `script` whatever it's sent, keeping what it was sent.
pub(super) struct Script {
    said: Cursor<Vec<u8>>,
    sent: Vec<u8>,
}

impl Read for Script {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        let n = self.said.read(buf)?;
        if n == 0 && !buf.is_empty() {
            return Err(io::ErrorKind::WouldBlock.into());
        }
        Ok(n)
    }
}

impl Write for Script {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.sent.extend_from_slice(buf);
        Ok(buf.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

pub(super) fn imap(script: &str) -> Imap<Script> {
    Imap::new(Script {
        said: Cursor::new(script.as_bytes().to_vec()),
        sent: Vec::new(),
    })
}

pub(super) fn sent(imap: &Imap<Script>) -> String {
    String::from_utf8_lossy(&imap.io.get_ref().sent).into_owned()
}

#[test]
fn signing_in_quotes_what_it_sends() {
    let mut ok = imap("* OK Gimap ready\r\na1 OK me@gmail.com authenticated (Success)\r\n");
    ok.greeting().unwrap();
    ok.login("me@gmail.com", "qhtz\"wmvr").unwrap();
    assert_eq!(sent(&ok), "a1 LOGIN \"me@gmail.com\" \"qhtz\\\"wmvr\"\r\n");
}

fn refusal(said: &str) -> Error {
    let mut imap = imap(&format!("a1 NO {said}\r\n"));
    imap.login("me@gmail.com", "wrong").unwrap_err()
}

#[test]
fn a_password_gmail_turns_down_asks_for_a_new_one() {
    for said in [
        "[AUTHENTICATIONFAILED] Invalid credentials (Failure)",
        "[ALERT] Invalid credentials (Failure)",
        "[ALERT] Application-specific password required: https://support.google.com/accounts/answer/185833 (Failure)",
    ] {
        let error = refusal(said);
        assert!(matches!(error, Error::WrongPassword), "{said}: {error:?}");
        assert_eq!(
            error.text(),
            "Gmail didn't accept the app password. Make a new one and sign in again."
        );
    }
}

#[test]
fn a_sign_in_refused_for_another_reason_keeps_gmails_words() {
    for said in [
        "[ALERT] Too many simultaneous connections. (Failure)",
        "[UNAVAILABLE] Temporary System Error",
        "[ALERT] Your account is not enabled for IMAP use. (Failure)",
    ] {
        let error = refusal(said);
        assert!(matches!(error, Error::Refused(_)), "{said}: {error:?}");
        assert_eq!(error.text(), format!("Gmail said: {said}"));
    }
}

#[test]
fn text_that_cant_be_quoted_waits_for_the_server_to_go_ahead() {
    let mut imap = imap("+ go ahead\r\n* SEARCH 7\r\na1 OK SEARCH completed\r\n");
    assert_eq!(imap.matching(&[7, 8], "subject:café").unwrap(), vec![7]);
    assert_eq!(
        sent(&imap),
        "a1 UID SEARCH CHARSET UTF-8 UID 7,8 X-GM-RAW {13}\r\nsubject:café\r\n"
    );
}

#[test]
fn the_inbox_is_opened_read_only_and_its_newest_mail_taken_stock_of() {
    let mut imap = imap(
        "* FLAGS (\\Answered \\Seen)\r\n* OK [UIDVALIDITY 3857529045] UIDs valid.\r\n* 412 EXISTS\r\n* OK [UIDNEXT 4392] Predicted next UID.\r\na1 OK [READ-ONLY] INBOX selected. (Success)\r\n",
    );
    let inbox = imap.examine_inbox().unwrap();
    assert_eq!((inbox.validity, inbox.last), (3857529045, 4391));
    assert_eq!(sent(&imap), "a1 EXAMINE INBOX\r\n");
}

#[test]
fn only_mail_after_the_last_seen_counts() {
    let mut imap = imap("* SEARCH 4391 4393 4392\r\na1 OK SEARCH completed (Success)\r\n");
    assert_eq!(imap.after(4391).unwrap(), vec![4392, 4393]);
    assert_eq!(sent(&imap), "a1 UID SEARCH UID 4392:*\r\n");
}

#[test]
fn a_fetch_peeks_and_takes_the_message_out_of_its_literal() {
    let message = "Subject: Invoice\r\n\r\nHi\r\n";
    let mut imap = imap(&format!(
        "* 12 FETCH (UID 4392 BODY[]<0> {{{}}}\r\n{message})\r\na1 OK Success\r\n",
        message.len()
    ));
    assert_eq!(imap.fetch(4392).unwrap().unwrap(), message.as_bytes());
    assert_eq!(sent(&imap), "a1 UID FETCH 4392 (BODY.PEEK[]<0.262144>)\r\n");
}

#[test]
fn idling_hands_back_on_a_quiet_spell_and_hears_new_mail() {
    let mut imap = imap("+ idling\r\n* 413 EXI");
    imap.idle().unwrap();
    assert!(imap.news().unwrap().is_none());
    imap.io.get_mut().said =
        Cursor::new(b"STS\r\n* 3 FETCH (FLAGS ())\r\na1 OK IDLE terminated\r\n".to_vec());
    assert_eq!(imap.news().unwrap(), Some(true));
    assert_eq!(imap.news().unwrap(), Some(false));
    imap.done().unwrap();
    assert_eq!(sent(&imap), "a1 IDLE\r\nDONE\r\n");
}

#[test]
fn a_closed_connection_is_an_error_not_a_quiet_spell() {
    let mut imap = imap("* BYE Session expired\r\n");
    assert!(matches!(imap.news(), Err(Error::Broken(_))));
}
