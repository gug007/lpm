// The mail of the last 30 days an automation's search finds, so whoever writes
// it sees what would have started a run. It asks Gmail what the listener asks
// it (mail_watch.rs), in the same inbox; mail stays unread and nothing of it is
// kept.
use crate::jobs::event_mail::names_account;
use crate::mail_accounts::{self, Account};
use crate::mail_imap::{self, Head};
use serde::{Deserialize, Serialize};

const DAYS: u64 = 30;
const SHOWN: usize = 3;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct Found {
    from: String,
    subject: String,
    /// When it came, unix milliseconds.
    at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct MailPreview {
    count: usize,
    /// The newest few, newest first.
    emails: Vec<Found>,
    /// The accounts that couldn't be searched, by name.
    unchecked: Vec<String>,
}

struct Searched {
    count: usize,
    heads: Vec<Head>,
}

fn search_account(account: &Account, words: &str) -> Result<Searched, String> {
    let password = account.password().map_err(|t| t.text)?;
    let mut imap = mail_imap::connect(&account.address, &password).map_err(|e| e.text())?;
    let since = (chrono::Utc::now() - chrono::Days::new(DAYS)).date_naive();
    let found = (|| {
        imap.examine_inbox()?;
        let uids = imap.since(since, words)?;
        let newest = &uids[uids.len().saturating_sub(SHOWN)..];
        Ok(Searched {
            count: uids.len(),
            heads: imap.heads(newest)?,
        })
    })();
    imap.logout();
    found.map_err(|e: mail_imap::Error| e.text())
}

fn together(answers: Vec<(String, Result<Searched, String>)>) -> Result<MailPreview, String> {
    let mut all = MailPreview::default();
    let mut problem = None;
    let asked = answers.len();
    for (name, answer) in answers {
        match answer {
            Ok(found) => {
                all.count += found.count;
                all.emails.extend(found.heads.into_iter().map(|h| Found {
                    from: h.from,
                    subject: h.subject,
                    at: h.at,
                }));
            }
            Err(text) => {
                all.unchecked.push(name);
                problem.get_or_insert(text);
            }
        }
    }
    if let Some(problem) = problem.filter(|_| all.unchecked.len() == asked) {
        return Err(problem);
    }
    all.emails.sort_by_key(|e| std::cmp::Reverse(e.at));
    all.emails.truncate(SHOWN);
    Ok(all)
}

/// What of the last 30 days `search` finds in `account`, or in all of them for "".
#[tauri::command(async)]
pub fn mail_search_preview(search: String, account: String) -> Result<MailPreview, String> {
    let (search, account) = (search.trim(), account.trim());
    let accounts: Vec<Account> = mail_accounts::load()
        .into_iter()
        .filter(|a| names_account(account, &a.name, &a.address))
        .collect();
    if accounts.is_empty() {
        return Err(match account {
            "" => "No mail account is connected.".into(),
            named => format!("No mail account here is called {named}."),
        });
    }
    let answers = std::thread::scope(|threads| {
        let asked: Vec<_> = accounts
            .iter()
            .map(|a| (a, threads.spawn(|| search_account(a, search))))
            .collect();
        asked
            .into_iter()
            .map(|(a, answer)| {
                let stopped = || Err("Checking the account stopped unexpectedly.".to_string());
                (a.name.clone(), answer.join().unwrap_or_else(|_| stopped()))
            })
            .collect()
    });
    together(answers)
}

#[cfg(test)]
#[path = "mail_preview_tests.rs"]
mod tests;
