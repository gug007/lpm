// The commands behind a project's Browser & sign-ins page: its sites and
// activity, its agent browser, logins added, changed and removed by hand, and
// "Stop everything".
use super::health::{self, SignedIn, SITES_EVENT};
use super::manage::{self, Change};
use super::sites::{self, Act, Row};
use super::totp::Totp;
use super::vaulted::Item;
use super::{Code, NewLogin, Rule, Share};
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::Emitter;
use zeroize::Zeroizing;

const ACTIVITY: usize = 50;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SitesPage {
    pub sites: Vec<Row>,
    pub activity: Vec<Act>,
    /// As `lpm browser status` answers, or `{ ok: false, error }`.
    pub browser: Value,
    /// Its duplicates and worktrees, which share its browser and logins.
    pub family: Vec<String>,
    /// The other projects a login can be shared with.
    pub projects: Vec<String>,
    pub touch_id: bool,
    /// A login can be read from 1Password: its command line tool is here.
    pub one_password: bool,
    /// The paired server whose project it is, which keeps its logins here.
    pub machine: String,
}

#[tauri::command(async)]
pub fn sites_page(app: AppHandle, project: String) -> SitesPage {
    if let Some((slug, raw)) = crate::peerclient::parse_prefixed(&project) {
        return super::afar::page(&app, &slug, &raw, ACTIVITY);
    }
    let owner = crate::session_memory_scope::memory_owner(&project);
    let (family, projects) = super::relatives(&owner);
    let (sites, activity) = sites::page(&project, ACTIVITY);
    SitesPage {
        sites,
        activity,
        browser: crate::agentbrowser::info(&project)
            .unwrap_or_else(|error| json!({ "ok": false, "error": error })),
        family,
        projects,
        touch_id: super::touch_id_here(),
        one_password: crate::onepassword::installed(),
        machine: String::new(),
    }
}

/// Look at every site now, in the background; the page hears `sites-changed`.
#[tauri::command]
pub fn sites_check(app: AppHandle, project: String) {
    std::thread::spawn(move || health::check(&app, &project, true));
}

/// `how` is "done", "finish" (the site wants a code: its tab is in front) or
/// "opened" (the site is open for the person, with `note` saying why when lpm
/// tried and couldn't).
#[tauri::command(async)]
pub fn site_sign_in(app: AppHandle, project: String, site: String) -> Result<Value, String> {
    let (how, note) = match health::sign_in(&app, &project, &site)? {
        SignedIn::Done => ("done", String::new()),
        SignedIn::Finish => ("finish", String::new()),
        SignedIn::Opened(note) => ("opened", note),
    };
    Ok(json!({ "how": how, "note": note }))
}

/// The person finished signing in to a site lpm opened for them (`done`), or
/// gave up.
#[tauri::command(async)]
pub fn site_signed_in(app: AppHandle, project: String, site: String, done: bool) {
    super::myself::finish(&app, &project, &site, done);
}

#[tauri::command(async)]
pub fn site_sign_out(app: AppHandle, project: String, site: String) -> Result<(), String> {
    health::sign_out(&app, &project, &site)
}

/// "Remove from this list" on a site with no saved login.
#[tauri::command(async)]
pub fn site_remove(app: AppHandle, project: String, site: String) -> Result<(), String> {
    match crate::peerclient::parse_prefixed(&project) {
        Some((slug, raw)) => super::afar::remove_site(&app, &slug, &raw, &site),
        None => health::remove(&app, &project, &site),
    }
}

/// What's wrong with the fields of a login being typed, in words shown under
/// each.
#[derive(Serialize, Default, Debug, PartialEq)]
pub struct LoginProblems {
    #[serde(skip_serializing_if = "Option::is_none")]
    site: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    key: Option<String>,
}

/// Look at a typed site and authenticator setup key (empty when there's none)
/// before the login is saved.
#[tauri::command]
pub fn login_check(site: String, key: String) -> LoginProblems {
    let key = key.trim();
    LoginProblems {
        site: site_named(&site).err(),
        key: (!key.is_empty()).then(|| Totp::parse(key).err()).flatten(),
    }
}

/// The code a pasted setup key makes now, so the person can check it against
/// the site's, and enter it there to finish setting it up.
#[derive(Serialize)]
pub struct CodeNow {
    code: String,
    /// Seconds until the next one.
    left: u64,
}

#[tauri::command]
pub fn login_code(key: String) -> Result<CodeNow, String> {
    let totp = Totp::parse(&key)?;
    Ok(CodeNow {
        code: totp.now()?,
        left: totp.left(),
    })
}

/// The host a typed address names.
fn site_named(address: &str) -> Result<String, String> {
    crate::agentbrowser::web_address(address.trim())
        .ok()
        .map(|url| crate::signin::site_of(&url))
        .filter(|site| !site.is_empty())
        .ok_or_else(|| super::NO_ADDRESS.to_string())
}

