use super::*;

macro_rules! sample {
    ($name:literal) => {
        include_str!(concat!("testreport/samples/", $name, ".txt"))
    };
}

fn read(output: &str, cmd: &str) -> Option<TestReport> {
    let mut reader = Reader::default();
    output.lines().for_each(|line| reader.line(line));
    reader.report(&Ran {
        cmd,
        rerun: None,
        folder: "/work/shop",
    })
}

fn report(output: &str, cmd: &str) -> TestReport {
    read(output, cmd).expect("a report")
}

/// "file:line name", with the tag when there is one.
fn places(report: &TestReport) -> Vec<String> {
    let place = |f: &Failure| {
        let line = f.line.map(|n| format!(":{n}")).unwrap_or_default();
        let tag = match f.tag {
            "" => String::new(),
            tag => format!(" ({tag})"),
        };
        format!("{}{line} {}{tag}", f.file, f.name)
    };
    report.failures.iter().map(place).collect()
}

fn passed(report: &TestReport) -> Vec<String> {
    let name = |p: &Passed| match p.count {
        Some(count) => format!("{} {count}", p.name),
        None => p.name.clone(),
    };
    report.passes.iter().map(name).collect()
}

#[test]
fn vitest_lists_failures_with_their_line_and_files_with_their_passes() {
    for output in [sample!("vitest5"), sample!("vitest3")] {
        let report = report(output, "npm test");
        assert_eq!(report.failed_label, "5 failed, 1 not run");
        assert_eq!(report.passed_label, "4 passed");
        assert_eq!(
            places(&report),
            [
                "src/broken.test.ts:2 src/broken.test.ts (Not run)",
                "src/price.test.ts:4 total › adds tax",
                "src/price.test.ts:7 total › with a coupon › takes 10% off",
                "src/throws.test.ts:2 charges",
                "src/throws.test.ts:4 waits",
                "src/throws.test.ts:5 case 2",
            ]
        );
        assert_eq!(
            report.failures[1].message,
            "AssertionError: expected 200 to be 210 // Object.is equality\n\n\
             - Expected\n+ Received\n\n- 210\n+ 200"
        );
        assert_eq!(
            report.failures[3].message,
            "TypeError: card declined\nsecond line"
        );
        assert_eq!(
            passed(&report),
            [
                "src/deep/ok.test.ts 2",
                "src/price.test.ts 1",
                "src/throws.test.ts 1"
            ]
        );
        assert_eq!(report.passes_note, "");
    }
}

#[test]
fn vitest_without_a_place_in_the_project_links_the_test_file() {
    let report = report(sample!("vitest2"), "npm test");
    assert_eq!(report.failed_label, "5 failed, 1 not run");
    assert_eq!(
        places(&report)[0],
        "src/broken.test.ts src/broken.test.ts (Not run)"
    );
    assert_eq!(places(&report)[4], "src/throws.test.ts waits");
}

#[test]
fn a_run_that_passed_has_only_its_passes() {
    let report = report(sample!("vitest5_passed"), "npx vitest run src/deep");
    assert_eq!(report.failed_label, "");
    assert_eq!(report.passed_label, "2 passed");
    assert_eq!(passed(&report), ["src/deep/ok.test.ts 2"]);
    assert_eq!(report.rerun, None);
}

#[test]
fn jest_lists_failures_and_the_files_that_passed() {
    let report = report(sample!("jest"), "npm test");
    assert_eq!(report.failed_label, "4 failed, 1 not run");
    assert_eq!(report.passed_label, "3 passed");
    let mut places = places(&report);
    places.sort();
    assert_eq!(
        places,
        [
            "src/broken.test.js:1 src/broken.test.js (Not run)",
            "src/price.test.js:3 total › adds tax",
            "src/price.test.js:6 total › with a coupon › takes 10% off",
            "src/throws.test.js:1 charges",
            "src/throws.test.js:3 waits",
        ]
    );
    assert_eq!(passed(&report), ["src/ok.test.js"]);
    assert_eq!(
        report.passes_note,
        "Jest names the files where every test passed"
    );
}

#[test]
fn jest_names_what_passed_in_a_run_of_one_file() {
    let report = report(sample!("jest_one_file"), "npx jest");
    assert_eq!(report.failed_label, "2 failed");
    assert_eq!(passed(&report), ["total › is zero for an empty cart"]);
    assert_eq!(
        report.failures[0].message,
        "expect(received).toBe(expected) // Object.is equality\n\nExpected: 210\nReceived: 200"
    );
}

