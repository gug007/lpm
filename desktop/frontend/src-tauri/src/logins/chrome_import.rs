// "Import from Chrome": the file Chrome's Password Manager exports, read when
// the person picks it, and the logins they tick saved for the project. lpm
// never reads Chrome's own password store, and the page never sees a password:
// it gets each login's site and username.

use super::activity::{self, Entry as Act};
use super::{Code, NewLogin, Rule, Share};
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri_plugin_dialog::DialogExt;
use zeroize::Zeroizing;

const MAX_BYTES: u64 = 20 * 1024 * 1024;
const NOT_PASSWORDS: &str =
    "That isn't a file Chrome's Password Manager exported: it has no url, username and password columns.";
pub const PASSWORD_SETTINGS: &str = "chrome://password-manager/settings";

pub(super) struct Entry {
    pub site: String,
    pub username: String,
    pub password: Zeroizing<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportRow {
    site: String,
    username: String,
    /// The project already keeps a login for this site and username.
    saved: bool,
    /// The project's agents have been to the site.
    used: bool,
    sensitive: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChromeFile {
    token: String,
    name: String,
    rows: Vec<ImportRow>,
}

#[derive(Deserialize)]
pub struct ImportPick {
    site: String,
    username: String,
}

/// The file the person picked, by the token the page holds: only that file is
/// read again or deleted.
static PICKED: Mutex<Option<(String, PathBuf)>> = Mutex::new(None);

fn picked() -> std::sync::MutexGuard<'static, Option<(String, PathBuf)>> {
    PICKED.lock().unwrap_or_else(|e| e.into_inner())
}

/// Open Chrome's password settings, where Export passwords is.
#[tauri::command(async)]
pub fn chrome_password_settings() -> Result<(), String> {
    crate::agentbrowser::open_everyday(PASSWORD_SETTINGS)
}

/// Pick the file Chrome exported and list its logins, without their passwords.
/// None when the person closed the picker.
#[tauri::command]
pub async fn chrome_import_pick(
    app: AppHandle,
    project: String,
) -> Result<Option<ChromeFile>, String> {
    let start = dirs::download_dir();
    let path = crate::files::pick_path(app, move |app| {
        let mut builder = app
            .dialog()
            .file()
            .add_filter("Exported passwords", &["csv"])
            .set_title("Choose the file Chrome exported");
        if let Some(dir) = start {
            builder = builder.set_directory(dir);
        }
        builder.blocking_pick_file()
    })
    .await?;
    let Some(path) = path else {
        return Ok(None);
    };
    let read_from = path.clone();
    let rows = tauri::async_runtime::spawn_blocking(move || {
        read(&read_from).map(|entries| rows(&project, &entries))
    })
    .await
    .map_err(|e| e.to_string())??;
    if rows.is_empty() {
        return Err("That file has no website logins in it.".into());
    }
    let token = uuid::Uuid::new_v4().to_string();
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    *picked() = Some((token.clone(), path));
    Ok(Some(ChromeFile { token, name, rows }))
}

/// Save the ticked logins for the project and, when asked, delete the file for
/// good (not to the Trash, where the passwords would stay readable). A login
/// the project already keeps only gets the new password. Email, banking and
/// accounts like them never get Always. How many logins it saved.
#[tauri::command(async)]
pub fn chrome_import_save(
    app: AppHandle,
    project: String,
    token: String,
    picks: Vec<ImportPick>,
    rule: String,
    delete_file: bool,
) -> Result<usize, String> {
    let path = match picked().as_ref() {
        Some((t, path)) if *t == token => path.clone(),
        _ => return Err("Choose the file again: lpm no longer has it open.".into()),
    };
    let wanted: HashSet<(String, String)> =
        picks.into_iter().map(|p| (p.site, p.username)).collect();
    let rule = match rule.as_str() {
        "always" => Rule::Always,
        "touchId" if super::touch_id_here() => Rule::TouchId,
        _ => Rule::Ask,
    };
    let mut saved = 0;
    for entry in read(&path)? {
        if !wanted.contains(&(entry.site.clone(), entry.username.clone())) {
            continue;
        }
        save(&project, entry, rule)?;
        saved += 1;
    }
    if delete_file {
        std::fs::remove_file(&path).map_err(|e| {
            format!(
                "lpm saved {saved} logins but couldn't delete {}: {e}",
                path.display()
            )
        })?;
    }
    *picked() = None;
    let owner = crate::session_memory_scope::memory_owner(&project);
    super::health::sites_changed(&app, &owner);
    Ok(saved)
}

pub(super) fn save(project: &str, entry: Entry, rule: Rule) -> Result<(), String> {
    let rule = match rule {
        Rule::TouchId => Rule::TouchId,
        _ if super::sensitive(&entry.site) && super::touch_id_here() => Rule::TouchId,
        Rule::Always if super::sensitive(&entry.site) => Rule::Ask,
        rule => rule,
    };
    let updated = super::manage::new_password(
        project,
        &entry.site,
        &entry.username,
        entry.password.as_str(),
    )?;
    if !updated {
        super::save(
            project,
            NewLogin {
                site: entry.site.clone(),
                asks: Vec::new(),
                username: entry.username,
                password: entry.password,
                item: None,
                totp: None,
                code: Code::None,
                rule,
                share: Share::Only,
            },
        )?;
    }
    activity::record(Act {
        project,
        site: &entry.site,
        agent: "",
        result: "imported",
        how: "chrome",
        login: "own",
    });
    Ok(())
}

fn rows(project: &str, entries: &[Entry]) -> Vec<ImportRow> {
    let owner = crate::session_memory_scope::memory_owner(project);
    let mut have = HashSet::new();
    let mut used: HashSet<String> = super::sites::read(&owner)
        .into_iter()
        .map(|s| s.site)
        .collect();
    for row in super::sites::list(project) {
        if row.belongs == "none" {
            used.insert(row.site);
        } else if row.belongs == "own" || row.mine {
            have.insert((row.site, row.username));
        }
    }
    let mut rows: Vec<ImportRow> = entries
        .iter()
        .map(|e| ImportRow {
            saved: have.contains(&(e.site.clone(), e.username.clone())),
            used: used.contains(&e.site),
            sensitive: super::sensitive(&e.site),
            site: e.site.clone(),
            username: e.username.clone(),
        })
        .collect();
    rows.sort_by(|a, b| b.used.cmp(&a.used).then_with(|| a.site.cmp(&b.site)));
    rows
}

fn read(path: &Path) -> Result<Vec<Entry>, String> {
    let size = std::fs::metadata(path).map_err(|e| e.to_string())?.len();
    if size > MAX_BYTES {
        return Err(NOT_PASSWORDS.into());
    }
    let bytes = Zeroizing::new(std::fs::read(path).map_err(|e| e.to_string())?);
    let text = std::str::from_utf8(&bytes).map_err(|_| NOT_PASSWORDS.to_string())?;
    parse(text)
}

/// The website logins in an exported passwords file, one per site and
/// username (the last one wins), ordered by site. Rows for apps rather than
/// websites, and rows with no password, are left out.
pub(super) fn parse(text: &str) -> Result<Vec<Entry>, String> {
    let mut records = records(text.trim_start_matches('\u{feff}')).into_iter();
    let header: Vec<String> = records
        .next()
        .unwrap_or_default()
        .iter()
        .map(|h| h.trim().to_ascii_lowercase())
        .collect();
    let column = |name: &str| header.iter().position(|h| h == name);
    let (Some(url), Some(user), Some(pass)) =
        (column("url"), column("username"), column("password"))
    else {
        return Err(NOT_PASSWORDS.into());
    };
    let mut entries: Vec<Entry> = Vec::new();
    for record in records {
        let field = |i: usize| record.get(i).map_or("", |f| f.as_str());
        let address = field(url).trim();
        let web = address.starts_with("https://") || address.starts_with("http://");
        if !web || field(pass).is_empty() {
            continue;
        }
        let site = crate::signin::site_of(address);
        if site.is_empty() {
            continue;
        }
        let username = field(user).trim().to_string();
        entries.retain(|e| !(e.site == site && e.username == username));
        entries.push(Entry {
            site,
            username,
            password: Zeroizing::new(field(pass).to_string()),
        });
    }
    entries.sort_by(|a, b| {
        a.site
            .cmp(&b.site)
            .then_with(|| a.username.cmp(&b.username))
    });
    Ok(entries)
}

/// RFC 4180 records: quoted fields may hold commas, line breaks and `""`.
fn records(text: &str) -> Vec<Vec<Zeroizing<String>>> {
    let mut out = Vec::new();
    let mut record = Vec::new();
    let mut field = Zeroizing::new(String::new());
    let mut quoted = false;
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if quoted {
            match c {
                '"' if chars.peek() == Some(&'"') => {
                    chars.next();
                    field.push('"');
                }
                '"' => quoted = false,
                _ => field.push(c),
            }
            continue;
        }
        match c {
            '"' => quoted = true,
            ',' => record.push(std::mem::take(&mut field)),
            '\n' => {
                record.push(std::mem::take(&mut field));
                out.push(std::mem::take(&mut record));
            }
            '\r' => {}
            _ => field.push(c),
        }
    }
    if !field.is_empty() || !record.is_empty() {
        record.push(field);
        out.push(record);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::parse;

    #[test]
    fn reads_the_file_chrome_exports() {
        let text = "\u{feff}name,url,username,password,note\r\n\
            console.acme.dev,https://console.acme.dev/login,dev@acme.dev,\"p,a\"\"ss\",\r\n\
            app,android://abc@com.acme/,dev@acme.dev,secret,\r\n\
            empty,https://empty.dev/,dev,,\r\n\
            linear.app,https://linear.app/login,dev@acme.dev,old,\"two\nlines\"\r\n\
            linear.app,https://linear.app/login,dev@acme.dev,new,\r\n\
            local,http://localhost:3000/,admin,admin,";
        let entries = parse(text).unwrap();
        let got: Vec<(&str, &str, &str)> = entries
            .iter()
            .map(|e| (e.site.as_str(), e.username.as_str(), e.password.as_str()))
            .collect();
        assert_eq!(
            got,
            vec![
                ("console.acme.dev", "dev@acme.dev", "p,a\"ss"),
                ("linear.app", "dev@acme.dev", "new"),
                ("localhost:3000", "admin", "admin"),
            ]
        );
    }

    #[test]
    fn refuses_a_file_that_isnt_one() {
        assert!(parse("a,b,c\n1,2,3").is_err());
        assert!(parse("").is_err());
    }
}
