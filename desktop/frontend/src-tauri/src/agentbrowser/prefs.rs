// The agent browser's profile settings. Chrome must never keep a password or
// card there: it would fill them into pages, where any agent could read them,
// and lpm's own logins would stop being the only way in.
use serde_json::{json, Value};
use std::path::Path;

const FILE: &str = "Default/Preferences";

pub fn no_saved_passwords(profile: &Path) {
    let file = profile.join(FILE);
    let mut prefs = std::fs::read(&file)
        .ok()
        .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
        .filter(Value::is_object)
        .unwrap_or_else(|| json!({}));
    prefs["credentials_enable_service"] = json!(false);
    prefs["credentials_enable_autosignin"] = json!(false);
    set(&mut prefs, "profile", "password_manager_enabled", false);
    set(&mut prefs, "autofill", "profile_enabled", false);
    set(&mut prefs, "autofill", "credit_card_enabled", false);
    if let Some(dir) = file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(bytes) = serde_json::to_vec(&prefs) {
        let _ = std::fs::write(&file, bytes);
    }
}

fn set(prefs: &mut Value, group: &str, key: &str, on: bool) {
    if !prefs[group].is_object() {
        prefs[group] = json!({});
    }
    prefs[group][key] = json!(on);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn turns_chromes_password_saving_off_and_keeps_the_rest() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join("Default")).unwrap();
        std::fs::write(
            dir.path().join(FILE),
            r#"{"profile":{"name":"agents","password_manager_enabled":true},"homepage":"x"}"#,
        )
        .unwrap();
        no_saved_passwords(dir.path());
        let prefs: Value =
            serde_json::from_slice(&std::fs::read(dir.path().join(FILE)).unwrap()).unwrap();
        assert_eq!(prefs["credentials_enable_service"], false);
        assert_eq!(prefs["profile"]["password_manager_enabled"], false);
        assert_eq!(prefs["profile"]["name"], "agents");
        assert_eq!(prefs["autofill"]["credit_card_enabled"], false);
        assert_eq!(prefs["homepage"], "x");
    }
}
