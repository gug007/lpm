//! Who a Codex folder is signed in as, read from the `auth.json` Codex keeps
//! there, and the commands that sign it in and out. Only names and ids are read
//! from it, never a token.
use crate::osproc::succeeds_within;
use base64::Engine;
use serde_json::Value;
use std::path::Path;
use std::process::Command;
use std::time::Duration;

const AUTH_CLAIM: &str = "https://api.openai.com/auth";
const PROFILE_CLAIM: &str = "https://api.openai.com/profile";
const COMMAND_TIMEOUT: Duration = Duration::from_secs(10);

/// What a sign-in terminal runs. It exits 0 only when the sign-in went through.
pub const LOGIN_LINE: &str = "codex login";
/// The same on a computer whose browser isn't the one in front of the person:
/// Codex's sign-in page answers to a port on the computer that opened it, and
/// this one goes by a code typed into any browser instead.
pub const DEVICE_LOGIN_LINE: &str = "codex login --device-auth";

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Login {
    pub signed_in: bool,
    /// Empty for an API key, and for a login only the keychain holds.
    pub email: String,
    /// The plan as it's shown ("Plus"), empty when unknown.
    pub plan: String,
    /// The ChatGPT user and workspace, which is what a plan's limits belong to.
    pub identity: Option<String>,
}

pub fn login_at(home: &Path) -> Login {
    match std::fs::read(home.join("auth.json")) {
        Ok(bytes) => serde_json::from_slice::<Value>(&bytes)
            .map(|auth| login_of(&auth))
            .unwrap_or_default(),
        Err(_) if keeps_logins_in_keychain(home) => Login {
            signed_in: signed_in_by_codex(home),
            ..Default::default()
        },
        Err(_) => Login::default(),
    }
}

/// `login_at`'s identity alone, for what asks often: only `auth.json` can name
/// it, so a login the keychain holds isn't worth a run of Codex here.
pub fn identity_at(home: &Path) -> Option<String> {
    let auth = std::fs::read(home.join("auth.json")).ok()?;
    login_of(&serde_json::from_slice(&auth).ok()?).identity
}

fn text(v: Option<&Value>) -> Option<String> {
    v.and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

fn login_of(auth: &Value) -> Login {
    let Some(claims) = auth
        .pointer("/tokens/id_token")
        .and_then(Value::as_str)
        .and_then(claims_of)
    else {
        let key = text(auth.get("OPENAI_API_KEY")).is_some();
        let other = text(auth.get("personal_access_token")).is_some()
            || auth.pointer("/tokens/access_token").is_some();
        return Login {
            signed_in: key || other,
            plan: if key { "API key".into() } else { String::new() },
            ..Default::default()
        };
    };
    let own = claims.get(AUTH_CLAIM);
    let field = |name: &str| text(own.and_then(|o| o.get(name)));
    let user = field("chatgpt_user_id").or_else(|| field("user_id"));
    let workspace =
        text(auth.pointer("/tokens/account_id")).or_else(|| field("chatgpt_account_id"));
    Login {
        signed_in: true,
        email: text(claims.get("email"))
            .or_else(|| text(claims.get(PROFILE_CLAIM).and_then(|p| p.get("email"))))
            .unwrap_or_default(),
        plan: field("chatgpt_plan_type")
            .map(|plan| plan_label(&plan))
            .unwrap_or_default(),
        identity: user.zip(workspace).map(|(u, w)| format!("{u}:{w}")),
    }
}

/// A JWT's payload. Its signature is Codex's business: this only reads back the
/// name of a login Codex already accepted.
fn claims_of(jwt: &str) -> Option<Value> {
    let payload = jwt.split('.').nth(1)?;
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(payload.trim_end_matches('='))
        .ok()?;
    serde_json::from_slice(&bytes).ok()
}

/// A plan the way Codex names it on screen.
fn plan_label(raw: &str) -> String {
    let known = match raw.to_ascii_lowercase().as_str() {
        "pro" => "Pro (More)",
        "prolite" => "Pro",
        "promax" => "Pro (Max)",
        "ent26" | "hc" | "hc_consumption" | "law" | "finserv" => "Enterprise",
        plan if plan.starts_with("enterprise") => "Enterprise",
        plan if plan.starts_with("self_serve_business") => "Business",
        "education" => "Edu",
        "sci" => "Academic Researchers",
        "sci_plus" => "Academic Researchers Plus",
        _ => "",
    };
    if !known.is_empty() {
        return known.into();
    }
    raw.split('_')
        .filter(|word| !word.is_empty())
        .map(crate::agentapprove::capitalized)
        .collect::<Vec<_>>()
        .join(" ")
}

/// Whether Codex is set to keep logins in the system keychain, where there is no
/// `auth.json` to read.
fn keeps_logins_in_keychain(home: &Path) -> bool {
    std::fs::read_to_string(home.join("config.toml"))
        .ok()
        .and_then(|config| config.parse::<toml_edit::DocumentMut>().ok())
        .and_then(|doc| {
            let store = doc.get("cli_auth_credentials_store")?.as_str()?;
            Some(matches!(store, "keyring" | "auto"))
        })
        .unwrap_or(false)
}

fn codex_at(home: &Path, args: &[&str]) -> Command {
    let args: Vec<String> = args.iter().map(|s| s.to_string()).collect();
    let mut cmd = crate::shellpath::cli_command("codex", &args);
    cmd.env(crate::codex_accounts::CODEX_HOME_ENV, home)
        .current_dir(std::env::temp_dir());
    cmd
}

fn signed_in_by_codex(home: &Path) -> bool {
    // It answers on stderr, and in its exit code.
    succeeds_within(codex_at(home, &["login", "status"]), COMMAND_TIMEOUT)
}

/// Signs `home` out, so its login is revoked and leaves the keychain rather than
/// only being deleted here. Best effort: the folder goes either way.
pub fn sign_out(home: &Path) {
    if login_at(home).signed_in {
        succeeds_within(codex_at(home, &["logout"]), COMMAND_TIMEOUT);
    }
}

#[cfg(test)]
#[path = "codex_login_tests.rs"]
mod tests;
