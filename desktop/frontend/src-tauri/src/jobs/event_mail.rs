// An email arriving in a mail account lpm listens to (mail_watch.rs), for the
// automations that react to it. Any project's automation can, so an email is
// offered to every one of them, and each run is in its own project.
use super::event_happening::{Happening, Mail};
use super::event_runs::{deliver, is_wanted};
use super::events::{EventKind, EventSpec};

/// Whether an automation's `account` ("" for any) is the one called this.
pub(super) fn names_account(account: &str, name: &str, address: &str) -> bool {
    account.is_empty()
        || account.eq_ignore_ascii_case(name)
        || account.eq_ignore_ascii_case(address)
}

/// The searches jobs here want, by the account each names ("" for any).
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct MailWanted {
    wants: Vec<(String, String)>,
}

impl MailWanted {
    pub(super) fn add(&mut self, spec: &EventSpec) {
        let want = (spec.account.clone(), spec.search.clone());
        if !self.wants.contains(&want) {
            self.wants.push(want);
        }
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.wants.is_empty()
    }

    /// What the jobs that would hear of an email in this account search for.
    pub(crate) fn searches_for(&self, name: &str, address: &str) -> Vec<String> {
        let mut out: Vec<String> = Vec::new();
        for (account, search) in &self.wants {
            if names_account(account, name, address) && !out.contains(search) {
                out.push(search.clone());
            }
        }
        out.sort();
        out
    }
}

pub(crate) struct MailNews {
    pub(crate) account: String,
    pub(crate) address: String,
    pub(crate) searches: Vec<String>,
    /// Its Message-ID, or where it is in the mailbox when it has none.
    pub(crate) id: String,
    pub(crate) from: String,
    pub(crate) subject: String,
    pub(crate) date: String,
    pub(crate) body: String,
    pub(crate) url: String,
}

pub(crate) fn mail_received(app: &crate::rt::AppHandle, n: MailNews) {
    if !is_wanted(EventKind::MailReceived) {
        return;
    }
    let mut h = Happening::new(EventKind::MailReceived, "");
    h.summary = format!("an email arrived in {}", n.account);
    h.detail = n.body;
    h.url = n.url;
    h.once = format!("mail:{}:{}", n.address.to_lowercase(), n.id);
    h.mail = Some(Box::new(Mail {
        account: n.account,
        address: n.address,
        searches: n.searches,
        from: n.from,
        subject: n.subject,
        date: n.date,
    }));
    deliver(app, h);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::jobs::events::AtMost;

    fn spec(account: &str, search: &str) -> EventSpec {
        EventSpec {
            kind: EventKind::MailReceived,
            branches: vec![],
            services: vec![],
            from: vec![],
            search: search.into(),
            account: account.into(),
            labels: vec![],
            tracker: String::new(),
            team: String::new(),
            at_most: AtMost::Commit,
        }
    }

    #[test]
    fn an_account_hears_the_searches_of_jobs_that_name_it_or_none() {
        let mut wanted = MailWanted::default();
        wanted.add(&spec("", "from:northwind"));
        wanted.add(&spec("Work", "label:urgent"));
        wanted.add(&spec("me@gmail.com", ""));
        wanted.add(&spec("", "from:northwind"));
        assert_eq!(
            wanted.searches_for("Personal", "me@gmail.com"),
            vec!["".to_string(), "from:northwind".to_string()]
        );
        assert_eq!(
            wanted.searches_for("work", "me@company.com"),
            vec!["from:northwind".to_string(), "label:urgent".to_string()]
        );
    }
}
