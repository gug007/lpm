//! What a command run on this computer (exec_here.rs) prints, for the menu in the
//! app as well: its end goes there twice a second at most, so that a command that
//! prints a lot isn't slowed by it.

use crate::statussock::{self, net::UnixStream};
use std::io::{IsTerminal, Read, Write};
use std::sync::mpsc::{sync_channel, Sender, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::Duration;

const EACH: Duration = Duration::from_millis(500);

/// Whether what is printed can pass through this process: a terminal stays the
/// command's own, for its colors.
pub fn can() -> bool {
    !std::io::stdout().is_terminal() && !std::io::stderr().is_terminal()
}

/// Whether stdout and stderr end up in one place, where their order matters.
#[cfg(unix)]
pub fn is_one_place() -> bool {
    let place = |fd| unsafe {
        let mut stat: libc::stat = std::mem::zeroed();
        (libc::fstat(fd, &mut stat) == 0).then_some((stat.st_dev, stat.st_ino))
    };
    place(1).is_some_and(|out| place(2) == Some(out))
}

#[cfg(not(unix))]
pub fn is_one_place() -> bool {
    false
}

struct Told {
    /// How much of the end of it the app shows.
    shows: usize,
    news: Mutex<Vec<u8>>,
    /// None once the app has heard the last of it.
    app: Mutex<Option<UnixStream>>,
}

impl Told {
    /// Tell the app what is new. False once it hears no more.
    fn tell(&self, last: bool) -> bool {
        let mut app = self.app.lock().unwrap();
        let Some(to) = app.as_mut() else {
            return false;
        };
        let news = std::mem::take(&mut *self.news.lock().unwrap());
        let end = &news[news.len().saturating_sub(self.shows)..];
        let line = format!("out {}\n", statussock::hex_encode(end));
        let heard = end.is_empty() || to.write_all(line.as_bytes()).is_ok();
        if last || !heard {
            *app = None;
        }
        heard
    }
}

#[derive(Clone)]
pub struct Tell {
    told: Arc<Told>,
    ready: SyncSender<()>,
}

impl Tell {
    pub fn to(app: &UnixStream, shows: usize) -> std::io::Result<Tell> {
        let told = Arc::new(Told {
            shows,
            news: Mutex::default(),
            app: Mutex::new(Some(app.try_clone()?)),
        });
        let (ready, news) = sync_channel(1);
        let tell = Tell {
            told: told.clone(),
            ready,
        };
        // Let more gather each time.
        std::thread::spawn(move || {
            while news.recv().is_ok() {
                std::thread::sleep(EACH);
                if !told.tell(false) {
                    break;
                }
            }
        });
        Ok(tell)
    }

    fn add(&self, bytes: &[u8]) {
        let mut news = self.told.news.lock().unwrap();
        news.extend_from_slice(bytes);
        if news.len() > 2 * self.told.shows {
            let from = news.len() - self.told.shows;
            news.drain(..from);
        }
        drop(news);
        let _ = self.ready.try_send(());
    }

    /// Tell the rest, and nothing after it: what the command left running may
    /// print on, while the app hears other things.
    pub fn ends(self) {
        self.told.tell(true);
    }
}

/// Write what comes out of `pipe` to `out`, or send it as `kept` without one, and
/// tell it, until the pipe ends or nobody listens here: the command hears that then,
/// as it would have without this in between.
pub fn pass_on(
    mut pipe: impl Read,
    mut out: Option<Box<dyn Write + Send>>,
    kept: Sender<Vec<u8>>,
    tell: Option<Tell>,
) {
    let mut buf = vec![0u8; 64 * 1024];
    while let Ok(n @ 1..) = pipe.read(&mut buf) {
        let bytes = &buf[..n];
        if let Some(tell) = &tell {
            tell.add(bytes);
        }
        let went = match &mut out {
            Some(out) => out.write_all(bytes).and_then(|_| out.flush()).is_ok(),
            None => kept.send(bytes.to_vec()).is_ok(),
        };
        if !went {
            break;
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use crate::exec_output::unhex;

    const SHOWS: usize = 64 * 1024;

    /// The app's side: each time it was told something, until the end.
    fn hears(mut app: UnixStream) -> std::thread::JoinHandle<Vec<Vec<u8>>> {
        std::thread::spawn(move || {
            let mut said = String::new();
            app.read_to_string(&mut said).unwrap();
            said.lines()
                .map(|line| unhex(line.strip_prefix("out ").unwrap()))
                .collect()
        })
    }

    #[test]
    fn a_lot_at_once_is_told_as_its_end() {
        let (app, here) = UnixStream::pair().unwrap();
        let hears = hears(app);
        let tell = Tell::to(&here, SHOWS).unwrap();
        drop(here);
        for _ in 0..100 {
            tell.add(&[b'x'; 8192]);
        }
        tell.add(b"end");
        let late = tell.clone();
        tell.ends();
        late.add(b"after it");
        drop(late);
        let told = hears.join().unwrap();
        assert!(told.len() <= 3, "{} times", told.len());
        assert!(told.iter().all(|bytes| bytes.len() <= SHOWS));
        assert!(told.last().unwrap().ends_with(b"xend"));
    }

    #[test]
    fn a_command_nobody_listens_to_is_not_read_on() {
        struct Closed;
        impl Write for Closed {
            fn write(&mut self, _: &[u8]) -> std::io::Result<usize> {
                Err(std::io::ErrorKind::BrokenPipe.into())
            }
            fn flush(&mut self) -> std::io::Result<()> {
                Ok(())
            }
        }
        let kept = std::sync::mpsc::channel().0;
        pass_on(std::io::repeat(b'x'), Some(Box::new(Closed)), kept, None);
    }
}
