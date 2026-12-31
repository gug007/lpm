use super::*;

fn at_work(line: &str) -> Vec<&'static str> {
    use Tool::*;
    [
        Npm, Yarn, Pip, Gradle, Go, Cargo, CocoaPods, Xcode, NodeGyp, Pnpm, Uv,
    ]
    .into_iter()
    .filter(|tool| tool.is_at_work(line))
    .map(Tool::name)
    .collect()
}

#[test]
fn an_install_uses_the_cache_and_a_script_does_not() {
    for (line, tools) in [
        ("npm install", vec!["npm"]),
        ("npm ci --prefer-offline", vec!["npm"]),
        ("node /opt/homebrew/bin/npm-cli.js --silent i", vec!["npm"]),
        (
            r#""C:\Program Files\nodejs\node.exe" "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" install"#,
            vec!["npm"],
        ),
        ("npm run dev", vec![]),
        ("npm exec @playwright/mcp@latest", vec![]),
        ("node /usr/local/bin/yarn", vec!["Yarn"]),
        ("node /usr/local/bin/yarn add left-pad", vec!["Yarn"]),
        ("node /usr/local/bin/yarn dev", vec![]),
    ] {
        assert_eq!(at_work(line), tools, "{line}");
    }
}

#[test]
fn other_tools_count_whatever_they_do() {
    for (line, tools) in [
        ("/usr/bin/python3 -m pip install torch", vec!["pip"]),
        ("/usr/bin/python3 /usr/local/bin/pip3.12 list", vec!["pip"]),
        (
            "/usr/bin/java -cp x org.gradle.launcher.daemon.bootstrap.GradleDaemon 9.0",
            vec!["Gradle"],
        ),
        ("/opt/homebrew/bin/go test ./...", vec!["Go"]),
        ("/opt/go/pkg/tool/darwin_arm64/compile -o x", vec!["Go"]),
        ("ruby /usr/local/bin/pod install", vec!["CocoaPods"]),
        (
            "/Applications/Xcode.app/Contents/MacOS/Xcode",
            vec!["Xcode"],
        ),
        ("xcodebuild -scheme App", vec!["Xcode"]),
        ("/Users/me/.cargo/bin/cargo build", vec!["Cargo"]),
        ("cargo-watch -x run", vec!["Cargo"]),
        ("rustc --crate-name web", vec!["Cargo"]),
        (
            "node /opt/npm/node_modules/node-gyp/bin/node-gyp.js rebuild",
            vec!["node-gyp"],
        ),
        ("node /Users/me/Library/pnpm/pnpm.cjs install", vec!["pnpm"]),
        ("pnpm store prune", vec!["pnpm"]),
        ("pnpm dev", vec![]),
        ("uv run server.py", vec!["uv"]),
        ("/opt/homebrew/bin/uvx some-mcp", vec!["uv"]),
    ] {
        assert_eq!(at_work(line), tools, "{line}");
    }
}

#[test]
fn an_editors_helper_reads_what_was_downloaded_but_no_build() {
    let gopls = "/opt/homebrew/bin/gopls serve";
    assert!(Tool::GoModules.is_at_work(gopls) && !Tool::Go.is_at_work(gopls));
    assert!(Tool::GoModules.is_at_work("go test ./..."));
    assert!(Tool::Cargo.is_at_work("/Users/me/.cargo/bin/rust-analyzer"));
}

#[test]
fn an_agents_prompt_names_no_tool() {
    for line in [
        "claude --model opus fix the npm install and the go build",
        "/opt/homebrew/bin/gopls serve",
        "vim docs/pod.md",
    ] {
        assert_eq!(at_work(line), Vec::<&str>::new(), "{line}");
    }
}

#[cfg(unix)]
#[test]
fn a_program_naming_the_cache_counts() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("app");
    std::fs::write(&file, "").unwrap();
    assert_eq!(Tool::CocoaPods.used_by(dir.path()), Ok(None));
    let mut reads = osproc::command("tail");
    let mut reads = reads.arg("-f").arg(&file).spawn().unwrap();
    let used = Tool::CocoaPods.used_by(dir.path());
    reads.kill().unwrap();
    reads.wait().unwrap();
    assert_eq!(used, Ok(Some("tail is using it right now".into())));
}

#[test]
fn says_what_to_do_only_when_that_helps() {
    let why = |tool: Tool, lines: &[&str]| {
        let lines: Vec<String> = lines.iter().map(|line| line.to_string()).collect();
        tool.why_busy(&lines, Path::new("/me/cache"))
            .unwrap_or_default()
    };
    let helper = format!("/usr/bin/java -cp x {GRADLE_HELPER} 9.0");
    let build = "/usr/bin/java -cp x org.gradle.wrapper.GradleWrapperMain assemble";
    let xcode = "/Applications/Xcode.app/Contents/MacOS/Xcode";
    for (tool, lines, said) in [
        (
            Tool::Gradle,
            vec![&*helper],
            "Its helper is still running. It usually stops 3 hours after the last build",
        ),
        (
            Tool::Gradle,
            vec![&*helper, build],
            "It's at work right now",
        ),
        (
            Tool::Xcode,
            vec![xcode],
            "It's open. Close it to clean this",
        ),
        (
            Tool::Swift,
            vec![xcode],
            "Xcode is open. Close it to clean this",
        ),
        (
            Tool::Xcode,
            vec![xcode, "xcodebuild -scheme App"],
            "It's at work right now",
        ),
        (Tool::Npm, vec!["npm install"], "It's at work right now"),
        (
            Tool::Npm,
            vec!["node x --at /me/cache"],
            "Another program is using it right now",
        ),
        (Tool::Go, vec!["claude go"], ""),
    ] {
        assert_eq!(why(tool, &lines), said, "{lines:?}");
    }
}

#[test]
fn windows_names_a_folder_with_either_slash_and_in_any_case() {
    let ndk = Path::new(r"C:\Me\Android/Sdk\ndk\21.9");
    assert!(names_folder(
        r"C:\Me\Android/Sdk\ndk\21.9\clang.exe -c a.c",
        ndk
    ));
    for line in [
        r"C:\Me\Android\Sdk\ndk\21.9\clang.exe -c a.c",
        "ninja c:/me/android/sdk/ndk/21.9/clang.exe",
    ] {
        assert_eq!(names_folder(line, ndk), cfg!(windows), "{line}");
    }
    assert!(!names_folder(r"C:\Me\Android\Sdk\ndk\30.0\clang.exe", ndk));
}

#[cfg(unix)]
#[test]
fn a_command_that_hangs_is_ended() {
    let mut slow = osproc::command("sleep");
    slow.arg("30");
    let why = output_within(slow, Duration::from_millis(50)).unwrap_err();
    assert!(matches!(why, ToolError::Silent(_)), "{why}");
    let mut quick = osproc::command("echo");
    quick.arg("hi");
    assert_eq!(
        output_within(quick, Duration::from_secs(20)).unwrap(),
        "hi\n"
    );
}
