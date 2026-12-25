use super::super::testing::TestBrowser;
use super::*;

/// How many tabs show the site, once they've loaded.
fn tabs(browser: &TestBrowser) -> usize {
    for _ in 0..50 {
        let listed = browser.get("/json/list");
        let open = listed.matches(r#""title":"sign-in-here""#).count();
        if open > 0 {
            return open;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    0
}

/// With a window, showing the browser goes through a second start of Chrome:
/// run headless with LPM_HEADLESS=1.
#[test]
#[ignore = "drives a real Chrome"]
fn brings_the_site_back_and_opens_it_again_once_its_closed() {
    let browser = TestBrowser::new();
    let url = "data:text/html,<title>sign-in-here</title>";
    let (mut page, tab) = open_in(browser.slot.clone(), url).unwrap();
    assert!(tab.is_some(), "lpm can watch what they sign in with");
    assert_eq!(tabs(&browser), 1);

    let _other = browser.tab("about:blank");
    assert!(page.show().unwrap().is_none(), "the same tab, in front");
    assert_eq!(tabs(&browser), 1);

    tab.unwrap().close();
    let again = page.show().unwrap();
    assert!(again.is_some(), "closed, so it opens again, watched");
    assert_eq!(tabs(&browser), 1);

    browser.slot.stop();
    assert!(
        page.show().unwrap().is_some(),
        "and after the browser closed"
    );
}
