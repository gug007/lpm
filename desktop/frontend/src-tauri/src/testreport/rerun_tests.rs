use super::super::{Failure, Passes};
use super::*;

fn found(tool: Tool, tests: &[(&str, &[&str])]) -> Found {
    let failure = |(spec, title): &(&str, &[&str])| Failure {
        name: title.join("::"),
        spec: spec.to_string(),
        title: title.iter().map(|t| t.to_string()).collect(),
        tag: if title.is_empty() { NOT_RUN } else { "" },
        ..Failure::default()
    };
    Found {
        tool,
        failed: tests.len() as u32,
        not_run: 0,
        passed: 0,
        failures: tests.iter().map(failure).collect(),
        passes: Passes::Tests(Vec::new()),
    }
}

fn rerun(cmd: &str, head: &str, found: &Found) -> Option<String> {
    let head: Vec<String> = head.lines().map(str::to_string).collect();
    let ran = Ran {
        cmd,
        rerun: None,
        folder: "",
    };
    command(&ran, &head, found)
}

const TAX: &str = "'(?:^| )(?:total (?:> )?adds tax)$'";

fn tax() -> Found {
    found(
        Tool::Vitest,
        &[("src/price.test.ts", &["total", "adds tax"])],
    )
}

#[test]
fn a_plain_command_takes_the_filter_at_its_end() {
    for cmd in [
        "vitest",
        "npx vitest run",
        "CI=1 npx vitest run --coverage",
        "cd web && pnpm exec vitest run",
        "./node_modules/.bin/vitest run --config \"vite config.ts\"",
    ] {
        assert_eq!(
            rerun(cmd, "", &tax()),
            Some(format!("{cmd} src/price.test.ts -t {TAX}")),
            "{cmd}"
        );
    }
}

#[test]
fn a_package_script_takes_it_when_the_script_is_the_tool() {
    let npm = "\n> web@1.0.0 test\n> vitest run\n";
    let yarn = "yarn run v1.22.22\n$ vitest run";
    for (cmd, head, dashes) in [
        ("npm test", npm, " --"),
        ("npm run test", npm, " --"),
        ("npm test --workspace=web", npm, " --"),
        ("npm test -- --bail", npm, ""),
        ("pnpm test", npm, ""),
        ("pnpm --filter web test", npm, ""),
        ("yarn test", yarn, ""),
        ("yarn workspace web test", yarn, ""),
        ("bun run test", "$ vitest run", ""),
        (
            "pnpm test",
            "> web@1.0.0 test /work/web\n> tsc && vitest run",
            "",
        ),
    ] {
        assert_eq!(
            rerun(cmd, head, &tax()),
            Some(format!("{cmd}{dashes} src/price.test.ts -t {TAX}")),
            "{cmd}"
        );
    }
}

#[test]
fn there_is_none_when_it_might_not_reach_the_tool() {
    let script = "> web@1.0.0 test\n> vitest run";
    for (cmd, head) in [
        ("vitest run | tee log.txt", ""),
        ("vitest run > log.txt", ""),
        ("vitest run; echo done", ""),
        ("vitest run || true", ""),
        ("vitest run # all", ""),
        ("vitest run &", ""),
        ("(cd web; vitest run)", ""),
        ("vitest run && echo done", ""),
        ("vitest run\necho done", ""),
        ("vitest run -t total", ""),
        ("make test", ""),
        ("docker compose exec web npx vitest run", ""),
        ("jest", ""),
        ("npm test", ""),
        (
            "npm test",
            "> web@1.0.0 test\n> npm run unit\n\n> web@1.0.0 unit\n> vitest run",
        ),
        ("npm test", "> web@1.0.0 test\n> vitest run | cat"),
        ("npm test", "> web@1.0.0 test\n> vitest run -t total"),
        ("pnpm test -- --bail", script),
        ("pnpm -r test", script),
        ("bun test", script),
    ] {
        assert_eq!(rerun(cmd, head, &tax()), None, "{cmd}");
    }
}

