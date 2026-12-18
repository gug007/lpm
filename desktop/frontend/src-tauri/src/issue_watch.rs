// Issues getting a label or being assigned to you, for the automations that
// react to it (jobs/event_issues.rs). While some automation listens, each
// repository it covers is asked every two minutes through `gh`
// (issue_watch_github.rs) or `glab` (issue_watch_gitlab.rs), and Linear with
// the key in the system's secret store (linear.rs). What matches at the first
// look only takes stock, so a label put on before lpm was watching says
// nothing. Anyone may file an issue, and a run acts with your permissions, so
// on GitHub and GitLab a label counts only when you, someone with write access
// or a bot put it on.
use crate::issue_watch_state::{fresh_news, News, Seen};
use crate::jobs::event_issues::{issue_news, IssueNews, IssuesWanted, Listen};
use crate::jobs::event_runs;
use crate::repo_watch::{listeners, local_repos, Checkout, Turn, TICK};
use crate::rt::AppHandle;
use chrono::Utc;
use std::collections::{HashMap, HashSet};
use std::time::Instant;

const LINEAR_SOURCE: &str = "linear";

pub fn start(app: AppHandle) {
    let _ = std::thread::Builder::new()
        .name("issue-watch".into())
        .spawn(move || {
            let mut watch = IssueWatch::default();
            loop {
                std::thread::sleep(TICK);
                let wanted = event_runs::issues_wanted();
                if wanted.any() {
                    watch.tick(&app, &wanted, Instant::now());
                } else {
                    watch = IssueWatch::default();
                }
            }
        });
}

#[derive(Default)]
struct IssueWatch {
    sources: HashMap<String, Watched>,
}

struct Watched {
    seen: Seen,
    turn: Turn,
    /// Who the tracker says you are, once a look has told.
    me: String,
}

impl IssueWatch {
    fn tick(&mut self, app: &AppHandle, wanted: &IssuesWanted, now: Instant) {
        let mut live: HashSet<String> = HashSet::new();
        if wanted.repos.any() {
            for (id, checkouts) in local_repos().iter() {
                let families = listeners(checkouts, |project| wanted.wants(project));
                if families.is_empty() {
                    continue;
                }
                live.insert(id.clone());
                self.look_at(id, now, |watched| {
                    poll_repo(app, watched, checkouts, &families, &wanted.repos)
                });
            }
        }
        if wanted.linear.any() && crate::secrets::has(crate::secrets::LINEAR_API_KEY) {
            live.insert(LINEAR_SOURCE.to_string());
            self.look_at(LINEAR_SOURCE, now, |watched| {
                poll_linear(app, watched, &wanted.linear)
            });
        }
        self.sources.retain(|id, _| live.contains(id));
    }

    /// `poll`s a source when it's its turn.
    fn look_at(&mut self, id: &str, now: Instant, poll: impl FnOnce(&mut Watched) -> bool) {
        let watched = self
            .sources
            .entry(id.to_string())
            .or_insert_with(|| Watched {
                seen: Seen::default(),
                turn: Turn::new(now),
                me: String::new(),
            });
        if watched.turn.due(now) {
            let ok = poll(watched);
            watched.turn.asked(ok, now);
        }
    }
}

fn poll_repo(
    app: &AppHandle,
    watched: &mut Watched,
    checkouts: &[Checkout],
    families: &[String],
    listen: &Listen,
) -> bool {
    let cwd = checkouts
        .first()
        .map(|c| c.root.as_str())
        .unwrap_or_default();
    let gitlab = crate::githost::gitlab(cwd);
    let looked = match &gitlab {
        Some(repo) => crate::issue_watch_gitlab::look(cwd, repo, listen, &mut watched.me),
        None => crate::issue_watch_github::look(cwd, listen, &mut watched.me),
    };
    let Ok(looked) = looked else {
        return false;
    };
    let me = &watched.me;
    let news = fresh_news(
        &mut watched.seen,
        looked,
        Utc::now(),
        |condition, found| match &gitlab {
            Some(repo) => crate::issue_watch_gitlab::confirm(cwd, repo, condition, found, me),
            None => crate::issue_watch_github::confirm(cwd, found),
        },
    );
    for n in news {
        let detail = crate::issues::discussion(cwd, n.found.issue.number)
            .map(|d| crate::issues::event_text(&n.found.issue.name(), &d))
            .unwrap_or_default();
        for family in families {
            announce(app, family, &n, &detail);
        }
    }
    true
}

fn poll_linear(app: &AppHandle, watched: &mut Watched, listen: &Listen) -> bool {
    let Some(key) = crate::linear::key() else {
        return false;
    };
    let Ok(listing) = crate::linear::listing(&key, &listen.labels, listen.assigned) else {
        return false;
    };
    let looked = crate::issue_watch_linear::looked(listing, listen);
    let news = fresh_news(&mut watched.seen, looked, Utc::now(), |_, found| {
        Some((found.at.clone()?, true))
    });
    for n in news {
        let detail = crate::linear::discussion(&key, &n.found.linear_id)
            .map(|d| crate::issues::event_text(&n.found.issue.name(), &d))
            .unwrap_or_default();
        announce(app, "", &n, &detail);
    }
    true
}

fn announce(app: &AppHandle, project: &str, n: &News, detail: &str) {
    issue_news(
        app,
        IssueNews {
            project: project.to_string(),
            issue: n.found.issue.clone(),
            change: n.change.clone(),
            url: n.found.url.clone(),
            at: n.at.clone(),
            detail: detail.to_string(),
        },
    );
}
