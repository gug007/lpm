use super::*;

fn said(output: &str) -> Option<String> {
    test_summary(output)
}

#[test]
fn vitest_says_how_its_tests_went() {
    let passed = " Test Files  4 passed (4)\n      Tests  23 passed (23)\n   Duration  1.2s\n";
    assert_eq!(said(passed).as_deref(), Some("23 passed"));
    let failed = " Test Files  1 failed | 3 passed (4)\n      Tests  2 failed | 20 passed | 1 skipped (23)\n";
    assert_eq!(
        said(failed).as_deref(),
        Some("2 failed, 20 passed, 1 skipped")
    );
}

#[test]
fn jest_says_how_its_tests_went() {
    let out = "Test Suites: 1 failed, 2 passed, 3 total\nTests:       2 failed, 21 passed, 23 total\nSnapshots:   0 total\nTime:        1.5 s\n";
    assert_eq!(said(out).as_deref(), Some("2 failed, 21 passed"));
    let out = "Tests:       1 skipped, 22 passed, 23 total\n";
    assert_eq!(said(out).as_deref(), Some("22 passed, 1 skipped"));
}

#[test]
fn cargo_adds_up_each_test_binary() {
    let out = "running 20 tests\n\
        test result: ok. 20 passed; 0 failed; 1 ignored; 0 measured; 0 filtered out; finished in 0.01s\n\
        \n\
        running 3 tests\n\
        test result: FAILED. 1 passed; 2 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s\n\
        \n\
        test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s\n";
    assert_eq!(said(out).as_deref(), Some("2 failed, 21 passed, 1 skipped"));
}

#[test]
fn pytest_says_how_its_tests_went() {
    let out = "FAILED tests/test_a.py::test_x - assert 1 == 2\n========== 2 failed, 21 passed, 3 warnings in 1.23s ==========\n";
    assert_eq!(said(out).as_deref(), Some("2 failed, 21 passed"));
    assert_eq!(
        said("23 passed, 1 skipped in 0.40s\n").as_deref(),
        Some("23 passed, 1 skipped")
    );
    assert_eq!(
        said("=== 1 passed, 1 error in 62.10s (0:01:02) ===").as_deref(),
        Some("1 failed, 1 passed")
    );
}

#[test]
fn mocha_says_how_its_tests_went() {
    let out = "  23 passing (45ms)\n  1 pending\n  2 failing\n\n  1) checkout\n       pays:\n     Error: nope\n";
    assert_eq!(said(out).as_deref(), Some("2 failed, 23 passed, 1 skipped"));
}

#[test]
fn colored_output_is_read_as_text() {
    let out = "\u{1b}[2m      Tests \u{1b}[22m \u{1b}[1m\u{1b}[31m2 failed\u{1b}[39m\u{1b}[22m\u{1b}[2m | \u{1b}[22m\u{1b}[1m\u{1b}[32m21 passed\u{1b}[39m\u{1b}[22m\u{1b}[90m (23)\u{1b}[39m\n";
    assert_eq!(said(out).as_deref(), Some("2 failed, 21 passed"));
}

#[test]
fn output_that_is_not_a_test_run_says_nothing() {
    for out in [
        "",
        "Compiling app v0.1.0\nFinished `dev` profile in 3.2s",
        "Found 2 errors in 1 file.",
        "Ran 5 tests in 0.002s\n\nOK",
        "2 errors",
        "Copied 3 files in 0.2s",
        "no tests ran in 0.01s",
        "test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out",
    ] {
        assert_eq!(said(out), None, "{out:?}");
    }
}
