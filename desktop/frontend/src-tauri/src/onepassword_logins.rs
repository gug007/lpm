// The website logins 1Password keeps, for a site login an agent signs in with
// (logins/vaulted.rs).
use super::{ask, unreadable, Miss, Named};
use serde::{Deserialize, Serialize};
use zeroize::{Zeroize, Zeroizing};

/// A login as the picker lists it, with nothing secret in it.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginItem {
    pub id: String,
    pub title: String,
    /// Empty when the tool doesn't say.
    pub username: String,
    pub vault: String,
    pub vault_id: String,
    /// The hosts it's for: "sentry.io".
    pub sites: Vec<String>,
}

/// A login opened, held only while lpm uses it.
pub(crate) struct Opened {
    pub username: String,
    pub password: Zeroizing<String>,
    /// The key of its one-time password, as 1Password keeps it: an otpauth://
    /// address or the bare key. Empty when it has none.
    pub key: Zeroizing<String>,
}

#[derive(Deserialize)]
struct Listed {
    id: String,
    title: String,
    vault: Named,
    #[serde(default)]
    additional_information: String,
    #[serde(default)]
    urls: Vec<Address>,
}

#[derive(Deserialize)]
struct Address {
    #[serde(default)]
    href: String,
}

#[derive(Deserialize)]
struct Whole {
    #[serde(default)]
    fields: Vec<Field>,
}

#[derive(Deserialize)]
struct Field {
    #[serde(default)]
    id: String,
    #[serde(rename = "type", default)]
    kind: String,
    /// "USERNAME" and "PASSWORD" on the two a login signs in with.
    #[serde(default)]
    purpose: String,
    #[serde(default)]
    value: String,
}

impl Drop for Field {
    fn drop(&mut self) {
        self.value.zeroize();
    }
}

pub(crate) fn list() -> Result<Vec<LoginItem>, Miss> {
    listed_in(&ask(&[
        "item",
        "list",
        "--categories",
        "Login",
        "--format",
        "json",
    ])?)
}

pub(crate) fn open(item: &str, vault: &str) -> Result<Opened, Miss> {
    let json = ask(&["item", "get", item, "--vault", vault, "--format", "json"])?;
    opened_in(&Zeroizing::new(json))
}

fn listed_in(json: &str) -> Result<Vec<LoginItem>, Miss> {
    let listed: Vec<Listed> = serde_json::from_str(json).map_err(|_| unreadable())?;
    let mut items: Vec<LoginItem> = listed
        .into_iter()
        .map(|item| LoginItem {
            id: item.id,
            title: item.title,
            username: match item.additional_information.trim() {
                "—" | "-" => String::new(),
                username => username.to_string(),
            },
            vault: item.vault.name,
            vault_id: item.vault.id,
            sites: item.urls.iter().filter_map(host).collect(),
        })
        .collect();
    items.sort_by_key(|item| (item.title.to_lowercase(), item.vault.to_lowercase()));
    Ok(items)
}

fn host(address: &Address) -> Option<String> {
    let url = crate::agentbrowser::web_address(&address.href).ok()?;
    Some(crate::signin::site_of(&url)).filter(|site| !site.is_empty())
}

fn opened_in(json: &str) -> Result<Opened, Miss> {
    let mut item: Whole = serde_json::from_str(json).map_err(|_| unreadable())?;
    let mut take = |wanted: &dyn Fn(&Field) -> bool| {
        item.fields
            .iter_mut()
            .find(|f| wanted(f) && !f.value.is_empty())
            .map(|f| Zeroizing::new(std::mem::take(&mut f.value)))
            .unwrap_or_default()
    };
    let password = take(&|f| f.purpose == "PASSWORD" || f.id == "password");
    let key = take(&|f| f.kind == "OTP");
    let username = take(&|f| f.purpose == "USERNAME" || f.id == "username");
    Ok(Opened {
        username: username.trim().to_string(),
        password,
        key,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_logins_with_who_and_where_they_are_for() {
        let json = r#"[
            {"id":"i2","title":"Sentry (staging)","vault":{"id":"v1","name":"Dev"},"category":"LOGIN",
             "additional_information":"qa@acme.dev"},
            {"id":"i1","title":"Sentry","vault":{"id":"v1","name":"Dev"},"category":"LOGIN",
             "additional_information":"dev@acme.dev",
             "urls":[{"primary":true,"href":"https://Sentry.io/auth/login"},{"href":"acme.sentry.io"},{"href":""}]},
            {"id":"i3","title":"Wiki","vault":{"id":"v2","name":"Team"},"additional_information":"—"}
        ]"#;
        let items = listed_in(json).unwrap();
        let shown: Vec<_> = items
            .iter()
            .map(|i| (i.title.as_str(), i.username.as_str(), i.vault.as_str()))
            .collect();
        assert_eq!(
            shown,
            [
                ("Sentry", "dev@acme.dev", "Dev"),
                ("Sentry (staging)", "qa@acme.dev", "Dev"),
                ("Wiki", "", "Team"),
            ]
        );
        assert_eq!(items[0].sites, ["sentry.io", "acme.sentry.io"]);
        assert!(items[1].sites.is_empty());
    }

    #[test]
    fn opens_a_login_with_the_key_of_its_one_time_password() {
        let json = r#"{"id":"i1","title":"Sentry","vault":{"id":"v1","name":"Dev"},"fields":[
            {"id":"username","type":"STRING","purpose":"USERNAME","label":"username","value":" dev@acme.dev "},
            {"id":"password","type":"CONCEALED","purpose":"PASSWORD","label":"password","value":" s3cret "},
            {"id":"notesPlain","type":"STRING","purpose":"NOTES","label":"notesPlain"},
            {"id":"old","type":"CONCEALED","label":"password","value":"older"},
            {"id":"TOTP_1","type":"OTP","label":"one-time password","totp":"492018",
             "value":"otpauth://totp/Sentry:dev?secret=JBSWY3DPEHPK3PXP&issuer=Sentry"}
        ]}"#;
        let login = opened_in(json).unwrap();
        assert_eq!(login.username, "dev@acme.dev");
        assert_eq!(login.password.as_str(), " s3cret ");
        assert!(login.key.starts_with("otpauth://totp/"));

        let bare = opened_in(r#"{"id":"i1","title":"Wiki","vault":{"id":"v1"}}"#).unwrap();
        assert!(bare.password.is_empty() && bare.key.is_empty() && bare.username.is_empty());
        assert!(matches!(opened_in("not json"), Err(Miss::Failed(_))));
    }
}
