use super::*;
use std::sync::atomic::{AtomicUsize, Ordering};

fn env(pairs: &[(&str, &str)]) -> Env {
    pairs
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

fn vault(secret: &EnvRef) -> Result<String, Miss> {
    match secret {
        EnvRef::OnePassword(r) if r.ends_with("/gone") => Err(Miss::NotFound),
        EnvRef::OnePassword(r) if r.ends_with("/locked") => Err(Miss::SignedOut),
        EnvRef::OnePassword(r) => Ok(format!("value of {r}")),
        EnvRef::Keychain(_) => Err(Miss::NotFound),
    }
}

#[test]
fn what_is_written_and_what_is_kept_elsewhere_come_apart() {
    let given = env(&[("PORT", "3000"), ("KEY", "op://Split/Stripe/key")]);
    let (plain, secret) = split("api", &given, Read::Now, vault).unwrap();
    assert_eq!(plain, env(&[("PORT", "3000")]));
    assert_eq!(secret, env(&[("KEY", "value of op://Split/Stripe/key")]));
    assert_eq!(without(&given), plain);
}

#[test]
fn a_secret_that_is_not_there_names_the_service_and_the_variable() {
    let fails =
        |value: &str| split("api", &env(&[("STRIPE_KEY", value)]), Read::Now, vault).unwrap_err();
    assert_eq!(
        fails("op://Dev/Stripe/gone"),
        "api needs STRIPE_KEY. 1Password has no “Dev › Stripe › gone”."
    );
    assert_eq!(
        fails("op://Dev/Stripe/locked"),
        "api needs STRIPE_KEY. Unlock 1Password and try again."
    );
    assert_eq!(
        fails("op://Dev/Stripe"),
        "api needs STRIPE_KEY. Its 1Password reference isn't complete."
    );
    assert_eq!(
        fails("keychain://"),
        "api needs STRIPE_KEY. Its keychain:// reference isn't complete."
    );
    assert!(fails("keychain://saas-app/KEY").ends_with("has no “saas-app › KEY”."));
}

static ASKED: AtomicUsize = AtomicUsize::new(0);

fn counted(_: &EnvRef) -> Result<String, Miss> {
    Ok(format!("v{}", ASKED.fetch_add(1, Ordering::SeqCst)))
}

#[test]
fn bringing_a_service_back_uses_what_was_read_before() {
    let secret = EnvRef::OnePassword("op://Kept/a/b".into());
    assert_eq!(value_of(&secret, Read::Now, counted), Ok("v0".into()));
    assert_eq!(value_of(&secret, Read::Now, counted), Ok("v0".into()));
    let Some(long_ago) = Instant::now().checked_sub(JUST_READ * 2) else {
        return;
    };
    kept().get_mut(&secret).unwrap().at = long_ago;
    assert_eq!(value_of(&secret, Read::Kept, counted), Ok("v0".into()));
    assert_eq!(value_of(&secret, Read::Now, counted), Ok("v1".into()));
}

#[test]
fn several_are_read_ahead_unless_the_first_fails() {
    let api = env(&[("A", "op://Ahead/x/a"), ("B", "op://Ahead/x/b")]);
    let web = env(&[("C", "op://Ahead/x/a"), ("PORT", "3000")]);
    assert_eq!(read_ahead([&api, &web], Read::Now, vault), Ok(()));
    for name in ["a", "b"] {
        assert!(kept().contains_key(&EnvRef::OnePassword(format!("op://Ahead/x/{name}"))));
    }
}

#[test]
fn a_tab_brought_back_asks_a_locked_1password_once() {
    static LOCKED: AtomicUsize = AtomicUsize::new(0);
    fn locked(secret: &EnvRef) -> Result<String, Miss> {
        match secret {
            EnvRef::OnePassword(_) => {
                LOCKED.fetch_add(1, Ordering::SeqCst);
                Err(Miss::SignedOut)
            }
            EnvRef::Keychain(_) => Ok("here".into()),
        }
    }
    let given = env(&[
        ("A", "op://Locked/x/a"),
        ("B", "op://Locked/x/b"),
        ("C", "op://Locked/x/c"),
        ("KEY", "keychain://locked-test"),
        ("PORT", "3000"),
    ]);
    let left: Vec<String> = readable_from(given, locked).into_keys().collect();
    assert_eq!(left, ["KEY", "PORT"]);
    assert_eq!(LOCKED.load(Ordering::SeqCst), 1);
}

#[test]
fn a_look_without_asking_never_reaches_1password() {
    fn never(_: &EnvRef) -> Result<String, Miss> {
        panic!("asked")
    }
    let secret = EnvRef::OnePassword("op://Look/a/b".into());
    assert_eq!(state_of(&secret, false, never).state, "unknown");
    assert_eq!(state_of(&secret, true, vault).state, "found");
    assert_eq!(state_of(&secret, false, never).state, "found");
    let gone = EnvRef::OnePassword("op://Look/a/gone".into());
    let state = state_of(&gone, true, vault);
    assert_eq!(state.state, "missing");
    assert_eq!(state.message, "1Password has no “Look › a › gone”.");
}

#[test]
fn a_command_without_references_is_left_as_it_is() {
    let given = env(&[("PORT", "3000")]);
    let (plain, cmd) = for_shell("web", &given, " npm start ", Place::Here, Read::Now).unwrap();
    assert_eq!(plain, given);
    assert_eq!(cmd, " npm start ");
}
