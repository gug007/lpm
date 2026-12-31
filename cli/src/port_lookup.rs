//! `lpm ports 3000` and `lpm ports <name>`: who holds that port and how to free
//! it, or the ports of one project or service.

use crate::config::{self, Ctx};
use crate::error::{project_flag, resolve_or_infer, RunError};
use crate::near::quoted;
use crate::ports::{holder, line, num, text};
use crate::style::Style;
use crate::util::shorten_home;
use serde_json::{json, Value};

#[derive(Debug, PartialEq)]
pub enum Wanted {
    Port(u16),
    Name(String),
}

impl Wanted {
    pub fn parse(typed: &str) -> Result<Self, RunError> {
        let what = typed.trim().trim_start_matches(':');
        if what.is_empty() {
            return Err(RunError::NotFound(
                "say which port, as in `lpm ports 3000`".into(),
            ));
        }
        if !what.bytes().all(|b| b.is_ascii_digit()) {
            return Ok(Wanted::Name(what.to_string()));
        }
        match what.parse::<u16>() {
            Ok(port) if port > 0 => Ok(Wanted::Port(port)),
            _ => Err(RunError::NotFound(format!(
                "{what} isn't a port: they go from 1 to 65535"
            ))),
        }
    }

    /// Leaves in `value` only the ports asked about, and says so when there are
    /// none. A name that isn't anything's is an error.
    pub fn keep(&self, ctx: &Ctx, value: &mut Value) -> Result<Option<String>, RunError> {
        let rows = value["ports"].as_array().cloned().unwrap_or_default();
        let (kept, nothing) = match self {
            Wanted::Port(port) => (
                rows.into_iter()
                    .filter(|row| num(row, "port") == i64::from(*port))
                    .collect(),
                format!("nothing is listening on port {port}"),
            ),
            Wanted::Name(name) => {
                let mut what = name.clone();
                let mut kept = held_by(&rows, name);
                if kept.is_empty() && !is_service(ctx, name) {
                    // The start of a project's name stands for the whole of it.
                    what = resolve_or_infer(ctx, Some(name))?;
                    kept = held_by(&rows, &what);
                }
                (kept, format!("{what} isn't listening on any port"))
            }
        };
        let none = kept.is_empty();
        value["ports"] = json!(kept);
        Ok(none.then_some(nothing))
    }
}

/// The rows of the project or service `name`, else of anything else called that.
fn held_by(rows: &[Value], name: &str) -> Vec<Value> {
    let called = |keys: &[&str]| -> Vec<Value> {
        rows.iter()
            .filter(|row| {
                keys.iter()
                    .any(|key| text(row, key).eq_ignore_ascii_case(name))
            })
            .cloned()
            .collect()
    };
    let ours = called(&["project", "projectLabel", "service"]);
    if ours.is_empty() {
        called(&["terminal", "process"])
    } else {
        ours
    }
}

fn is_service(ctx: &Ctx, name: &str) -> bool {
    config::project_names(ctx).iter().any(|project| {
        config::resolve_project(ctx, project)
            .is_ok_and(|p| p.services.iter().any(|s| s.name.eq_ignore_ascii_case(name)))
    })
}

/// Each holder of the port with its process, its folder, and what frees it.
pub fn render(ctx: &Ctx, s: &Style, value: &Value, now: i64, computers: bool) -> String {
    let rows = value["ports"].as_array().cloned().unwrap_or_default();
    let shown: Vec<String> = rows
        .iter()
        .map(|row| {
            let here = matches!(text(row, "machine"), "" | "local");
            let project = text(row, "project");
            let known = (here && !project.is_empty())
                .then(|| config::resolve_project(ctx, project).ok())
                .flatten();
            let folder = match known {
                Some(p) => shorten_home(&p.display_root),
                None => text(row, "folder").to_string(),
            };
            let at = if here {
                project_flag(ctx, project)
            } else {
                String::new()
            };
            line(s, row, &holder(row), now, computers) + &about(s, row, &folder, here, &at)
        })
        .collect();
    shown.join("\n")
}

