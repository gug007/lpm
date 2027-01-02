//! An OpenCode conversation kept current from its database. OpenCode writes a
//! message again as it grows, and takes messages away when a turn is undone, so
//! a reading starts over from the first message that changed: the newest, nearly
//! always.
use crate::agent_conversation::{Item, Polled};
use crate::agent_conversation_opencode::{Mark, OpenCodeParser};
use crate::agent_conversation_opencode_agents as agents;
use crate::agent_conversation_source::Source;
use crate::agent_conversation_turn::Context;
use crate::agent_opencode_store::{Row, Session, Stamp, Store, Written};
use std::io;
use std::path::Path;

const FIRST_ROWS: usize = 80;
const GROWTH: usize = 4;

pub(crate) struct Rows {
    session: Session,
    parser: OpenCodeParser,
    read: Vec<Read>,
    /// Where the conversation was cut short when it was opened.
    end: i64,
    /// The newest change read.
    written: Written,
    stamp: Stamp,
    partial: bool,
}

/// A message that was read, and what came before it.
struct Read {
    seq: i64,
    hash: u64,
    before: Mark,
}

impl Rows {
    pub(crate) fn open(path: &Path, want: usize) -> io::Result<Self> {
        let mut limit = FIRST_ROWS;
        loop {
            let rows = Self::newest(path, limit)?;
            if !rows.partial || rows.parser.items().len() >= want {
                return Ok(rows);
            }
            limit = limit.saturating_mul(GROWTH);
        }
    }

    pub(crate) fn open_whole(path: &Path) -> io::Result<Self> {
        Self::newest(path, usize::MAX)
    }

    fn newest(path: &Path, limit: usize) -> io::Result<Self> {
        let session = Session::at(path).ok_or(io::ErrorKind::InvalidInput)?;
        // Taken first, so what's written meanwhile is read at the next poll.
        let stamp = session.stamp();
        let store = session.open()?;
        let directory = store.directory().map_err(io::Error::other)?;
        let end = store.undone_from().map_err(io::Error::other)?;
        let (found, partial) = store.newest(end, limit).map_err(io::Error::other)?;
        let mut rows = Self {
            session: session.clone(),
            parser: OpenCodeParser::new(directory),
            read: Vec::with_capacity(found.len()),
            end,
            written: Written::default(),
            stamp,
            partial,
        };
        rows.feed(&found);
        agents::follow(&store, rows.parser.items_mut()).map_err(io::Error::other)?;
        Ok(rows)
    }

    fn feed(&mut self, rows: &[Row]) {
        for row in rows {
            self.read.push(Read {
                seq: row.seq,
                hash: row.hash,
                before: self.parser.mark(),
            });
            self.parser.feed(row);
            self.written = self.written.newest(row.written);
        }
    }

    fn catch_up(&mut self) -> rusqlite::Result<Polled> {
        let session = self.session.clone();
        let Ok(store) = session.open() else {
            return Err(rusqlite::Error::InvalidQuery);
        };
        if store.undone_from()? != self.end {
            return Ok(Polled::Gone);
        }
        let first = self.read.first().map_or(0, |read| read.seq);
        let Some((at, from)) = self.changed(&store, first)? else {
            if store.count(first, self.end)? != self.read.len() {
                return Ok(Polled::Gone);
            }
            let moved = agents::follow(&store, self.parser.items_mut())?;
            return Ok(if moved { Polled::Grown } else { Polled::Same });
        };
        // Fewer than were read before it: some were taken away.
        if store.count(first, from)? != at {
            return Ok(Polled::Gone);
        }
        let rows = store.between(from, self.end)?;
        if let Some(read) = self.read.get(at) {
            self.parser.back_to(&read.before);
        }
        self.read.truncate(at);
        self.feed(&rows);
        agents::follow(&store, self.parser.items_mut())?;
        Ok(Polled::Grown)
    }

    /// The first message that isn't as it was read: where it goes among those
    /// read, and in the conversation.
    fn changed(&self, store: &Store, first: i64) -> rusqlite::Result<Option<(usize, i64)>> {
        let written = store.written_since(first, self.end, self.written)?;
        Ok(written.into_iter().find_map(|(seq, hash)| {
            match self.read.binary_search_by_key(&seq, |read| read.seq) {
                Ok(at) if self.read[at].hash == hash => None,
                Ok(at) | Err(at) => Some((at, seq)),
            }
        }))
    }
}

impl Source for Rows {
    fn items(&self) -> &[Item] {
        self.parser.items()
    }

    fn context(&self) -> Option<Context> {
        None
    }

    fn partial(&self) -> bool {
        self.partial
    }

    fn poll(&mut self) -> Polled {
        let stamp = self.session.stamp();
        if stamp == self.stamp {
            return Polled::Same;
        }
        if stamp.gone() {
            return Polled::Gone;
        }
        match self.catch_up() {
            Ok(polled) => {
                self.stamp = stamp;
                polled
            }
            // Busy, or replaced this moment: the next poll looks again.
            Err(_) => Polled::Same,
        }
    }
}

#[cfg(test)]
#[path = "agent_conversation_opencode_rows_tests.rs"]
mod tests;
