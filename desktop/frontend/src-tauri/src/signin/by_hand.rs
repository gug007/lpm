// The person signs in themselves where the project's agents browse. lpm notes
// what they sign in with, to offer to save it, and brings the site back when
// they lost its window or closed it.
use super::approval::Request;
use crate::agentbrowser::{self, ForPerson};
use crate::logins::capture::{self, Seen, Watch};

pub(super) struct ByHand {
    page: ForPerson,
    watch: Option<Watch>,
    /// Seen in a tab they closed since.
    before: Option<Seen>,
}

impl ByHand {
    pub fn open(req: &Request) -> Result<ByHand, String> {
        let (page, tab) = agentbrowser::open_for_person(&req.project, &req.url)?;
        Ok(ByHand {
            page,
            watch: tab.map(capture::watch),
            before: None,
        })
    }

    /// Bring the site forward, opening it again if it was closed.
    pub fn show(&mut self) -> Result<(), String> {
        if let Some(tab) = self.page.show()? {
            self.before = self.take();
            self.watch = Some(capture::watch(tab));
        }
        Ok(())
    }

    /// Stop watching, leaving the tab open, and hand over what was seen.
    pub fn finish(mut self) -> Option<Seen> {
        self.take()
    }

    fn take(&mut self) -> Option<Seen> {
        let now = self.watch.take().map(Watch::finish);
        match (self.before.take(), now) {
            (Some(before), Some(now)) if now.password.is_empty() => Some(before),
            (before, now) => now.or(before),
        }
    }
}
