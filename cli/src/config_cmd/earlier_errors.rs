//! Errors a config had before an edit don't refuse the edit, as in the app
//! (`refuse_new_problems` in its config/check.rs): they are warned about, and
//! only the ones the edit brings refuse it. An error about a value the edit
//! changes is the edit's own, whatever stood there before.

use super::{
    effective_report, lasting, partition_new_errors, source_report, ConfigKind, Report, Value,
};
use crate::config::{self, Ctx};
use std::path::Path;

/// A config file as it stands, beside a candidate for it.
pub(super) struct Earlier {
    current: Value,
    candidate: Value,
    /// What is wrong in the file by itself.
    pub(super) in_file: Vec<String>,
}

impl Earlier {
    pub(super) fn of(ctx: &Ctx, path: &Path, kind: ConfigKind, candidate: &str) -> Self {
        let parse = |text: &str| serde_norway::from_str::<Value>(text).unwrap_or_default();
        let current = std::fs::read_to_string(path).unwrap_or_default();
        Earlier {
            in_file: source_report(ctx, path, kind, &current).errors,
            current: parse(&current),
            candidate: parse(candidate),
        }
    }

    /// What is wrong in `project` with the file as it stands. One lpm couldn't
    /// read left no trace there, so what the file shows by itself counts too.
    pub(super) fn in_project(&self, ctx: &Ctx, project: &str) -> Vec<String> {
        let mut errors = config::resolve_project(ctx, project)
            .map_or_else(|_| Vec::new(), |p| effective_report(&p).errors);
        for error in &self.in_file {
            if !errors.iter().any(|e| lasting(e) == lasting(error)) {
                errors.push(error.clone());
            }
        }
        errors
    }

    /// `report` on the candidate, with the errors of `before` the edit left as
    /// they were turned into warnings. A file that isn't a map of settings keeps
    /// its own: there is nothing in it to apply.
    pub(super) fn set_aside(&self, before: &[String], report: Report) -> Report {
        if !self.candidate.is_mapping() {
            return report;
        }
        let (known, mut errors) = partition_new_errors(before, report.errors);
        let (left, touched): (Vec<_>, Vec<_>) = known.into_iter().partition(|e| self.left(e));
        errors.extend(touched);
        let mut warnings = report.warnings;
        warnings.extend(
            left.into_iter()
                .map(|error| format!("{error} (there before this change)")),
        );
        Report { errors, warnings }
    }

    /// Whether the edit left what `error` is about as it was. A whole section, or
    /// the file, holds more than that: there the error's own words decide.
    fn left(&self, error: &str) -> bool {
        let path = error.split_once(": ").map_or(error, |(path, _)| path);
        let Some(path) = path.strip_prefix("config.") else {
            return true;
        };
        let (was, is) = (at(&self.current, path), at(&self.candidate, path));
        let section = |found: &[&Value]| found.iter().any(|v| v.is_mapping());
        let top = self.candidate.get(path).is_some();
        (top && section(&was) && section(&is)) || was == is
    }
}

