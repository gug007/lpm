// Linear's open issues that carry a label some automation listens for or are
// assigned to you, by condition, for issue_watch.rs. Everyone in a Linear
// workspace is a member, so whoever labelled or assigned it counts.
use crate::issue_watch_state::{Condition, Found, Looked, Trust};
use crate::jobs::event_issues::{Issue, Listen};
use crate::linear::{LinearIssue, Listing};

fn found(i: &LinearIssue) -> Found {
    Found {
        url: i.url.clone(),
        issue: Issue {
            tracker: "linear".into(),
            number: 0,
            identifier: i.identifier.clone(),
            title: crate::untrusted::one_line(&i.title),
            labels: Vec::new(),
            team: i.team().to_string(),
            branch: i.branch_name.clone(),
        },
        at: Some(i.updated_at.clone()).filter(|a| !a.is_empty()),
        trust: Trust::Yes,
        linear_id: i.id.clone(),
    }
}

pub(crate) fn looked(listing: Listing, listen: &Listen) -> Looked {
    let mut looked: Looked = Vec::new();
    for (label, carrying) in listen.labels.iter().zip(&listing.labeled) {
        let found = carrying.iter().map(found).collect();
        looked.push((Condition::Label(label.clone()), found));
    }
    if listen.assigned {
        looked.push((
            Condition::Assigned,
            listing.assigned.iter().map(found).collect(),
        ));
    }
    looked
}
