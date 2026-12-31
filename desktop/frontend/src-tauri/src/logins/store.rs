// The files behind saved logins, for one place: a project family's folder or
// the shared one. sites.json lists the logins with no secret in it. logins.enc
// holds each login's password and authenticator key, with what the person agreed
// to for it (agreed.rs), sealed on its own (AES-256-GCM) under the place's key,
// and key.enc holds that key sealed under
// the Sites key. Removing the folder destroys the key, and every login with it.
use super::agreed::{stricter, Agreed};
use super::{Login, Rule, Secret};
use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use zeroize::{Zeroize, Zeroizing};

const LIST: &str = "sites.json";
const SECRETS: &str = "logins.enc";
const KEY: &str = "key.enc";

#[derive(Serialize, Deserialize, Default)]
struct List {
    logins: Vec<Login>,
}

/// What logins.enc keeps of a login.
#[derive(Serialize, Deserialize)]
pub(super) struct Kept {
    #[serde(flatten)]
    pub secret: Secret,
    /// None for one saved before lpm sealed it, until `seal_older`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub agreed: Option<Agreed>,
}

pub(super) struct Place {
    pub dir: PathBuf,
}

impl Place {
    pub fn logins(&self) -> Vec<Login> {
        std::fs::read(self.dir.join(LIST))
            .ok()
            .and_then(|bytes| serde_json::from_slice::<List>(&bytes).ok())
            .map(|list| list.logins)
            .unwrap_or_default()
    }

    /// Another file of the place's, one with no secret in it.
    pub fn read_plain(&self, name: &str) -> Option<Vec<u8>> {
        std::fs::read(self.dir.join(name)).ok()
    }

    pub fn write_plain(&self, name: &str, bytes: &[u8]) -> Result<(), String> {
        self.make_dir()?;
        write_private(&self.dir.join(name), bytes)
    }

    pub fn write_logins(&self, logins: Vec<Login>) -> Result<(), String> {
        self.make_dir()?;
        let bytes = serde_json::to_vec_pretty(&List { logins }).map_err(|e| e.to_string())?;
        write_private(&self.dir.join(LIST), &bytes)
    }

    /// The folder's name: the project family's, or the shared one's.
    pub fn name(&self) -> String {
        let name = self.dir.file_name().unwrap_or_default();
        name.to_string_lossy().into_owned()
    }

    /// The login's password and authenticator key; None for one saved without.
    pub fn secret(&self, sites_key: &[u8; 32], id: &str) -> Result<Option<Secret>, String> {
        Ok(self.kept(sites_key, id)?.map(|kept| kept.secret))
    }

    pub fn kept(&self, sites_key: &[u8; 32], id: &str) -> Result<Option<Kept>, String> {
        let Some(sealed) = self.sealed()?.remove(id) else {
            return Ok(None);
        };
        let key = self
            .key(sites_key, false)?
            .ok_or("the saved logins' key is missing")?;
        open_kept(&key, id, &sealed).map(Some)
    }

    /// Seal `login`'s password with what the person agreed to for it.
    pub fn put_secret(
        &self,
        sites_key: &[u8; 32],
        login: &Login,
        secret: Secret,
    ) -> Result<(), String> {
        let key = self
            .key(sites_key, true)?
            .ok_or("couldn't make a key for saved logins")?;
        let mut all = self.sealed()?;
        all.insert(
            login.id.clone(),
            seal_kept(&key, &self.name(), login, secret)?,
        );
        self.write_sealed(&all)
    }

    /// Seal what the person agrees to now with the password of each of `logins`
    /// that `now` gives it for, from the login as listed and what was agreed to
    /// before. One that doesn't open is no use to anyone, so it's left as it is.
    pub fn agree(
        &self,
        sites_key: &[u8; 32],
        logins: &[Login],
        now: impl Fn(&Login, Option<&Agreed>) -> Option<Login>,
    ) -> Result<(), String> {
        let mut all = self.sealed()?;
        let Ok(Some(key)) = self.key(sites_key, false) else {
            return Ok(());
        };
        let name = self.name();
        let mut changed = false;
        for login in logins {
            let Some(sealed) = all.get_mut(&login.id) else {
                continue;
            };
            let Ok(kept) = open_kept(&key, &login.id, sealed) else {
                continue;
            };
            if let Some(agreed) = now(login, kept.agreed.as_ref()) {
                *sealed = seal_kept(&key, &name, &agreed, kept.secret)?;
                changed = true;
            }
        }
        if changed {
            self.write_sealed(&all)?;
        }
        Ok(())
    }