#[test]
fn the_failed_tests_can_be_run_alone_again() {
    let ran = Ran {
        cmd: "npm test",
        rerun: Some("npm test -- src/price.test.ts src/a.test.ts -t x"),
        folder: "",
    };
    let head = [
        "> web@1.0.0 test",
        "> vitest run src/price.test.ts src/a.test.ts -t (x)$",
    ];
    assert_eq!(
        command(&ran, &head.map(str::to_string), &tax()),
        Some(format!("npm test -- src/price.test.ts -t {TAX}"))
    );
}

#[test]
fn files_that_never_ran_have_no_names_to_pick() {
    let tests: [(&str, &[&str]); 3] = [
        ("src/broken.test.ts", &[]),
        ("src/price.test.ts", &["total"]),
        ("src/price.test.ts", &["other"]),
    ];
    assert_eq!(
        rerun("npx vitest run", "", &found(Tool::Vitest, &tests)).unwrap(),
        "npx vitest run src/broken.test.ts src/price.test.ts"
    );
    assert_eq!(
        rerun("npx vitest run src", "", &found(Tool::Vitest, &tests)),
        None
    );
    assert_eq!(
        rerun("npx jest", "", &found(Tool::Jest, &tests)).unwrap(),
        "npx jest --runTestsByPath src/broken.test.ts src/price.test.ts"
    );
}

#[test]
fn a_name_reaches_the_tool_as_it_is() {
    let one = found(Tool::Jest, &[("a.test.js", &["doesn't charge $5 (twice)"])]);
    assert_eq!(
        rerun("npx jest", "", &one).unwrap(),
        r"npx jest -t '^(?:doesn'\''t charge \$5 \(twice\))$' --runTestsByPath a.test.js"
    );
}

#[test]
fn every_tool_has_its_own_filter() {
    let playwright = found(Tool::Playwright, &[("tests/cart.spec.ts:3", &["api"])]);
    let route = found(Tool::Playwright, &[("tests/[id].spec.ts:3", &[""])]);
    let pytest = found(
        Tool::Pytest,
        &[("test_price.py", &["test_price.py::test_case[a b]"])],
    );
    let cargo = found(
        Tool::Cargo,
        &[
            ("", &["tests", "adds_tax"]),
            ("", &["src/lib.rs - (line 1)"]),
        ],
    );
    let go = found(
        Tool::Go,
        &[
            ("shop/calc", &["TestTotal/adds_tax"]),
            ("shop/calc", &["TestTotal/b"]),
        ],
    );
    let unbuilt = found(Tool::Go, &[("shop/calc", &[])]);
    let mocha = found(Tool::Mocha, &[("", &["total", "adds tax"])]);
    let node = found(Tool::Node, &[("", &["adds tax"])]);
    for (cmd, found, expected) in [
        ("npx playwright test", &playwright, Some("npx playwright test tests/cart.spec.ts:3 --project=api")),
        (
            "npx playwright test --project=api",
            &playwright,
            Some("npx playwright test --project=api tests/cart.spec.ts:3"),
        ),
        ("npx playwright test", &route, Some(r"npx playwright test 'tests/\[id\]\.spec\.ts:3'")),
        ("npx playwright test tests/cart", &playwright, None),
        ("uv run pytest -x tests", &pytest, Some("uv run pytest -x tests --lf")),
        ("python -m pytest", &pytest, Some("python -m pytest --lf")),
        ("source .venv/bin/activate && pytest", &pytest, Some("source .venv/bin/activate && pytest --lf")),
        ("pytest -p no:cacheprovider", &pytest, None),
        ("cargo test", &cargo, Some("cargo test -- --exact tests::adds_tax 'src/lib.rs - (line 1)'")),
        (
            "cargo +nightly test -p shop -- --nocapture",
            &cargo,
            Some("cargo +nightly test -p shop -- --nocapture --exact tests::adds_tax 'src/lib.rs - (line 1)'"),
        ),
        ("cargo build", &cargo, None),
        ("go test ./...", &go, Some("go test ./... -run '^(TestTotal)$'")),
        ("go test ./... -args -x", &go, None),
        ("go test ./...", &unbuilt, None),
        ("npx mocha", &mocha, Some("npx mocha -g '^(?:total adds tax)$'")),
        ("node --test", &node, None),
    ] {
        assert_eq!(rerun(cmd, "", found).as_deref(), expected, "{cmd}");
    }
}