/// A login typed in on the page. `password` and `key` left empty keep what an
/// edited login had.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginInput {
    site: String,
    username: String,
    #[serde(default)]
    password: String,
    /// Kept in 1Password, which has the password and maybe the key.
    #[serde(default)]
    item: Option<Item>,
    share: String,
    #[serde(default)]
    projects: Vec<String>,
    code: String,
    #[serde(default)]
    key: String,
    rule: String,
}

fn parse(project: &str, input: LoginInput) -> Result<Change, String> {
    let rule = Rule::chosen(&input.rule)?;
    let code = match rule {
        Rule::Myself => Code::None,
        _ => Code::chosen(&input.code),
    };
    let key = input.key.trim();
    let totp = match code {
        Code::Key if !key.is_empty() => Some(Totp::parse(key)?),
        _ => None,
    };
    let share = if super::afar::from_afar(project) {
        Share::Only
    } else {
        Share::chosen(&input.share, input.projects)?
    };
    Ok(Change {
        site: site_named(&input.site)?,
        username: input.username.trim().to_string(),
        password: (!input.password.is_empty()).then(|| Zeroizing::new(input.password)),
        item: input.item,
        totp,
        code,
        rule,
        share,
    })
}

#[tauri::command(async)]
pub fn login_add(app: AppHandle, project: String, login: LoginInput) -> Result<(), String> {
    let p = parse(&project, login)?;
    if p.rule != Rule::Myself && p.password.is_none() && p.item.is_none() {
        return Err("type the site's password".into());
    }
    if p.code == Code::Key && p.totp.is_none() && p.item.is_none() {
        return Err("paste the site's authenticator setup key".into());
    }
    let site = p.site.clone();
    super::save(
        &project,
        NewLogin {
            site: p.site,
            asks: Vec::new(),
            username: p.username,
            password: p.password.unwrap_or_default(),
            item: p.item,
            totp: p.totp,
            code: p.code,
            rule: p.rule,
            share: p.share,
        },
    )?;
    if super::never::holds(&project, &site) {
        super::never::set(&project, &site, false);
    }
    changed(&app, &project);
    Ok(())
}

#[tauri::command(async)]
pub fn login_edit(
    app: AppHandle,
    project: String,
    id: String,
    login: LoginInput,
) -> Result<(), String> {
    manage::edit(&project, &id, parse(&project, login)?)?;
    changed(&app, &project);
    Ok(())
}

#[tauri::command(async)]
pub fn login_remove(app: AppHandle, project: String, id: String) -> Result<(), String> {
    manage::remove(&project, &id)?;
    changed(&app, &project);
    Ok(())
}

/// The page's browser buttons: "open" (at `url`, in a new tab, if given), "stop", "use" (with `mode` "lpm" or
/// "my-chrome"), "extension" or "clear".
#[tauri::command(async)]
pub fn agent_browser_act(
    app: AppHandle,
    project: String,
    action: String,
    mode: Option<String>,
    url: Option<String>,
) -> Result<Value, String> {
    let reply = if action == "clear" {
        crate::agentbrowser::clear(&project)?;
        crate::agentbrowser::info(&project)?
    } else {
        crate::agentbrowser::act(
            &project,
            &action,
            url.as_deref().unwrap_or_default(),
            mode.as_deref().unwrap_or_default(),
        )?
    };
    changed(&app, &project);
    Ok(reply)
}

/// "Stop everything": close every agent browser, sign every lpm profile out of
/// every site, and put every Always login back on Ask. How many logins changed.
#[tauri::command(async)]
pub fn signins_stop_everything(app: AppHandle) -> usize {
    stop_everything(&app)
}

/// "Stop everything", from this Mac or the phone, reaching the paired servers too.
pub fn stop_everything(app: &AppHandle) -> usize {
    crate::agentbrowser::stop_everything();
    sites::all_signed_out();
    let changed = manage::always_back_to_ask();
    let _ = app.emit(SITES_EVENT, json!({}));
    super::afar::stop_servers(app);
    changed
}

pub(crate) fn changed(app: &AppHandle, project: &str) {
    health::sites_changed(app, &crate::session_memory_scope::memory_owner(project));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_which_field_of_a_login_is_wrong() {
        let fine = login_check(" https://Console.acme.dev/login ".into(), String::new());
        assert_eq!(fine, LoginProblems::default());
        let key = login_check("localhost:3000".into(), "482 913".into());
        assert!(key.site.is_none());
        assert!(key
            .key
            .is_some_and(|why| why.starts_with("That's not a setup key.")));
        for site in ["my console", "ftp://acme.dev", "https://", ""] {
            let site = login_check(site.into(), "JBSW Y3DP EHPK 3PXP".into());
            assert_eq!(site.site.as_deref(), Some(super::super::NO_ADDRESS));
            assert!(site.key.is_none());
        }
    }
}
