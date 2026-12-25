// Cancel while lpm types a login in. The person's answer arrives on another
// thread, so it flips this switch: from then on nothing reaches the page, and
// the page closes under whatever lpm is waiting on in it.
use crate::agentbrowser::{Closer, Tab};
use serde_json::Value;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

#[derive(Default)]
struct Held {
    stopped: bool,
    close: Option<Closer>,
}

#[derive(Clone, Default)]
pub struct Stop(Arc<Mutex<Held>>);

impl Stop {
    fn held(&self) -> MutexGuard<'_, Held> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn stop(&self) {
        let close = {
            let mut held = self.held();
            held.stopped = true;
            held.close.take()
        };
        if let Some(close) = close {
            std::thread::spawn(close);
        }
    }

    pub fn stopped(&self) -> bool {
        self.held().stopped
    }

    /// Have a stop run `close` too, until what comes back is dropped.
    pub fn closes(&self, close: Closer) -> Closes {
        let mut held = self.held();
        if held.stopped {
            drop(held);
            close();
        } else {
            held.close = Some(close);
        }
        Closes(self.clone())
    }
}

pub struct Closes(Stop);

impl Drop for Closes {
    fn drop(&mut self) {
        self.0.held().close = None;
    }
}

/// A tab nothing more reaches once it's stopped.
pub(super) struct Stoppable<'a> {
    pub tab: &'a mut dyn Tab,
    pub stop: &'a Stop,
}

impl Tab for Stoppable<'_> {
    fn call(&mut self, method: &str, params: Value) -> Result<Value, String> {
        if self.stop.stopped() {
            return Err("the sign-in was cancelled".into());
        }
        self.tab.call(method, params)
    }

    fn events(&mut self, wait: Duration) -> Vec<Value> {
        self.tab.events(wait)
    }

    fn close(self: Box<Self>) {}

    fn stopped(&self) -> bool {
        self.stop.stopped()
    }

    fn lets_agents_in(&self) -> bool {
        self.tab.lets_agents_in()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::channel;

    #[test]
    fn a_stop_closes_the_page_once_and_only_while_lpm_is_on_it() {
        let (tx, closed) = channel();
        let close = |tx: &std::sync::mpsc::Sender<()>| -> Closer {
            let tx = tx.clone();
            Box::new(move || tx.send(()).unwrap())
        };
        let stop = Stop::default();
        drop(stop.closes(close(&tx)));
        let held = stop.closes(close(&tx));
        assert!(!stop.stopped());
        stop.stop();
        stop.stop();
        assert!(stop.stopped());
        closed.recv_timeout(Duration::from_secs(5)).unwrap();
        drop(held);
        let _late = stop.closes(close(&tx));
        closed
            .try_recv()
            .expect("a page opened after the stop closes at once");
        drop(tx);
        drop(stop);
    }
}
