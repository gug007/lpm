use super::*;
use clap::Parser;

fn found() -> Found {
    let item = |id: &str, name: &str, bytes: u64, tick: bool| {
        json!({ "id": id, "name": name, "bytes": bytes, "tick": tick, "group": "build",
            "project": id.strip_prefix("build/"), "usedAt": null, "parts": [], "note": null })
    };
    let mut unticked = item("build/not", "Not this", 1, false);
    unticked["unticked"] = json!(true);
    let reply = json!({
        "ok": true,
        "space": { "free": 41_200_000_000u64, "total": 994_000_000_000u64 },
        "groups": [
            { "id": "build", "name": "Build files", "safe": true, "bytes": 3, "items": [
                item("build/web", "Web shop", 2, true),
                item("build/today", "Today", 1, false),
                unticked,
                item("build/npm", "npm", 1, true),
            ] },
            { "id": "caches", "name": "Download caches", "safe": true, "bytes": 1,
              "items": [item("cache/npm", "npm", 1, true)] },
            { "id": "packages", "name": "Installed packages", "safe": false, "bytes": 1,
              "items": [item("packages/web", "Web shop", 1, false), item("packages/api", "API", 1, false)] },
        ],
        "leftAlone": [
            { "id": "project/open", "name": "Open", "why": "Its services are running", "inUse": true, "kept": false }
        ],
        "problems": [],
    });
    read(&reply).unwrap()
}

fn picked(typed: &[&str]) -> Result<Vec<String>, (i32, String)> {
    let typed: Vec<String> = typed.iter().map(|word| word.to_string()).collect();
    pick(&found(), &typed)
        .map(|own| own.iter().map(|(_, item)| item.id.clone()).collect())
        .map_err(|e| (e.code(), e.message().to_string()))
}

#[test]
fn takes_everything_ticked_unless_something_is_named() {
    assert_eq!(
        picked(&[]).unwrap(),
        ["build/web", "build/npm", "cache/npm"]
    );
    assert_eq!(picked(&["build/web"]).unwrap(), ["build/web"]);
    assert_eq!(
        picked(&["web shop", "build/web", "web"]).unwrap(),
        ["build/web"]
    );
    assert_eq!(picked(&["cache/npm"]).unwrap(), ["cache/npm"]);
}

#[test]
fn a_project_or_what_xcode_built_names_each_ticked_build_of_it() {
    let item = |id: &str, name: &str, folder: Option<&str>, tick: bool| {
        json!({ "id": id, "name": name, "folder": folder, "bytes": 1, "tick": tick,
            "project": id.strip_prefix("build/").and_then(|id| id.split('/').next()) })
    };
    let reply = json!({
        "groups": [{ "name": "Build files", "safe": true, "bytes": 5, "items": [
            item("build/web/core/target", "Web shop", Some("core/target"), true),
            item("build/web/web/.next", "Web shop", Some("web/.next"), true),
            item("build/web/app/target", "Web shop", Some("app/target"), false),
            item("build/web-2/target", "Web shop", None, false),
            item("cache/xcode/Shop-a", "Xcode", Some("Shop"), true),
            item("cache/xcode/shared", "Xcode", None, true),
        ] }],
        "leftAlone": [
            { "id": "project/open", "name": "Open", "why": "Its services are running" },
            { "id": "cache/xcode/Mine-a", "name": "Xcode · Mine", "why": "It's open" },
        ],
    });
    let found = read(&reply).unwrap();
    let picked = |word: &str| -> Vec<String> {
        let picked = pick(&found, &[word.to_string()]).unwrap();
        picked.iter().map(|(_, item)| item.id.clone()).collect()
    };
    for all in ["web", "Web shop", "build/web"] {
        assert_eq!(
            picked(all),
            ["build/web/core/target", "build/web/web/.next"]
        );
    }
    for one in ["build/web/core/target", "web shop · core/target"] {
        assert_eq!(picked(one), ["build/web/core/target"]);
    }
    for xcode in ["xcode", "cache/xcode"] {
        assert_eq!(picked(xcode), ["cache/xcode/Shop-a", "cache/xcode/shared"]);
    }
    let why = |word: &str| match pick(&found, &[word.to_string()]) {
        Err(why) => why.message().to_string(),
        Ok(_) => panic!("{word}"),
    };
    assert!(why("build/web/app/target").contains("Web shop · app/target was used"));
    assert!(why("build/open/core/target").contains("Its services are running"));
    assert!(why("cache/xcode/Mine-a").contains("It's open"));
    assert!(why("build").contains("nothing to clean is called"));
}

#[test]
fn refuses_what_is_the_users_to_decide() {
    for word in ["packages/web", "packages/api", "API"] {
        let (code, why) = picked(&[word]).unwrap_err();
        assert_eq!(code, 2, "{word}");
        assert!(why.contains("Disk space page"), "{why}");
    }
    assert!(picked(&["build/web", "packages/api"]).is_err());
}

#[test]
fn says_why_a_named_item_stays() {
    let (code, why) = picked(&["today"]).unwrap_err();
    assert!(code == 1 && why.contains("used in the last day"), "{why}");
    let (code, why) = picked(&["build/not"]).unwrap_err();
    assert!(code == 1 && why.contains("isn't ticked"), "{why}");
    for word in ["open", "build/open"] {
        let (code, why) = picked(&[word]).unwrap_err();
        assert!(
            code == 1 && why.contains("Its services are running"),
            "{why}"
        );
    }
    let (code, why) = picked(&["nothing"]).unwrap_err();
    assert!(code == 2 && why.contains("\"nothing\""), "{why}");
    let (code, why) = picked(&["npm"]).unwrap_err();
    assert!(code == 2 && why.contains("build/npm, cache/npm"), "{why}");
}

