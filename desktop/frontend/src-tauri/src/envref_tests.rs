use super::*;

fn one_password(reference: &str) -> EnvRef {
    EnvRef::OnePassword(reference.into())
}

#[test]
fn only_the_two_kinds_of_reference_are_one() {
    assert_eq!(
        parse(" op://Dev/Stripe/secret key "),
        Some(one_password("op://Dev/Stripe/secret key"))
    );
    assert_eq!(
        parse("keychain://saas-app/STRIPE_KEY"),
        Some(EnvRef::Keychain("saas-app/STRIPE_KEY".into()))
    );
    for plain in [
        "",
        "3000",
        "sk_live_1",
        "https://op.example",
        "see op://x/y/z",
    ] {
        assert_eq!(parse(plain), None, "{plain}");
    }
}

#[test]
fn a_reference_says_where_it_points() {
    let place = |value: &str| parse(value).unwrap().place();
    assert_eq!(
        place("op://Dev/Stripe/secret key"),
        "Dev › Stripe › secret key"
    );
    assert_eq!(
        place("op://Dev/Login/one-time password?attribute=otp"),
        "Dev › Login › one-time password"
    );
    assert_eq!(place("keychain://saas-app/KEY"), "saas-app › KEY");
}

#[test]
fn half_a_reference_is_unfinished() {
    for value in [
        "op://",
        "op://Dev",
        "op://Dev/Stripe",
        "op://Dev//key",
        "keychain://",
    ] {
        assert!(parse(value).unwrap().unfinished(), "{value}");
    }
    for value in [
        "op://Dev/Stripe/key",
        "op://Dev/Stripe/Live/key",
        "keychain://KEY",
    ] {
        assert!(!parse(value).unwrap().unfinished(), "{value}");
    }
}

#[test]
fn a_keychain_name_never_leaves_its_folder() {
    assert_eq!(
        keychain_account("saas-app/STRIPE_KEY"),
        "env-saas-app%2FSTRIPE_KEY"
    );
    assert_eq!(keychain_account("../../x"), "env-%2E%2E%2F%2E%2E%2Fx");
    assert_ne!(keychain_account("a%2Fb"), keychain_account("a/b"));
}
