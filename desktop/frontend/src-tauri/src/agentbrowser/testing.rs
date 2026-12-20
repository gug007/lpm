// A project's agent browser for a test, on a throwaway profile, with no project.
use super::{byport, gateway, signin, Slot, SlotState, Tab};
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub(crate) struct TestBrowser {
    pub(super) slot: Arc<Slot>,
    dir: tempfile::TempDir,
}

impl TestBrowser {
    pub fn new() -> TestBrowser {
        let dir = tempfile::tempdir().unwrap();
        let slot = slot_on_gateway(dir.path());
        TestBrowser { slot, dir }
    }

    /// The port agents connect to.
    pub fn port(&self) -> u16 {
        self.slot.port
    }

    /// A GET as an agent's tool makes it, patient enough for a cold Chrome
    /// start.
    pub fn get(&self, path: &str) -> String {
        byport::http_within(self.port(), path, Duration::from_secs(30)).expect("Chrome answers")
    }

    pub fn signin(&self, url: &str) -> signin::Signin {
        signin::apart(&self.slot, url, &self.signins()).unwrap()
    }

    /// Where its private sign-in browsers keep their profiles.
    pub fn signins(&self) -> std::path::PathBuf {
        self.dir.path().join("signins")
    }

    pub fn tab(&self, url: &str) -> Box<dyn Tab> {
        let (reach, _) = self.slot.ensure(None).unwrap();
        reach.tab(&reach.open(url, true).unwrap(), None).unwrap()
    }
}

/// Closes the test's Chrome even when an assertion fails first.
impl Drop for TestBrowser {
    fn drop(&mut self) {
        self.slot.stop();
    }
}

pub(super) fn slot_on_gateway(dir: &Path) -> Arc<Slot> {
    let listener = gateway::bind(None).unwrap();
    let port = listener.local_addr().unwrap().port();
    let slot = Arc::new(Slot {
        owner: "test".into(),
        dir: dir.join("profile"),
        port,
        launch: Mutex::new(()),
        state: Mutex::new(SlotState::default()),
    });
    gateway::serve(listener, slot.clone());
    slot
}
