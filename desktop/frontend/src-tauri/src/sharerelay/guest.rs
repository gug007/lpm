// One browser guest of a shared tab, as the room (sharerelay.rs) carries it: the
// Noise handshake, then a guest session (peer/guest.rs) over the room's link.
use super::{ConnId, Out, HANDSHAKE_WAIT, POLL};
use crate::peer::{Arrivals, GuestLink, Incoming};
use crate::rt::AppHandle;
use crate::sharenoise;
use std::sync::mpsc::{Receiver, RecvTimeoutError, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// What wakes a browser guest's session when a message for it comes, once the
/// session watches for one.
pub(super) type Wake = Arc<Mutex<Option<Box<dyn Fn() -> bool + Send>>>>;

/// A browser guest's messages, on their way to its session.
pub(super) struct Inbox {
    pub tx: SyncSender<Vec<u8>>,
    pub wake: Wake,
}

/// A browser that just reached the room: the handshake, then its guest session.
pub(super) fn welcome(
    app: AppHandle,
    room: &str,
    private: &[u8],
    conn: ConnId,
    incoming: Receiver<Vec<u8>>,
    wake: Wake,
    out: SyncSender<Out>,
) {
    let accepted = incoming
        .recv_timeout(HANDSHAKE_WAIT)
        .ok()
        .and_then(|first| sharenoise::accept(private, room, &first));
    let Some(accepted) = accepted else {
        let _ = out.send(Out::Close(conn));
        return;
    };
    if out.send(Out::Data(conn, accepted.reply)).is_err() {
        return;
    }
    let link = RelayLink {
        conn,
        session: accepted.session,
        code: accepted.code,
        incoming,
        wake,
        out,
        wait: POLL,
        closed: false,
    };
    crate::peer::serve_relayed(link, app);
}

struct RelayLink {
    conn: ConnId,
    session: sharenoise::Session,
    code: String,
    incoming: Receiver<Vec<u8>>,
    wake: Wake,
    out: SyncSender<Out>,
    wait: Duration,
    closed: bool,
}

/// The room hands a browser guest's messages to its session and wakes it
/// (`forward`), so there is nothing to watch: the loop reads on every pass.
pub(super) struct RelayWatch(pub Wake);

impl Arrivals for RelayWatch {
    fn arrived(&self) -> bool {
        true
    }

    fn resume(&self) {}
}

impl Drop for RelayWatch {
    fn drop(&mut self) {
        self.0.lock().unwrap().take();
    }
}

impl GuestLink for RelayLink {
    fn private(&self) -> bool {
        true
    }

    fn match_code(&self) -> Option<&str> {
        Some(&self.code)
    }

    fn admitted(&mut self) {
        self.session.admit();
    }

    fn set_wait(&mut self, wait: Duration) {
        self.wait = wait;
    }

    fn recv(&mut self) -> Incoming {
        let deadline = Instant::now() + self.wait;
        loop {
            let left = deadline.saturating_duration_since(Instant::now());
            match self.incoming.recv_timeout(left) {
                Ok(message) => match self.session.open(&message) {
                    Ok(Some(frame)) => {
                        return String::from_utf8(frame).map_or(Incoming::Closed, Incoming::Text)
                    }
                    Ok(None) => {}
                    Err(()) => return Incoming::Closed,
                },
                Err(RecvTimeoutError::Timeout) => return Incoming::Idle,
                Err(RecvTimeoutError::Disconnected) => return Incoming::Closed,
            }
        }
    }

    fn recv_now(&mut self) -> Incoming {
        let wait = std::mem::replace(&mut self.wait, Duration::ZERO);
        let got = self.recv();
        self.wait = wait;
        got
    }

    fn watch(&mut self, wake: impl Fn() -> bool + Send + 'static) -> Option<Box<dyn Arrivals>> {
        *self.wake.lock().unwrap() = Some(Box::new(wake));
        Some(Box::new(RelayWatch(self.wake.clone())))
    }

    fn queue_text(&mut self, text: String) -> Result<(), ()> {
        for message in self.session.seal(text.as_bytes())? {
            self.out
                .send(Out::Data(self.conn, message))
                .map_err(|_| ())?;
        }
        Ok(())
    }

    fn flush_out(&mut self) -> Result<(), ()> {
        Ok(())
    }

    fn close_link(&mut self) {
        if !std::mem::replace(&mut self.closed, true) {
            let _ = self.out.send(Out::Close(self.conn));
        }
    }
}

impl Drop for RelayLink {
    fn drop(&mut self) {
        self.close_link();
    }
}
