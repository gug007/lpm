// Lets a link's loop sleep until there is something to do, instead of reading
// with a short timeout around the clock: its outbound queue wakes it when a
// frame is queued for the other end, and an `InboundWatch` wakes it when the
// other end sends something. An idle link then wakes about once a second.
use std::io;
use std::net::{Shutdown, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::thread::Thread;
use std::time::{Duration, Instant};

/// How long an idle link sleeps between its own checks (silence, revocation).
pub(crate) const IDLE_TICK: Duration = Duration::from_secs(1);
/// How long the watch blocks before checking whether its link is gone. Dropping
/// the watch ends its read, which wakes it sooner and leaves the link free to
/// write its goodbye.
const WATCH_TICK: Duration = Duration::from_secs(5);

/// Whether a read that failed with `kind` just found nothing there yet. Windows
/// names a read's own timeout as every other system names a link that died.
pub(crate) fn nothing_yet(kind: io::ErrorKind) -> bool {
    match kind {
        io::ErrorKind::WouldBlock | io::ErrorKind::Interrupted => true,
        io::ErrorKind::TimedOut => cfg!(windows),
        _ => false,
    }
}

/// Queued in place of a frame to wake the loop. No frame is ever empty.
pub(crate) const WAKE: String = String::new();

/// A thread watching a link's socket for bytes from the other end while the
/// loop sleeps. The loop reads them itself, with the socket non-blocking, then
/// calls `resume`.
pub(crate) struct InboundWatch {
    arrived: Arc<AtomicBool>,
    stop: Arc<AtomicBool>,
    resume: Sender<()>,
    /// The handle the thread reads: on Windows a read timeout belongs to one
    /// handle, not to every clone of the socket.
    tcp: Arc<TcpStream>,
}

impl InboundWatch {
    /// Watch `tcp`, calling `wake` and unparking the calling thread when bytes
    /// come; `wake` returns false once the loop is gone. It starts parked.
    pub(crate) fn start(
        tcp: &TcpStream,
        wake: impl Fn() -> bool + Send + 'static,
    ) -> io::Result<Self> {
        let tcp = Arc::new(tcp.try_clone()?);
        tcp.set_read_timeout(Some(WATCH_TICK))?;
        let arrived = Arc::new(AtomicBool::new(false));
        let stop = Arc::new(AtomicBool::new(false));
        let (resume, parked) = mpsc::channel();
        let (seen, done, owner) = (arrived.clone(), stop.clone(), std::thread::current());
        let watched = tcp.clone();
        std::thread::Builder::new()
            .name("link-watch".into())
            .spawn(move || watch(watched, seen, done, parked, owner, wake))?;
        Ok(Self {
            arrived,
            stop,
            resume,
            tcp,
        })
    }

    /// Whether the other end sent something since the last call.
    pub(crate) fn arrived(&self) -> bool {
        self.arrived.swap(false, Ordering::AcqRel)
    }

    /// Watch again, once the loop has read all there was and its socket is
    /// blocking again. Any read timeout the loop set is put back.
    pub(crate) fn resume(&self) {
        let _ = self.tcp.set_read_timeout(Some(WATCH_TICK));
        let _ = self.resume.send(());
    }
}

impl Drop for InboundWatch {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Release);
        let _ = self.tcp.shutdown(Shutdown::Read);
        #[cfg(windows)]
        cancel_blocked_read(&self.tcp);
    }
}

/// On Windows the shutdown only ends reads that start after it; one already
/// blocked has to be cancelled.
#[cfg(windows)]
fn cancel_blocked_read(tcp: &TcpStream) {
    use std::os::windows::io::AsRawSocket;
    unsafe {
        windows_sys::Win32::System::IO::CancelIoEx(tcp.as_raw_socket() as _, std::ptr::null());
    }
}

fn watch(
    tcp: Arc<TcpStream>,
    arrived: Arc<AtomicBool>,
    stop: Arc<AtomicBool>,
    parked: Receiver<()>,
    owner: Thread,
    wake: impl Fn() -> bool,
) {
    let mut byte = [0u8; 1];
    while parked.recv().is_ok() {
        loop {
            if stop.load(Ordering::Acquire) {
                return;
            }
            match tcp.peek(&mut byte) {
                Err(e) if nothing_yet(e.kind()) => {}
                _ => break,
            }
        }
        if stop.load(Ordering::Acquire) {
            return;
        }
        arrived.store(true, Ordering::Release);
        let alive = wake();
        owner.unpark();
        if !alive {
            return;
        }
    }
}

/// When a link sends what it has queued. The first frame after a quiet spell
/// goes at once; while frames keep coming they go out together, at most once
/// per `gap`, as the link's old fixed-cadence loop sent them. For a moment after
/// the other end sends something (`hurry`), each frame goes at once, so the echo
/// of a keystroke isn't held behind output that was already streaming.
pub(crate) struct Pace {
    gap: Duration,
    pending: bool,
    sent_at: Option<Instant>,
    hurry_until: Option<Instant>,
}

pub(crate) enum Woke<T = String> {
    Frame(T),
    Tick,
    Gone,
}

impl Pace {
    pub(crate) fn new(gap: Duration) -> Self {
        Self {
            gap,
            pending: false,
            sent_at: None,
            hurry_until: None,
        }
    }

    pub(crate) fn wrote(&mut self) {
        self.pending = true;
    }

    pub(crate) fn hurry(&mut self, now: Instant, span: Duration) {
        let until = now + span;
        self.hurry_until = Some(self.hurry_until.map_or(until, |t| t.max(until)));
    }

    /// Whether frames go out at once just now.
    pub(crate) fn hurrying(&self, now: Instant) -> bool {
        self.hurry_until.is_some_and(|until| now < until)
    }

    /// Whether what was written goes out now.
    pub(crate) fn due(&mut self, now: Instant) -> bool {
        if !self.pending || self.held_until(now).is_some_and(|until| now < until) {
            return false;
        }
        self.pending = false;
        self.sent_at = Some(now);
        true
    }

    fn held_until(&self, now: Instant) -> Option<Instant> {
        if !self.pending || self.hurry_until.is_some_and(|until| now < until) {
            return None;
        }
        self.sent_at.map(|sent| sent + self.gap)
    }

    /// Sleep until a frame is queued, the other end sends something, held
    /// frames are due, or `IDLE_TICK` passes. While frames are held the queue
    /// doesn't wake the loop, so a burst costs one wakeup per `gap`.
    pub(crate) fn wait<T>(&self, queue: &Receiver<T>) -> Woke<T> {
        let now = Instant::now();
        if let Some(until) = self.held_until(now) {
            if until > now {
                std::thread::park_timeout(until - now);
            }
            return Woke::Tick;
        }
        match queue.recv_timeout(IDLE_TICK) {
            Ok(frame) => Woke::Frame(frame),
            Err(RecvTimeoutError::Timeout) => Woke::Tick,
            Err(RecvTimeoutError::Disconnected) => Woke::Gone,
        }
    }
}

#[cfg(test)]
#[path = "linkwatch_tests.rs"]
mod tests;
