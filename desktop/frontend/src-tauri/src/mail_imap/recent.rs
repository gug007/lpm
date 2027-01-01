// The inbox's mail since a day that a Gmail search finds, and the lines that
// name each message.
use super::{searched, uid_set, Arg, Error, Imap, Reply};
use crate::mail_message;
use chrono::{DateTime, NaiveDate};
use std::io::{Read, Write};
use Arg::{Atom, Text};

#[derive(Debug, PartialEq)]
pub(crate) struct Head {
    /// Who sent it: their name, or the address of one who gives none.
    pub(crate) from: String,
    pub(crate) subject: String,
    /// When it came, unix milliseconds.
    pub(crate) at: i64,
}

impl<S: Read + Write> Imap<S> {
    /// The UIDs of what came since `day` and Gmail's search `words` finds, oldest
    /// first; all of it when there are no words.
    pub(crate) fn since(&mut self, day: NaiveDate, words: &str) -> Result<Vec<u32>, Error> {
        let day = day.format("%-d-%b-%Y").to_string();
        let mut args = vec![Atom("UID"), Atom("SEARCH")];
        if !words.is_ascii() {
            args.extend([Atom("CHARSET"), Atom("UTF-8")]);
        }
        args.extend([Atom("SINCE"), Atom(&day)]);
        if !words.is_empty() {
            args.extend([Atom("X-GM-RAW"), Text(words)]);
        }
        let mut uids = searched(&self.run(&args)?);
        uids.sort_unstable();
        uids.dedup();
        Ok(uids)
    }

    /// Who sent each of `uids`, its subject and when it came, newest first, without
    /// marking any read.
    pub(crate) fn heads(&mut self, uids: &[u32]) -> Result<Vec<Head>, Error> {
        if uids.is_empty() {
            return Ok(Vec::new());
        }
        let set = uid_set(uids);
        let replies = self.run(&[
            Atom("UID"),
            Atom("FETCH"),
            Atom(&set),
            Atom("(INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)])"),
        ])?;
        let mut heads: Vec<Head> = replies.iter().filter_map(head).collect();
        heads.sort_by_key(|h| std::cmp::Reverse(h.at));
        Ok(heads)
    }
}

fn head(reply: &Reply) -> Option<Head> {
    let message = mail_message::read(reply.literals.first()?);
    Some(Head {
        from: match message.from.split_once(" <") {
            Some((name, _)) => name.to_string(),
            None => message.from,
        },
        subject: message.subject,
        at: came(&reply.text)?,
    })
}

/// `INTERNALDATE " 9-Dec-2026 08:12:00 +0000"` in a reply.
fn came(text: &str) -> Option<i64> {
    let said = text
        .split_once("INTERNALDATE \"")?
        .1
        .split('"')
        .next()?
        .trim();
    DateTime::parse_from_str(said, "%d-%b-%Y %H:%M:%S %z")
        .ok()
        .map(|at| at.timestamp_millis())
}

#[cfg(test)]
#[path = "recent_tests.rs"]
mod tests;