fn about(s: &Style, row: &Value, folder: &str, here: bool, at: &str) -> String {
    let process = match text(row, "process") {
        "" => "a process",
        process => process,
    };
    let mut held = format!("{process}, PID {}", num(row, "pid"));
    if !folder.is_empty() {
        held.push_str(&format!(", in {folder}"));
    }
    let mut o = format!("   {}\n", s.dim(&held));
    let (service, terminal) = (text(row, "service"), text(row, "terminal"));
    if !here || text(row, "project").is_empty() {
        return o;
    }
    if !service.is_empty() {
        o.push_str(&format!(
            "\n   Free it: lpm service {} stop{at}\n",
            quoted(service)
        ));
    } else if !terminal.is_empty() {
        o.push_str(&format!(
            "\n   It runs in a tab. Show it: lpm focus {}{at}\n",
            quoted(terminal)
        ));
    }
    o
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::start_set::tests::shop;

    const PLAIN: Style = Style { on: false };

    fn rows() -> Value {
        json!({ "ports": [
            { "port": 3000, "pid": 48210, "process": "node", "project": "shop", "service": "web",
              "startedAt": 1000, "machine": "local" },
            { "port": 4000, "pid": 48211, "process": "node", "project": "shop", "service": "api" },
            { "port": 5432, "pid": 812, "process": "postgres", "folder": "~/data" },
            { "port": 8080, "pid": 9, "process": "vite", "project": "shop", "terminal": "npm run dev" },
        ]})
    }

    fn ports(value: &Value) -> Vec<i64> {
        value["ports"]
            .as_array()
            .unwrap()
            .iter()
            .map(|row| num(row, "port"))
            .collect()
    }

    #[test]
    fn a_port_is_read_with_or_without_its_colon() {
        assert_eq!(Wanted::parse("3000").unwrap(), Wanted::Port(3000));
        assert_eq!(Wanted::parse(":3000").unwrap(), Wanted::Port(3000));
        assert_eq!(Wanted::parse("web").unwrap(), Wanted::Name("web".into()));
        for bad in ["", ":", "0", "70000"] {
            assert_eq!(Wanted::parse(bad).unwrap_err().code(), 2, "{bad:?}");
        }
    }

    #[test]
    fn only_what_was_asked_about_is_left() {
        let (_home, ctx, _) = shop();
        let left = |what: &str| {
            let mut value = rows();
            let nothing = Wanted::parse(what).unwrap().keep(&ctx, &mut value).unwrap();
            (ports(&value), nothing)
        };
        assert_eq!(left("3000"), (vec![3000], None));
        assert_eq!(left("api"), (vec![4000], None));
        assert_eq!(left("SHOP"), (vec![3000, 4000, 8080], None));
        assert_eq!(left("sho"), (vec![3000, 4000, 8080], None));
        assert_eq!(left("postgres"), (vec![5432], None));
        assert_eq!(left("300").1.unwrap(), "nothing is listening on port 300");
        let mut value = rows();
        let unknown = Wanted::Name("nope".into()).keep(&ctx, &mut value);
        assert_eq!(unknown.unwrap_err().code(), 2);
        let mut idle = json!({ "ports": [] });
        assert_eq!(
            Wanted::Name("sho".into()).keep(&ctx, &mut idle).unwrap(),
            Some("shop isn't listening on any port".into())
        );
    }

    #[test]
    fn a_holder_comes_with_its_process_its_folder_and_what_frees_it() {
        let value = rows();
        let of =
            |i: usize, folder: &str| about(&PLAIN, &value["ports"][i], folder, true, " -p shop");
        assert_eq!(
            of(0, "~/code/shop"),
            "   node, PID 48210, in ~/code/shop\n\n   Free it: lpm service web stop -p shop\n"
        );
        assert_eq!(of(2, "~/data"), "   postgres, PID 812, in ~/data\n");
        assert!(of(3, "").ends_with("Show it: lpm focus 'npm run dev' -p shop\n"));
        assert_eq!(
            about(&PLAIN, &value["ports"][0], "", false, ""),
            "   node, PID 48210\n"
        );
    }
}
