use super::*;
use serde_json::json;

const FILE: &str = r#"{
  "numStartups": 12,
  "mcpServers": {
    "zeta": {
      "command": "z"
    },
    "alpha": {
      "command": "a"
    }
  },
  "projects": {
    "/work/shop": {
      "allowedTools": [],
      "lastCost": 0.10000000000000001
    }
  }
}
"#;

#[test]
fn a_new_member_goes_last_in_the_files_own_layout() {
    let next = splice(
        FILE,
        &[Edit::set(
            &["mcpServers", "beta"],
            Json::Object(vec![
                ("type".into(), json!("stdio").into()),
                ("command".into(), json!("b").into()),
            ]),
        )],
    )
    .unwrap()
    .unwrap();
    assert!(next.contains(
        "    \"alpha\": {\n      \"command\": \"a\"\n    },\n    \"beta\": {\n      \"type\": \"stdio\",\n      \"command\": \"b\"\n    }\n  },"
    ));
    assert!(
        next.contains("\"lastCost\": 0.10000000000000001"),
        "untouched values keep their text"
    );
    assert!(
        next.find("zeta").unwrap() < next.find("alpha").unwrap(),
        "key order is the user's"
    );
    assert!(next.ends_with("}\n"));
}

#[test]
fn removing_and_nested_creation_change_only_their_members() {
    let next = splice(
        FILE,
        &[
            Edit::remove(&["mcpServers", "zeta"]),
            Edit::set(
                &["projects", "/work/new", "disabledMcpServers"],
                json!(["alpha"]),
            ),
        ],
    )
    .unwrap()
    .unwrap();
    let v: Value = serde_json::from_str(&next).unwrap();
    assert!(v["mcpServers"].get("zeta").is_none());
    assert_eq!(
        v["projects"]["/work/new"]["disabledMcpServers"],
        json!(["alpha"])
    );
    assert_eq!(v["projects"]["/work/shop"]["allowedTools"], json!([]));
}

#[test]
fn an_edit_that_changes_nothing_writes_nothing() {
    assert!(splice(FILE, &[Edit::remove(&["mcpServers", "missing"])])
        .unwrap()
        .is_none());
    assert!(splice(FILE, &[Edit::remove(&["nowhere", "x"])])
        .unwrap()
        .is_none());
    assert!(splice(FILE, &[Edit::set(&["numStartups"], json!(12))])
        .unwrap()
        .is_none());
}

#[test]
fn four_space_and_tab_files_keep_their_indentation() {
    let four = "{\n    \"mcpServers\": {\n        \"a\": {\n            \"command\": \"a\"\n        }\n    }\n}\n";
    let next = splice(
        four,
        &[Edit::set(&["mcpServers", "b"], json!({ "command": "b" }))],
    )
    .unwrap()
    .unwrap();
    assert!(next.contains("        \"b\": {\n            \"command\": \"b\"\n        }"));
    let tabs = four.replace("    ", "\t");
    let next = splice(
        &tabs,
        &[Edit::set(&["mcpServers", "b"], json!({ "command": "b" }))],
    )
    .unwrap()
    .unwrap();
    assert!(next.contains("\t\t\"b\": {\n\t\t\t\"command\": \"b\"\n\t\t}"));
}

#[test]
fn a_file_with_comments_is_refused_without_quoting_it() {
    let jsonc = "{\n  // my servers\n  \"mcpServers\": { \"a\": { \"env\": { \"K\": \"sk-live-secret\" } } }\n}";
    let err = splice(jsonc, &[Edit::remove(&["mcpServers", "a"])]).unwrap_err();
    assert!(err.contains("comments"));
    assert!(!err.contains("sk-live-secret"));
    let wrong_shape = r#"{ "mcpServers": "sk-live-secret" }"#;
    let err = splice(wrong_shape, &[Edit::set(&["mcpServers", "a"], json!({}))]).unwrap_err();
    assert!(!err.contains("sk-live-secret"));
}

#[test]
fn edit_file_writes_through_a_link_and_keeps_the_link() {
    let dir = std::env::temp_dir().join(format!("lpm-jsonsplice-link-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("real")).unwrap();
    let real = dir.join("real").join(".mcp.json");
    std::fs::write(&real, FILE).unwrap();
    let link = dir.join(".mcp.json");
    #[cfg(unix)]
    std::os::unix::fs::symlink(&real, &link).unwrap();
    #[cfg(windows)]
    if std::os::windows::fs::symlink_file(&real, &link).is_err() {
        let _ = std::fs::remove_dir_all(&dir);
        return;
    }
    let wrote = edit_file(&link, Missing::Skip, |text| {
        splice(text, &[Edit::remove(&["mcpServers", "zeta"])])
    })
    .unwrap();
    assert!(wrote);
    assert!(std::fs::symlink_metadata(&link)
        .unwrap()
        .file_type()
        .is_symlink());
    let v: Value = serde_json::from_str(&std::fs::read_to_string(&real).unwrap()).unwrap();
    assert!(v["mcpServers"].get("zeta").is_none());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn edit_file_creates_a_missing_file_only_when_asked() {
    let dir = std::env::temp_dir().join(format!("lpm-jsonsplice-new-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let file = dir.join("sub").join(".mcp.json");
    let add = |text: &str| {
        splice(
            text,
            &[Edit::set(&["mcpServers", "a"], json!({ "command": "a" }))],
        )
    };
    assert!(!edit_file(&file, Missing::Skip, add).unwrap());
    assert!(!file.exists());
    assert!(edit_file(
        &file,
        Missing::Create {
            mode: 0o644,
            empty: "{}\n"
        },
        add
    )
    .unwrap());
    let v: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
    assert_eq!(v, json!({ "mcpServers": { "a": { "command": "a" } } }));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn a_change_that_refuses_leaves_the_file_as_it_was() {
    let dir = std::env::temp_dir().join(format!("lpm-jsonsplice-refuse-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join(".claude.json");
    std::fs::write(&file, FILE).unwrap();
    let err = edit_file(&file, Missing::Skip, |_| {
        Err::<Option<String>, _>("modified".into())
    })
    .unwrap_err();
    assert_eq!(err, "modified");
    assert_eq!(std::fs::read_to_string(&file).unwrap(), FILE);
    assert_eq!(
        std::fs::read_dir(&dir).unwrap().count(),
        1,
        "no temp file left behind"
    );
    let _ = std::fs::remove_dir_all(&dir);
}