#[test]
fn playwright_links_the_line_that_failed() {
    let report = report(sample!("playwright"), "npm test");
    assert_eq!(report.failed_label, "2 failed");
    assert_eq!(report.passed_label, "2 passed");
    assert_eq!(
        places(&report),
        [
            "tests/cart.spec.ts:3 cart › adds an item",
            "tests/cart.spec.ts:7 top level"
        ]
    );
    assert_eq!(
        report.failures[0].message,
        "Error: expect(received).toBe(expected) // Object.is equality\n\nExpected: 3\nReceived: 2"
    );
    assert_eq!(passed(&report), ["fine", "cart › empties"]);
}

#[test]
fn pytest_says_which_failed_and_which_could_not_be_set_up() {
    for (output, passes) in [
        (
            sample!("pytest"),
            vec!["sub/test_ok.py 2", "test_price.py 2"],
        ),
        (
            sample!("pytest_verbose"),
            vec![
                "sub/test_ok.py::test_a",
                "sub/test_ok.py::test_b",
                "test_price.py::TestTotal::test_zero",
                "test_price.py::test_case[1]",
            ],
        ),
        (sample!("pytest_quiet"), vec![]),
    ] {
        let report = report(output, "pytest");
        assert_eq!(report.failed_label, "3 failed, 1 error");
        assert_eq!(report.passed_label, "4 passed");
        assert_eq!(
            places(&report),
            [
                "test_price.py:8 TestTotal::test_adds_tax",
                "test_price.py:15 test_case[2]",
                "test_price.py:22 test_raises",
                "sub/test_fixture.py:4 test_uses_db (Error)",
            ]
        );
        assert_eq!(
            report.failures[1].message,
            "AssertionError: two is bad\nassert 2 != 2"
        );
        assert_eq!(passed(&report), passes);
    }
}

#[test]
fn pytest_links_the_import_that_broke_a_file() {
    let report = report(sample!("pytest_import"), "pytest");
    assert_eq!(report.failed_label, "1 error");
    assert_eq!(report.passed_label, "");
    assert_eq!(
        places(&report),
        ["test_bad_import.py:1 test_bad_import.py (Not run)"]
    );
    assert_eq!(
        report.failures[0].message,
        "ModuleNotFoundError: No module named 'missing_thing'"
    );
}

#[test]
fn cargo_adds_up_its_test_binaries() {
    let report = report(sample!("cargo"), "cargo test");
    assert_eq!(report.failed_label, "4 failed");
    assert_eq!(report.passed_label, "4 passed");
    assert_eq!(
        places(&report),
        [
            "src/lib.rs:9 tests::adds_tax",
            "src/lib.rs:22 tests::never_panics",
            " tests::returns_err",
            "tests/cart.rs:4 breaks",
        ]
    );
    assert_eq!(
        report.failures[0].message,
        "assertion `left == right` failed: tax is missing\n  left: 200\n right: 210"
    );
    assert_eq!(report.failures[2].message, "Error: \"no card\"");
    assert_eq!(
        passed(&report),
        [
            "tests::zero",
            "tests::panics",
            "empties",
            "src/lib.rs - (line 1)"
        ]
    );
}

#[test]
fn go_lists_the_tests_it_names_and_the_packages_that_did_not_build() {
    for (output, label, passes) in [
        (
            sample!("go"),
            "1 package passed",
            vec!["example.com/shop/ok"],
        ),
        (
            sample!("go_verbose"),
            "4 passed",
            vec!["TestTotal/zero", "TestFine", "TestA", "TestB"],
        ),
    ] {
        let report = report(output, "go test ./...");
        assert_eq!(report.failed_label, "3 failed, 1 not run");
        assert_eq!(report.passed_label, label);
        assert_eq!(
            places(&report),
            [
                "nobuild/n_test.go:3 example.com/shop/nobuild (Not run)",
                "calc_test.go:6 TestTotal/adds_tax",
                "calc_test.go:12 TestMulti",
                "panics/p_test.go:3 TestBoom",
            ]
        );
        assert_eq!(report.failures[1].message, "total(100) = 200, want 210");
        assert_eq!(
            report.failures[3].message,
            "panic: assignment to entry in nil map"
        );
        assert_eq!(passed(&report), passes);
    }
}

#[test]
fn go_finds_a_file_in_its_package() {
    let module = tempfile::tempdir().unwrap();
    std::fs::create_dir_all(module.path().join("calc")).unwrap();
    std::fs::write(module.path().join("calc/calc_test.go"), "").unwrap();
    let mut reader = Reader::default();
    sample!("go").lines().for_each(|line| reader.line(line));
    let report = reader.report(&Ran {
        cmd: "go test ./...",
        rerun: None,
        folder: &module.path().to_string_lossy(),
    });
    assert_eq!(report.unwrap().failures[1].file, "calc/calc_test.go");
}

