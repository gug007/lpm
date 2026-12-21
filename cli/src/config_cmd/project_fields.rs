use super::{
    string_at, validate_bool_field, validate_keys, validate_string_field, validate_string_list,
    Mapping, Report, Value,
};
use std::path::{Component, Path};

const WORK_STATES: [&str; 4] = ["in_progress", "blocked", "done", "custom"];

// `claudeAccount` or `codexAccount`. The app turns an id into a directory name
// under ~/.lpm/claude-accounts or ~/.lpm/codex-accounts; an empty id means the
// main login and stops a duplicate inheriting its parent's.
pub(super) fn validate_account(root: &Mapping, key: &str, report: &mut Report) {
    if !root.contains_key(Value::String(key.into())) {
        return;
    }
    let field = format!("config.{key}");
    validate_string_field(root, key, &field, report);
    let Some(id) = string_at(root, key) else {
        return;
    };
    if !id
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        report.error(
            &field,
            "expected an account id of letters, digits, '-' or '_'",
        );
    }
}

const MAX_CLAUDE_ACCOUNTS: usize = 3;

// An ordered list the app picks new Claude sessions from; `default` is the
// main login. Ids become directory names, like `claudeAccount`.
pub(super) fn validate_claude_accounts(root: &Mapping, report: &mut Report) {
    let Some(value) = root.get(Value::String("claudeAccounts".into())) else {
        return;
    };
    let path = "config.claudeAccounts";
    let Some(list) = value.as_sequence() else {
        report.error(path, "expected a list of account ids");
        return;
    };
    if list.len() > MAX_CLAUDE_ACCOUNTS {
        report.error(path, format!("expected at most {MAX_CLAUDE_ACCOUNTS} accounts"));
    }
    let mut seen: Vec<&str> = Vec::new();
    for (i, item) in list.iter().enumerate() {
        let item_path = format!("{path}[{i}]");
        let Some(id) = item.as_str() else {
            report.error(&item_path, "expected an account id");
            continue;
        };
        if id.is_empty()
            || !id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            report.error(
                &item_path,
                "expected an account id of letters, digits, '-' or '_'",
            );
        } else if seen.contains(&id) {
            report.error(&item_path, format!("{id:?} is listed twice"));
        }
        seen.push(id);
    }
}

// The project's status badge, written by the app's status menu.
pub(super) fn validate_work_status(root: &Mapping, report: &mut Report) {
    let Some(value) = root.get(Value::String("work_status".into())) else {
        return;
    };
    let path = "config.work_status";
    let Some(map) = value.as_mapping() else {
        report.error(path, "expected a mapping");
        return;
    };
    validate_keys(
        map,
        &["state", "label", "emoji", "note", "since"],
        path,
        report,
    );
    for key in ["state", "label", "emoji", "note"] {
        validate_string_field(map, key, &format!("{path}.{key}"), report);
    }
    match string_at(map, "state") {
        None if !map.contains_key(Value::String("state".into())) => {
            report.error(&format!("{path}.state"), "required");
        }
        Some(state) if !WORK_STATES.contains(&state) => {
            report.error(
                &format!("{path}.state"),
                format!("expected one of: {}", WORK_STATES.join(", ")),
            );
        }
        Some("custom")
            if string_at(map, "label")
                .unwrap_or_default()
                .trim()
                .is_empty() =>
        {
            report.error(&format!("{path}.label"), "a custom status needs a label");
        }
        _ => {}
    }
    if let Some(since) = map.get(Value::String("since".into())) {
        if since.as_u64().is_none() {
            report.error(&format!("{path}.since"), "expected a non-negative integer");
        }
    }
}

// The shell the project's plain terminals open in (the app's shells.rs): a
// shell's name such as fish, pwsh or wsl, or its path. Services, actions and
// agents keep the login shell, so it only lives in the project's own file.
pub(super) fn validate_terminal(root: &Mapping, report: &mut Report) {
    let Some(value) = root.get(Value::String("terminal".into())) else {
        return;
    };
    let path = "config.terminal";
    let Some(map) = value.as_mapping() else {
        report.error(path, "expected a mapping such as { shell: fish }");
        return;
    };
    validate_keys(map, &["shell"], path, report);
    validate_string_field(map, "shell", &format!("{path}.shell"), report);
    if string_at(map, "shell").is_some_and(|shell| shell.trim().is_empty()) {
        report.error(&format!("{path}.shell"), "expected a shell's name or path");
    }
}

// The git-ignored files new worktrees copy or link from the project. The app
// refuses a path that would reach outside the project, so the check does too.
pub(super) fn validate_worktree_files(root: &Mapping, report: &mut Report) {
    let Some(value) = root.get(Value::String("worktreeFiles".into())) else {
        return;
    };
    let path = "config.worktreeFiles";
    let Some(map) = value.as_mapping() else {
        report.error(path, "expected a mapping with copy and link lists");
        return;
    };
    validate_keys(map, &["copy", "link"], path, report);
    for key in ["copy", "link"] {
        let at = format!("{path}.{key}");
        let files = validate_string_list(map.get(Value::String(key.into())), &at, report);
        for (index, file) in files.iter().enumerate() {
            let inside = !file.trim().is_empty()
                && Path::new(file)
                    .components()
                    .all(|c| matches!(c, Component::Normal(_)));
            if !inside {
                report.error(
                    &format!("{at}[{index}]"),
                    "expected a path inside the project",
                );
            }
        }
    }
}

// copyports.rs: `copyPorts` is true or the step between copies' ports, and
// `copySlot` is the number lpm gives each copy.
pub(super) fn validate_copy_ports(root: &Mapping, report: &mut Report) {
    if let Some(value) = root.get(Value::String("copyPorts".into())) {
        let off = value.as_bool() == Some(false);
        if !off && crate::copyports::step_of(Some(value)).is_none() {
            report.error(
                "config.copyPorts",
                "expected true, false, or a step from 1 to 65534",
            );
        }
    }
    if let Some(value) = root.get(Value::String("copySlot".into())) {
        if crate::copyports::slot_of(Some(value)).is_none() {
            report.error("config.copySlot", "expected a whole number from 1");
        }
    }
}

// copy_scripts.rs: the original's two commands, and the mark lpm leaves in a
// copy they stay out of.
pub(super) fn validate_copy_scripts(root: &Mapping, report: &mut Report) {
    for key in ["copySetup", "copyCleanup"] {
        validate_string_field(root, key, &format!("config.{key}"), report);
    }
    validate_bool_field(root, "copyScripts", "config", report);
    let is_copy = !string_at(root, "parent_name").unwrap_or_default().is_empty();
    if !is_copy && root.get(Value::String("copyScripts".into())).is_some() {
        report.error(
            "config.copyScripts",
            "only a copy can leave its original's scripts out; clear copySetup and copyCleanup instead",
        );
    }
}