#[test]
fn only_a_clear_yes_is_one() {
    assert!(is_yes("y\n") && is_yes(" YES \n"));
    assert!(!is_yes("\n") && !is_yes("n\n") && !is_yes("yeah no\n") && !is_yes(""));
}

#[test]
fn an_item_still_there_is_a_failure() {
    let done = |problem: Value| {
        json!({ "ok": true, "freed": 5, "items": [
            { "id": "build/web", "freed": 5, "problem": null },
            { "id": "cache/npm", "freed": 0, "problem": problem },
        ] })
    };
    assert!(still_there(&done(Value::Null)).is_ok());
    let err = still_there(&done(json!("npm is running"))).unwrap_err();
    assert_eq!((err.code(), err.message()), (1, "1 of 2 not fully cleaned"));
}

#[test]
fn clean_takes_names_and_its_own_flags() {
    let command = |args: &[&str]| match crate::Cli::try_parse_from(args).map(|cli| cli.command) {
        Ok(crate::Commands::Disk { command, json }) => Some((command, json)),
        _ => None,
    };
    assert!(matches!(
        command(&["lpm", "disk", "--json"]),
        Some((None, true))
    ));
    let clean = command(&["lpm", "disk", "clean", "web", "cache/npm", "--yes"]);
    assert!(matches!(
        clean,
        Some((Some(Command::Clean { items, yes: true, json: false }), false)) if items == ["web", "cache/npm"]
    ));
    assert!(command(&["lpm", "disk", "web"]).is_none());
}

#[test]
fn without_a_terminal_it_needs_a_yes() {
    let dir = tempfile::tempdir().unwrap();
    let ctx = Ctx {
        lpm_dir: dir.path().to_path_buf(),
        socket_override: None,
    };
    let refused = |yes: bool| clean(&ctx, &[], yes, true).unwrap_err();
    assert_eq!(refused(false).code(), 2);
    assert!(refused(false).message().contains("--yes"));
    assert!(refused(true).message().contains("not running"));
}

#[cfg(unix)]
mod with_an_app {
    use super::*;
    use crate::statussock::net::UnixListener;
    use std::io::{BufRead, BufReader, Write};

    /// An app that answers `ping`, then each request in turn with `replies`.
    fn app(replies: Vec<String>) -> (tempfile::TempDir, Ctx, std::thread::JoinHandle<Vec<Value>>) {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        let listener = UnixListener::bind(ctx.socket_path()).unwrap();
        let asked = std::thread::spawn(move || {
            let mut asked = Vec::new();
            let mut replies = replies.into_iter();
            while replies.len() > 0 {
                let (mut stream, _) = listener.accept().unwrap();
                let mut line = String::new();
                BufReader::new(stream.try_clone().unwrap())
                    .read_line(&mut line)
                    .unwrap();
                if line.trim() == "ping" {
                    writeln!(stream, "PONG").unwrap();
                    continue;
                }
                let hex = line.trim().strip_prefix("disk --request-hex=").unwrap();
                asked.push(serde_json::from_slice(&crate::exec_output::unhex(hex)).unwrap());
                write!(stream, "{}", replies.next().unwrap()).unwrap();
            }
            asked
        });
        (dir, ctx, asked)
    }

    const LOOK: &str = concat!(
        r#"PROGRESS {"checking":"Web","nth":1,"of":1}"#,
        "\n",
        r#"{"ok":true,"groups":[{"id":"build","name":"Build files","safe":true,"bytes":5,"items":["#,
        r#"{"id":"build/web","name":"Web","bytes":5,"tick":true},"#,
        r#"{"id":"build/new","name":"New","bytes":5,"tick":false}]}],"leftAlone":[],"problems":[]}"#,
        "\n"
    );

    #[test]
    fn asks_the_app_by_id_and_never_for_more_than_is_ticked() {
        let done = concat!(
            r#"PROGRESS {"cleaning":"build/web","nth":1,"of":1}"#,
            "\n",
            r#"{"ok":true,"freed":5,"items":[{"id":"build/web","freed":5,"problem":null,"kept":0}]}"#,
            "\n"
        );
        let (_dir, ctx, asked) = app(vec![LOOK.into(), done.into()]);
        clean(&ctx, &[], true, true).unwrap();
        let asked = asked.join().unwrap();
        assert_eq!(
            (&asked[0]["op"], &asked[0]["items"]),
            (&json!("look"), &json!([]))
        );
        assert_eq!(
            (&asked[1]["op"], &asked[1]["items"]),
            (&json!("clean"), &json!(["build/web"]))
        );
    }

    #[test]
    fn an_app_that_refuses_or_is_too_old_says_so() {
        let refusal = "{\"ok\":false,\"usage\":false,\"error\":\"still going\"}\n";
        let (_dir, ctx, asked) = app(vec![LOOK.into(), refusal.into()]);
        assert_eq!(
            clean(&ctx, &[], true, true).unwrap_err().message(),
            "still going"
        );
        asked.join().unwrap();
        let (_dir, ctx, asked) = app(vec!["ERROR: unknown command\n".into()]);
        assert!(show(&ctx, true)
            .unwrap_err()
            .message()
            .contains("newer build"));
        asked.join().unwrap();
    }
}