    /// The logins as the person agreed to them, whatever the list says now. One
    /// lpm can't check asks before it's used, and isn't used in the end.
    pub fn logins_as_agreed(&self, sites_key: Option<&[u8; 32]>) -> Vec<Login> {
        let sealed = self.sealed().unwrap_or_default();
        let key = sites_key.and_then(|key| self.key(key, false).ok().flatten());
        let name = self.name();
        self.logins()
            .into_iter()
            .filter_map(|mut login| {
                let Some(sealed) = sealed.get(&login.id) else {
                    return Some(login);
                };
                let kept = key
                    .as_ref()
                    .and_then(|key| open_kept(key, &login.id, sealed).ok());
                match kept.and_then(|kept| kept.agreed) {
                    Some(agreed) => agreed.applied(&name, &login),
                    None => {
                        login.rule = stricter(login.rule, Rule::Ask);
                        Some(login)
                    }
                }
            })
            .collect()
    }

    /// Every password as a lpm before `agreed` sealed it.
    #[cfg(test)]
    pub fn unseal_agreed_for_tests(&self, sites_key: &[u8; 32]) {
        let key = self.key(sites_key, false).unwrap().unwrap();
        let mut all = self.sealed().unwrap();
        for (id, sealed) in &mut all {
            let kept = self.kept(sites_key, id).unwrap().unwrap();
            let plain = serde_json::to_vec(&kept.secret).unwrap();
            *sealed = seal(&key, &aad("login", id), &plain).unwrap();
        }
        self.write_sealed(&all).unwrap();
    }

    pub fn drop_secret(&self, id: &str) -> Result<(), String> {
        let mut all = self.sealed()?;
        if all.remove(id).is_some() {
            self.write_sealed(&all)?;
        }
        Ok(())
    }

    pub(super) fn sealed(&self) -> Result<BTreeMap<String, String>, String> {
        match std::fs::read(self.dir.join(SECRETS)) {
            Ok(bytes) => {
                serde_json::from_slice(&bytes).map_err(|_| "saved logins are damaged".into())
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(BTreeMap::new()),
            Err(e) => Err(format!("read saved logins: {e}")),
        }
    }

    fn write_sealed(&self, all: &BTreeMap<String, String>) -> Result<(), String> {
        self.make_dir()?;
        let bytes = serde_json::to_vec_pretty(all).map_err(|e| e.to_string())?;
        write_private(&self.dir.join(SECRETS), &bytes)
    }

    /// The place's own key, made the first time a secret is saved there.
    fn key(&self, sites_key: &[u8; 32], make: bool) -> Result<Option<Zeroizing<[u8; 32]>>, String> {
        let path = self.dir.join(KEY);
        let label = aad("place", "key");
        match std::fs::read_to_string(&path) {
            Ok(text) => {
                let mut plain = open(sites_key, &label, text.trim())?;
                let key: [u8; 32] = plain
                    .as_slice()
                    .try_into()
                    .map_err(|_| "the saved logins' key is damaged".to_string())?;
                plain.zeroize();
                Ok(Some(Zeroizing::new(key)))
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound && make => {
                let mut key = Zeroizing::new([0u8; 32]);
                getrandom::fill(key.as_mut()).map_err(|e| format!("make a key: {e}"))?;
                self.make_dir()?;
                write_private(&path, seal(sites_key, &label, key.as_ref())?.as_bytes())?;
                Ok(Some(key))
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(format!("read the saved logins' key: {e}")),
        }
    }

    fn make_dir(&self) -> Result<(), String> {
        std::fs::create_dir_all(&self.dir).map_err(|e| format!("save logins: {e}"))?;
        let _ = crate::fsperm::set_mode(&self.dir, 0o700);
        if let Some(root) = self.dir.parent() {
            let _ = crate::fsperm::set_mode(root, 0o700);
        }
        Ok(())
    }
}

fn open_kept(key: &[u8; 32], id: &str, sealed: &str) -> Result<Kept, String> {
    let plain = Zeroizing::new(open(key, &aad("login", id), sealed)?);
    serde_json::from_slice(&plain).map_err(|_| "a saved login is damaged".to_string())
}

fn seal_kept(key: &[u8; 32], place: &str, login: &Login, secret: Secret) -> Result<String, String> {
    let kept = Kept {
        secret,
        agreed: Some(Agreed::to(place, login)),
    };
    let plain = Zeroizing::new(serde_json::to_vec(&kept).map_err(|e| e.to_string())?);
    seal(key, &aad("login", &login.id), &plain)
}

fn aad(kind: &str, id: &str) -> Vec<u8> {
    format!("lpm-sites:{kind}:{id}").into_bytes()
}

fn seal(key: &[u8; 32], aad: &[u8], plain: &[u8]) -> Result<String, String> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| e.to_string())?;
    let mut nonce = [0u8; 12];
    getrandom::fill(&mut nonce).map_err(|e| format!("make a nonce: {e}"))?;
    let sealed = cipher
        .encrypt(&Nonce::from(nonce), Payload { msg: plain, aad })
        .map_err(|_| "couldn't encrypt the login".to_string())?;
    let mut out = nonce.to_vec();
    out.extend_from_slice(&sealed);
    Ok(B64.encode(out))
}

fn open(key: &[u8; 32], aad: &[u8], text: &str) -> Result<Vec<u8>, String> {
    let bytes = B64
        .decode(text)
        .map_err(|_| "a saved login is damaged".to_string())?;
    if bytes.len() < 12 {
        return Err("a saved login is damaged".into());
    }
    let (nonce, sealed) = bytes.split_at(12);
    let nonce: [u8; 12] = nonce
        .try_into()
        .map_err(|_| "a saved login is damaged".to_string())?;
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| e.to_string())?;
    cipher
        .decrypt(&Nonce::from(nonce), Payload { msg: sealed, aad })
        .map_err(|_| "the saved login doesn't open with this computer's Sites key".to_string())
}

