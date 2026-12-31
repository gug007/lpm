use super::*;

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn stays_in_the_list_for_this_project_until_its_lifted() {
    let dir = std::env::temp_dir().join(format!("lpm-never-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };
    let site = "billing.stripe.com";
    let row = || sites::list("shop").into_iter().find(|r| r.site == site);

    assert!(!holds("shop", site));
    set("shop", site, false);
    assert!(row().is_none(), "nothing to lift");

    set("shop", site, true);
    assert!(holds("shop", site));
    assert!(!holds("docs", site) && !holds("shop", "stripe.com"));
    assert!(row().is_some_and(|r| r.never && r.belongs == "none"));
    assert!(
        sites::removable("shop", site).is_err(),
        "off the list, nothing would say why agents are denied"
    );

    set("shop", site, false);
    assert!(!holds("shop", site));
    assert!(row().is_some_and(|r| !r.never));
    assert!(sites::removable("shop", site).unwrap().is_some());
    let _ = std::fs::remove_dir_all(&dir);
}
