// The files behind saved logins, for one place: a project family's folder or
// the shared one. sites.json lists the logins with no secret in it. logins.enc
// holds each login's password and authenticator key sealed on its own
// (AES-256-GCM) under the place's key, and key.enc holds that key sealed under
// the Sites key. Removing the folder destroys the key, and every login with it.
use super::{Login, Secret};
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

    /// The login's password and authenticator key; None for one saved without.
    pub fn secret(&self, sites_key: &[u8; 32], id: &str) -> Result<Option<Secret>, String> {
        let Some(sealed) = self.sealed()?.remove(id) else {
            return Ok(None);
        };
        let key = self
            .key(sites_key, false)?
            .ok_or("the saved logins' key is missing")?;
        let mut plain = open(&key, &aad("login", id), &sealed)?;
        let secret =
            serde_json::from_slice(&plain).map_err(|_| "a saved login is damaged".to_string());
        plain.zeroize();
        secret.map(Some)
    }

    pub fn put_secret(
        &self,
        sites_key: &[u8; 32],
        id: &str,
        secret: &Secret,
    ) -> Result<(), String> {
        let key = self
            .key(sites_key, true)?
            .ok_or("couldn't make a key for saved logins")?;
        let plain = Zeroizing::new(serde_json::to_vec(secret).map_err(|e| e.to_string())?);
        let mut all = self.sealed()?;
        all.insert(id.to_string(), seal(&key, &aad("login", id), &plain)?);
        self.write_sealed(&all)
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
        };
        place.put_secret(&sites_key, "a", &secret).unwrap();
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