fn write_private(path: &Path, bytes: &[u8]) -> Result<(), String> {
    crate::fsatomic::write(path, bytes, crate::fsatomic::Mode::Exact(0o600))
        .map_err(|e| format!("save logins: {e}"))
}

#[cfg(test)]
mod tests {
    use super::super::{Code, Rule};
    use super::*;

    fn login(id: &str) -> Login {
        Login {
            id: id.into(),
            site: "console.acme.dev".into(),
            asks: vec![],
            username: "dev@acme.dev".into(),
            rule: Rule::Ask,
            code: Code::None,
            owner: String::new(),
            with: vec![],
            saved: 1,
            item: String::new(),
        }
    }

    #[test]
    fn keeps_secrets_sealed_apart_from_the_list() {
        let root = tempfile::tempdir().unwrap();
        let place = Place {
            dir: root.path().join("storefront"),
        };
        let sites_key = [7u8; 32];
        place.write_logins(vec![login("a"), login("b")]).unwrap();
        let secret = Secret {
            password: "hunter2-very-secret".into(),
            totp: None,
            item: None,
        };
        place.put_secret(&sites_key, &login("a"), secret).unwrap();
        assert_eq!(place.logins().len(), 2);
        assert_eq!(
            place.secret(&sites_key, "a").unwrap().unwrap().password,
            "hunter2-very-secret"
        );
        assert!(place.secret(&sites_key, "b").unwrap().is_none());

        for file in [LIST, SECRETS, KEY] {
            let text = std::fs::read_to_string(place.dir.join(file)).unwrap();
            assert!(
                !text.contains("hunter2"),
                "{file} holds the password in the clear"
            );
        }
        assert!(
            place.secret(&[8u8; 32], "a").is_err(),
            "another Sites key can't open it"
        );

        let mut sealed = place.sealed().unwrap();
        let a = sealed.remove("a").unwrap();
        sealed.insert("b".into(), a);
        place.write_sealed(&sealed).unwrap();
        assert!(
            place.secret(&sites_key, "b").is_err(),
            "a secret moved to another login won't open"
        );

        place.drop_secret("b").unwrap();
        assert!(place.secret(&sites_key, "b").unwrap().is_none());
    }
}