/// What `value` holds at `path`, such as `services.web.port` or `extends[1]`:
/// more than one when names with dots in them make it read two ways.
fn at<'a>(value: &'a Value, path: &str) -> Vec<&'a Value> {
    let path = path.strip_prefix('.').unwrap_or(path);
    if path.is_empty() {
        return vec![value];
    }
    match value {
        Value::Mapping(entries) => entries
            .iter()
            .filter_map(|(key, value)| Some((path.strip_prefix(key.as_str()?)?, value)))
            .filter(|(rest, _)| rest.is_empty() || rest.starts_with(['.', '[']))
            .flat_map(|(rest, value)| at(value, rest))
            .collect(),
        Value::Sequence(items) => path
            .strip_prefix('[')
            .and_then(|path| path.split_once(']'))
            .and_then(|(index, rest)| Some((items.get(index.parse::<usize>().ok()?)?, rest)))
            .map_or_else(Vec::new, |(item, rest)| at(item, rest)),
        _ => Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::super::{validate_candidate, ConfigLayer, ConfigTarget};
    use super::*;

    /// A project with an About and two errors of its own: a field nothing knows,
    /// and an action in a folder that is gone.
    const BEFORE: &str = "about: Cart totals\nservices:\n  web: run-web\nlable: x\n\
        actions:\n  old:\n    cmd: make\n    cwd: gone\n";

    fn apply(before: &str, candidate: &str) -> Report {
        apply_to(ConfigLayer::Project, "", before, candidate)
    }

    /// `candidate` over `before` in the `layer`'s file, of a project whose own
    /// file holds `project` when that is another one.
    fn apply_to(layer: ConfigLayer, project: &str, before: &str, candidate: &str) -> Report {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        let root = format!("root: {}\n", dir.path().display());
        let own = ctx.project_path("web");
        std::fs::write(&own, format!("{root}{project}")).unwrap();
        let (path, root) = match layer {
            ConfigLayer::Project => (own, root.as_str()),
            ConfigLayer::Repo => (dir.path().join(".lpm.yml"), ""),
            _ => (ctx.global_path(), ""),
        };
        std::fs::write(&path, format!("{root}{before}")).unwrap();
        let target = ConfigTarget {
            layer,
            project: "web".into(),
            template: String::new(),
        };
        validate_candidate(&ctx, &target, &path, &format!("{root}{candidate}"))
    }

    #[test]
    fn an_unrelated_edit_goes_through_with_the_old_errors_as_warnings() {
        let report = apply(BEFORE, &format!("label: Shop\n{BEFORE}"));
        assert!(report.errors.is_empty(), "{:?}", report.errors);
        for old in ["config.lable:", "config.actions.old.cwd:"] {
            let said: Vec<_> = report.warnings.iter().filter(|w| w.starts_with(old)).collect();
            assert_eq!(said.len(), 1, "{old} {:?}", report.warnings);
            assert!(said[0].ends_with("(there before this change)"), "{said:?}");
        }
    }

    #[test]
    fn an_error_the_edit_brings_still_refuses_it() {
        let report = apply(BEFORE, &format!("colour: red\n{BEFORE}"));
        assert_eq!(report.errors, ["config.colour: unknown field"]);
        let deeper = apply(BEFORE, &format!("{BEFORE}  new:\n    cmd: make\n    cwd: lost\n"));
        assert_eq!(deeper.errors.len(), 1, "{:?}", deeper.errors);
        assert!(deeper.errors[0].starts_with("config.actions.new.cwd:"));
    }

    #[test]
    fn what_is_not_a_config_is_refused_even_over_the_same() {
        for broken in ["a: [\n", "- a\n"] {
            let dir = tempfile::tempdir().unwrap();
            let ctx = Ctx {
                lpm_dir: dir.path().to_path_buf(),
                socket_override: None,
            };
            let path = ctx.global_path();
            std::fs::write(&path, broken).unwrap();
            let target = ConfigTarget {
                layer: ConfigLayer::Global,
                project: String::new(),
                template: String::new(),
            };
            let report = validate_candidate(&ctx, &target, &path, broken);
            assert!(!report.errors.is_empty(), "{broken}");
        }
    }

    #[test]
    fn an_about_is_text() {
        let clean = "about: |\n  Cart totals\n  Ticket: x\nservices:\n  web: run-web\n";
        let report = apply(clean, clean);
        assert!(report.errors.is_empty() && report.warnings.is_empty());
        let list = apply(clean, "about: [a]\nservices:\n  web: run-web\n");
        assert_eq!(list.errors.len(), 1, "{:?}", list.errors);
        assert!(list.errors[0].starts_with("config.about:"));
    }

    #[test]
    fn a_value_the_edit_makes_wrong_in_another_way_is_its_own_error() {
        let port = |port: &str| format!("services:\n  web:\n    cmd: run\n    port: {port}\n");
        let report = apply(&port("70000"), &port("80000"));
        assert_eq!(report.errors.len(), 1, "{:?}", report.warnings);
        assert!(report.errors[0].starts_with("config.services.web.port:"));
        let label = apply(&port("70000"), &format!("label: Shop\n{}", port("70000")));
        assert!(label.errors.is_empty(), "{:?}", label.errors);
    }

    /// `web` keeps the project from loading; `old` is wrong too, but doesn't.
    const STUCK: &str = "services:\n  web:\n    cmd: run\n    port: abc\n\
        actions:\n  old:\n    cmd: make\n    cwd: gone\n";

    #[test]
    fn a_project_that_does_not_load_is_put_right_first() {
        let also = STUCK.replace("actions:", "  api:\n    cmd: x\n    dependsOn: [nope]\nactions:");
        for edit in [also, format!("label: Shop\n{STUCK}")] {
            let report = apply(STUCK, &edit);
            let says = |path: &str| report.errors.iter().any(|e| e.starts_with(path));
            assert!(says("config.services.web.port:"), "{:?}", report.errors);
            assert!(report.warnings.is_empty(), "{:?}", report.warnings);
        }
        let fixed = apply(STUCK, &STUCK.replace("abc", "3000"));
        assert!(fixed.errors.is_empty(), "{:?}", fixed.errors);
        assert_eq!(fixed.warnings.len(), 1, "{:?}", fixed.warnings);
        assert!(fixed.warnings[0].starts_with("config.actions.old.cwd:"));
    }

    /// lpm takes a repo or global file it can't read as missing, so an edit saved
    /// to one would do nothing.
    #[test]
    fn a_shared_file_lpm_cannot_read_is_put_right_first() {
        let own = "actions:\n  old:\n    cmd: make\n    cwd: gone\n";
        let repo = "services:\n  db:\n    cmd: run-db\n    port: \"5432\"\n";
        let more = format!("{repo}  api: run-api\n");
        let report = apply_to(ConfigLayer::Repo, own, repo, &more);
        assert!(report.errors.iter().any(|e| e.starts_with("config: ")), "{:?}", report.errors);
        let fixed = apply_to(ConfigLayer::Repo, own, repo, &more.replace('"', ""));
        assert!(fixed.errors.is_empty(), "{:?}", fixed.errors);

        // A malformed action drops only itself, so the rest of its file still counts.
        let malformed = "actions:\n  one:\n    cmd: x\n    port: {q: 1}\n";
        for (layer, fine) in [
            (ConfigLayer::Global, format!("{malformed}  two: echo y\n")),
            (ConfigLayer::Project, format!("label: Shop\n{malformed}")),
        ] {
            let report = apply_to(layer, "", malformed, &fine);
            assert!(report.errors.is_empty(), "{:?}", report.errors);
            let kept = |w: &String| w.starts_with("config.actions.one.port:");
            assert!(report.warnings.iter().any(kept), "{:?}", report.warnings);
        }
        let more = format!("{malformed}  two:\n    cmd: y\n    cwd: gone\n");
        let report = apply_to(ConfigLayer::Global, "", malformed, &more);
        assert_eq!(report.errors.len(), 1, "{:?}", report.errors);
        assert!(report.errors[0].contains("config.actions.two.cwd:"), "{:?}", report.errors);

        let label = format!("lable: x\n{repo}").replace('"', "");
        let report = apply_to(ConfigLayer::Repo, "", &label, &format!("{label}  api: run\n"));
        assert!(report.errors.is_empty(), "{:?}", report.errors);
    }

    #[test]
    fn a_cycle_is_new_when_one_of_its_dependencies_is() {
        let needs = |a: &str, b: &str, c: &str| {
            let one = |name, on: &str| format!("  {name}:\n    cmd: run\n    dependsOn: [{on}]\n");
            format!("services:\n{}{}{}", one("a", a), one("b", b), one("c", c))
        };
        let fine = apply(&needs("c", "c", "b"), &needs("", "c", "b"));
        assert!(fine.errors.is_empty(), "{:?}", fine.errors);
        let more = apply(&needs("b, c", "a", ""), &needs("b, c", "a", "b"));
        assert!(!more.errors.is_empty(), "{:?}", more.warnings);
    }

    #[test]
    fn mending_one_of_several_service_errors_goes_through() {
        let ports = |a, b, c| {
            let one = |name, port| format!("  {name}:\n    cmd: run\n    port: {port}\n");
            format!("services:\n{}{}{}", one("a", a), one("b", b), one("c", c))
        };
        let shared = ports(3000, 3000, 3000);
        for mended in [ports(3001, 3000, 3000), ports(3000, 3001, 3000), ports(3000, 3000, 3001)] {
            let report = apply(&shared, &mended);
            assert!(report.errors.is_empty(), "{:?}", report.errors);
            assert_eq!(report.warnings.len(), 1, "{:?}", report.warnings);
        }
        let worse = apply(&ports(3000, 3000, 3001), &shared);
        assert_eq!(worse.errors.len(), 1, "{:?}", worse.errors);

        let needs = |a: &str| {
            let one = |name, dep: &str| format!("  {name}:\n    cmd: run\n    dependsOn: [{dep}]\n");
            format!("services:\n{}{}{}{}", one("a", a), one("b", "a"), one("c", "d"), one("d", "c"))
        };
        let report = apply(&needs("b"), &needs(""));
        assert!(report.errors.is_empty(), "{:?}", report.errors);
        assert!(report.warnings.iter().any(|w| w.contains("c -> d -> c")));
    }

    #[test]
    fn a_path_finds_its_value_through_lists_and_dotted_names() {
        let value: Value =
            serde_norway::from_str("a.b:\n  c: [x, {d: 1}]\na:\n  b: {c: 2}\n").unwrap();
        assert_eq!(at(&value, "a.b.c[1].d"), [&Value::from(1)]);
        assert_eq!(at(&value, "a.b.c").len(), 2);
        assert!(at(&value, "a.x").is_empty() && at(&value, "a.b.c[7]").is_empty());
    }
}
