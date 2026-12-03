//! Whole transcripts a reader is paging back through. Each page needs the entries
//! from the start of the file, which takes parsing all of it, so the parse is
//! kept and the next page reads only what the agent appended since.
use crate::agent_conversation::{Polled, Reader, Transcript};
use std::io;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

/// Conversations paged back through at once: a pane or two, and a phone.
const KEPT: usize = 3;
/// A transcript nobody paged for this long is let go.
const IDLE: Duration = Duration::from_secs(120);

struct Kept {
    reader: Reader,
    used: Instant,
}

static READERS: LazyLock<Mutex<Vec<Kept>>> = LazyLock::new(|| Mutex::new(Vec::new()));
static SWEEPING: AtomicBool = AtomicBool::new(false);

/// `read` over every entry of `transcript` as it is now.
pub(crate) fn with_whole<T>(
    transcript: Transcript,
    read: impl FnOnce(&Reader) -> T,
) -> io::Result<T> {
    let reader = match take(&transcript).map(|mut reader| (reader.poll(), reader)) {
        Some((Polled::Same | Polled::Grown, reader)) => reader,
        _ => Reader::open_whole(transcript)?,
    };
    let out = read(&reader);
    keep(reader);
    Ok(out)
}

fn take(transcript: &Transcript) -> Option<Reader> {
    let mut kept = READERS.lock().unwrap();
    kept.retain(|kept| kept.used.elapsed() < IDLE);
    let at = kept
        .iter()
        .position(|kept| kept.reader.transcript() == transcript)?;
    Some(kept.swap_remove(at).reader)
}

fn keep(reader: Reader) {
    let mut kept = READERS.lock().unwrap();
    kept.retain(|kept| kept.reader.transcript() != reader.transcript());
    if kept.len() >= KEPT {
        if let Some(oldest) = (0..kept.len()).min_by_key(|&i| kept[i].used) {
            kept.swap_remove(oldest);
        }
    }
    kept.push(Kept {
        reader,
        used: Instant::now(),
    });
    if !SWEEPING.swap(true, Ordering::Relaxed) {
        std::thread::spawn(sweep);
    }
}

/// Lets idle transcripts go while nobody pages, and stops once none is kept.
fn sweep() {
    loop {
        std::thread::sleep(IDLE);
        let mut kept = READERS.lock().unwrap();
        kept.retain(|kept| kept.used.elapsed() < IDLE);
        if kept.is_empty() {
            SWEEPING.store(false, Ordering::Relaxed);
            return;
        }
    }
}

#[cfg(test)]
#[path = "agent_conversation_whole_tests.rs"]
mod tests;