#[test]
fn mocha_and_node_name_their_tests() {
    let mocha = report(sample!("mocha"), "npx mocha");
    assert_eq!(mocha.failed_label, "2 failed");
    assert_eq!(
        places(&mocha),
        [
            "test/price.js:3 total › adds tax",
            "test/price.js:5 total › with a coupon › takes 10% off"
        ]
    );
    assert_eq!(mocha.failures[1].message, "Error: no coupon");
    assert_eq!(passed(&mocha), ["top level", "total › zero"]);

    let node = report(sample!("node"), "node --test");
    assert_eq!(node.failed_label, "2 failed");
    assert_eq!(
        places(&node),
        [
            "test/price.test.js:4 adds tax",
            "test/price.test.js:8 top level"
        ]
    );
    assert_eq!(passed(&node), ["fine", "total › zero"]);
}

#[test]
fn what_does_not_add_up_is_no_report() {
    let without = |output: &str, line: &str| {
        let kept: Vec<&str> = output.lines().filter(|l| !l.contains(line)).collect();
        assert!(kept.len() < output.lines().count(), "{line}");
        kept.join("\n")
    };
    for (output, line) in [
        (sample!("vitest5"), "FAIL "),
        (sample!("jest"), "adds tax"),
        (sample!("pytest"), "FAILED"),
        (sample!("cargo"), "    tests::adds_tax"),
        (sample!("playwright"), "› top level"),
        (sample!("mocha"), "2) total"),
        (sample!("node"), "test at "),
        (sample!("go"), "--- FAIL: TestBoom"),
    ] {
        assert_eq!(read(&without(output, line), "npm test"), None, "{line}");
    }
}

#[test]
fn two_runs_in_one_output_are_no_report() {
    let twice = |output: &str| [output, output].join("\n");
    for output in [
        twice(sample!("vitest5")),
        twice(sample!("jest")),
        twice(sample!("pytest")),
        twice(sample!("playwright")),
        [sample!("vitest5"), sample!("pytest")].join("\n"),
    ] {
        assert_eq!(read(&output, "npm test"), None);
    }
}

#[test]
fn other_output_is_no_report() {
    for output in [
        "",
        "> web@1.0.0 build\n> vite build\n\n✓ 312 modules transformed.\n✓ built in 1.42s",
        "   Compiling shop v0.1.0\nerror[E0308]: mismatched types\nerror: could not compile `shop`",
        "2 passed\n1 failed\nTests: maybe\nFAIL",
    ] {
        assert_eq!(read(output, "npm test"), None, "{output}");
    }
}

#[test]
fn a_cargo_run_that_crashed_is_no_report() {
    let crashed: Vec<&str> = sample!("cargo")
        .lines()
        .take_while(|line| !line.starts_with("test result: ") || line.contains("3 failed"))
        .collect();
    assert_eq!(read(&crashed.join("\n"), "cargo test"), None);
}

#[test]
fn paths_inside_the_runs_folder_start_from_it() {
    assert_eq!(
        text::from_folder("/work/shop/src/a.ts", &text::spellings("/work/shop/")),
        "src/a.ts"
    );
    assert_eq!(
        text::from_folder("/work/shopping/a.ts", &text::spellings("/work/shop")),
        "/work/shopping/a.ts"
    );
    assert_eq!(
        text::from_folder("src/a.ts", &text::spellings("/work/shop")),
        "src/a.ts"
    );
}

#[test]
fn a_chatty_run_keeps_only_its_end() {
    let mut reader = Reader::default();
    let line = "x".repeat(1_000);
    for _ in 0..5_000 {
        reader.line(&line);
    }
    assert!(reader.bytes <= MAX_BYTES);
    sample!("cargo").lines().for_each(|line| reader.line(line));
    let ran = Ran {
        cmd: "cargo test",
        rerun: None,
        folder: "",
    };
    assert_eq!(reader.report(&ran).unwrap().failed_label, "4 failed");
}

#[test]
fn a_long_list_is_cut_and_says_so() {
    let mut output = String::from("running 500 tests\n");
    for n in 0..500 {
        output.push_str(&format!("test case_{n} ... ok\n"));
    }
    output.push_str(
        "\ntest result: ok. 500 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.1s",
    );
    let report = report(&output, "cargo test");
    assert_eq!(report.passes.len(), MAX_PASSES);
    assert_eq!(report.passes_note, "And 200 more");
}
