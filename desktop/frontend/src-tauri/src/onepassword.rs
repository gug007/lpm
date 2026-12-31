// 1Password, through its own command line tool. Signing in belongs to the tool:
// it asks the 1Password app, which asks for Touch ID or the like, and on a server
// it uses a service account's token. lpm only names what it wants.
use crate::osproc;
use serde::{Deserialize, Serialize};
use std::io::Read;
use std::path::Path;
use std::process::Stdio;
use std::time::{Duration, Instant};

#[path = "onepassword_logins.rs"]
pub(crate) mod logins;

const TOOL: &str = "op";
/// Long enough to notice the sign-in 1Password shows and answer it.
const PATIENCE: Duration = Duration::from_secs(90);

#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Miss {
    NoTool,
    SignedOut,
    NotFound,
    Failed(String),
}

pub(crate) fn installed() -> bool {
    crate::sys::which(TOOL)
}

pub(crate) fn read(reference: &str) -> Result<String, Miss> {
    ask(&["read", "--no-newline", reference])
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub id: String,
    pub title: String,
    pub vault: String,
    pub vault_id: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Field {
    pub label: String,
    pub section: String,
    pub reference: String,
    pub secret: bool,
}

#[derive(Deserialize)]
struct Named {
    id: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    label: String,
}

#[derive(Deserialize)]
struct ListedItem {
    id: String,
    title: String,
    vault: Named,
}

#[derive(Deserialize)]
struct WholeItem {
    id: String,
    title: String,
    vault: Named,
    #[serde(default)]
    fields: Vec<ItemField>,
}

/// `value` is there only to leave out a field with nothing in it. It goes no
/// further than this file.
#[derive(Deserialize)]
struct ItemField {
    id: String,
    #[serde(default)]
    label: String,
    #[serde(rename = "type", default)]
    kind: String,
    #[serde(default)]
    value: String,
    section: Option<Named>,
}

pub(crate) fn items() -> Result<Vec<Item>, Miss> {
    items_in(&ask(&["item", "list", "--format", "json"])?)
}

pub(crate) fn fields(item: &str, vault: &str) -> Result<Vec<Field>, Miss> {
    fields_in(&ask(&[
        "item", "get", item, "--vault", vault, "--format", "json",
    ])?)
}

fn items_in(json: &str) -> Result<Vec<Item>, Miss> {
    let listed: Vec<ListedItem> = serde_json::from_str(json).map_err(|_| unreadable())?;
    let mut items: Vec<Item> = listed
        .into_iter()
        .map(|item| Item {
            id: item.id,
            title: item.title,
            vault: item.vault.name,
            vault_id: item.vault.id,
        })
        .collect();
    items.sort_by_key(|item| (item.title.to_lowercase(), item.vault.to_lowercase()));
    Ok(items)
}

fn fields_in(json: &str) -> Result<Vec<Field>, Miss> {
    let item: WholeItem = serde_json::from_str(json).map_err(|_| unreadable())?;
    let base = format!(
        "op://{}/{}",
        part(&item.vault.name, &item.vault.id),
        part(&item.title, &item.id)
    );
    Ok(item
        .fields
        .iter()
        .filter(|field| !field.value.is_empty())
        .map(|field| {
            let label = if field.label.is_empty() {
                &field.id
            } else {
                &field.label
            };
            let (section, inside) = match &field.section {
                Some(s) if !s.label.is_empty() => {
                    (s.label.clone(), format!("{}/", part(&s.label, &s.id)))
                }
                _ => (String::new(), String::new()),
            };
            Field {
                label: label.clone(),
                section,
                reference: format!("{base}/{inside}{}", part(label, &field.id)),
                secret: field.kind == "CONCEALED",
            }
        })
        .collect())
}

/// A reference goes by names, but only ones made of what 1Password takes in one.
fn part<'a>(name: &'a str, id: &'a str) -> &'a str {
    let fits = !name.trim().is_empty()
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ' '));
    if fits {
        name
    } else {
        id
    }
}

fn unreadable() -> Miss {
    Miss::Failed("1Password answered with something lpm can't read.".into())
}

fn ask(args: &[&str]) -> Result<String, Miss> {
    let tool = crate::sys::find_on_path(TOOL).ok_or(Miss::NoTool)?;
    run(&tool, args, PATIENCE)
}

fn run(tool: &Path, args: &[&str], patience: Duration) -> Result<String, Miss> {
    let failed = |e: std::io::Error| Miss::Failed(format!("Couldn't run 1Password's tool: {e}"));
    let mut child = osproc::command(tool)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(failed)?;
    let mut out = child.stdout.take().expect("piped");
    let mut err = child.stderr.take().expect("piped");
    let printed = std::thread::spawn(move || {
        let mut bytes = Vec::new();
        out.read_to_end(&mut bytes).map(|_| bytes)
    });
    let said = std::thread::spawn(move || {
        let mut text = String::new();
        let _ = err.read_to_string(&mut text);
        text
    });
    let deadline = Instant::now() + patience;
    let status = loop {
        match child.try_wait().map_err(failed)? {
            Some(status) => break status,
            None if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(40)),
            None => {
                osproc::kill(child.id());
                let _ = child.wait();
                return Err(Miss::SignedOut);
            }
        }
    };
    if !status.success() {
        return Err(why(&said.join().unwrap_or_default()));
    }
    printed
        .join()
        .ok()
        .and_then(Result::ok)
        .and_then(|bytes| String::from_utf8(bytes).ok())
        .ok_or_else(unreadable)
}

/// What a failure of the tool comes to, from what it printed: "[ERROR] 2026/12/23
/// 10:00:00 could not read secret …".
fn why(said: &str) -> Miss {
    let line = said
        .lines()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .unwrap_or("1Password's tool failed.");
    let line = match line.strip_prefix("[ERROR] ") {
        Some(rest) => rest.splitn(3, ' ').nth(2).unwrap_or(rest),
        None => line,
    };
    let low = said.to_lowercase();
    let says = |parts: &[&str]| parts.iter().any(|part| low.contains(part));
    let missing = says(&[
        "isn't an item",
        "isn't a vault",
        "isn't a field",
        "does not have a field",
        "no item matching",
        "deleted or archived",
    ]);
    let signed_out = says(&[
        "signed in",
        "signin",
        "no accounts configured",
        "desktop app",
        "authorization",
        "session expired",
    ]);
    if missing {
        Miss::NotFound
    } else if signed_out {
        Miss::SignedOut
    } else if says(&["not found", "could not find"]) {
        Miss::NotFound
    } else {
        Miss::Failed(line.to_string())
    }
}

#[cfg(test)]
#[path = "onepassword_tests.rs"]
mod tests;
