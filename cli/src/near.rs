//! A project name that matches nothing: which one was meant, and the command that
//! was typed with it put right.

use crate::config::{self, Ctx};
use crate::term;

/// More than this many equally near ones is no answer.
const MOST: usize = 2;

/// The names nearest to `query`, by file name or `name:` field: a letter or two
/// off, or missing a dash. None when there is none, or too many to choose from.
fn nearest(query: &str, names: &[(String, String)]) -> Vec<String> {
    let far = |to: &str| match (plain(query), plain(to)) {
        (a, b) if a.is_empty() || b.is_empty() => None,
        (a, b) if a == b => Some(0),
        _ => Some(edits(query, to)).filter(|edits| *edits <= allowed(query)),
    };
    let found: Vec<(usize, &String)> = names
        .iter()
        .filter_map(|(stem, name)| Some((far(stem).into_iter().chain(far(name)).min()?, stem)))
        .collect();
    let Some(best) = found.iter().map(|(edits, _)| *edits).min() else {
        return Vec::new();
    };
    let near: Vec<String> = found
        .into_iter()
        .filter(|(edits, _)| *edits == best)
        .map(|(_, stem)| stem.clone())
        .collect();
    if near.len() > MOST {
        Vec::new()
    } else {
        near
    }
}

fn plain(name: &str) -> String {
    name.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

/// In a short name two letters are most of it.
fn allowed(query: &str) -> usize {
    match query.chars().count() {
        0..=2 => 0,
        3..=4 => 1,
        _ => 2,
    }
}

/// How many letters to add, drop, change or swap to get from one to the other.
fn edits(from: &str, to: &str) -> usize {
    let (a, b): (Vec<char>, Vec<char>) = (from.chars().collect(), to.chars().collect());
    let mut rows = vec![vec![0; b.len() + 1]; a.len() + 1];
    for (i, row) in rows.iter_mut().enumerate() {
        row[0] = i;
    }
    rows[0] = (0..=b.len()).collect();
    for i in 1..=a.len() {
        for j in 1..=b.len() {
            let same = usize::from(a[i - 1] != b[j - 1]);
            let mut best = (rows[i - 1][j] + 1)
                .min(rows[i][j - 1] + 1)
                .min(rows[i - 1][j - 1] + same);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                best = best.min(rows[i - 2][j - 2] + 1);
            }
            rows[i][j] = best;
        }
    }
    rows[a.len()][b.len()]
}

/// What to say for a `query` no project matches: the one meant and the command
/// for it, or None when nothing is near.
pub fn suggestion(ctx: &Ctx, query: &str) -> Option<String> {
    let names: Vec<(String, String)> = config::project_names(ctx)
        .into_iter()
        .map(|stem| {
            let name = config::name_field(ctx, &stem);
            (stem, name)
        })
        .collect();
    let near = nearest(query, &names);
    if near.is_empty() {
        return None;
    }
    let typed: Vec<String> = std::env::args_os()
        .skip(1)
        .map(|arg| arg.to_string_lossy().into_owned())
        .collect();
    let style = term::stderr_style();
    let shown: Vec<String> = near.iter().map(|name| style.bold(name)).collect();
    let mut said = format!("Did you mean {}?", shown.join(" or "));
    for name in &near {
        if let Some(command) = corrected(&typed, query, name) {
            said.push_str(&format!("\n  {command}"));
        }
    }
    Some(said)
}

/// The command in `typed` with the project `query` replaced by `name`.
fn corrected(typed: &[String], query: &str, name: &str) -> Option<String> {
    let mut args = typed.to_vec();
    let flag = |arg: &String| matches!(arg.as_str(), "-p" | "--project" | "--projects");
    let after = (1..args.len()).find(|at| flag(&args[at - 1]) && args[*at] == query);
    let joined = ["--project=", "-p"].iter().find_map(|flag| {
        let whole = format!("{flag}{query}");
        Some((
            args.iter().position(|arg| *arg == whole)?,
            format!("{flag}{name}"),
        ))
    });
    let (at, right) = after
        .map(|at| (at, name.to_string()))
        .or(joined)
        .or_else(|| {
            Some((
                (1..args.len()).find(|at| args[*at] == query)?,
                name.to_string(),
            ))
        })?;
    args[at] = right;
    let line: Vec<String> = args.iter().map(|arg| quoted(arg)).collect();
    let line = format!("lpm {}", line.join(" "));
    (!line.contains(['\n', '\r'])).then_some(line)
}

/// `arg` as a shell takes it back.
pub fn quoted(arg: &str) -> String {
    let safe = |c: char| c.is_alphanumeric() || "_@%+=:,./-".contains(c);
    if !arg.is_empty() && arg.chars().all(safe) {
        return arg.to_string();
    }
    format!("'{}'", arg.replace('\'', r"'\''"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn near(query: &str) -> Vec<String> {
        let names = [
            ("auth-service", ""),
            ("docs-site", ""),
            ("saas-app", ""),
            ("saas-app-Qm2TxL", ""),
            ("saas-app-k3F9ab", ""),
            ("api", ""),
            ("web-x1", "shop"),
        ];
        nearest(query, &names.map(|(stem, name)| (stem.into(), name.into())))
    }

    #[test]
    fn a_letter_or_two_off_or_a_missing_dash_is_the_name_meant() {
        assert_eq!(near("sas-app"), ["saas-app"]);
        assert_eq!(near("docsite"), ["docs-site"]);
        assert_eq!(near("docs_site"), ["docs-site"]);
        assert_eq!(near("DocsSite"), ["docs-site"]);
        assert_eq!(near("auht-service"), ["auth-service"]);
        assert_eq!(near("saas-app-k3F9ba"), ["saas-app-k3F9ab"]);
        assert_eq!(near("shpo"), ["web-x1"], "by its name: field");
    }

    #[test]
    fn nothing_close_suggests_nothing() {
        for query in ["zzz", "backend", "a", "apx-gateway", "---"] {
            assert!(near(query).is_empty(), "{query}");
        }
        let many: Vec<(String, String)> = ["app-1", "app-2", "app-3"]
            .map(|n| (n.into(), String::new()))
            .to_vec();
        assert!(nearest("app-4", &many).is_empty());
        assert_eq!(nearest("app-4", &many[..2]), ["app-1", "app-2"]);
    }

    fn fixed(line: &[&str], query: &str) -> Option<String> {
        let typed: Vec<String> = line.iter().map(|arg| arg.to_string()).collect();
        corrected(&typed, query, "docs-site")
    }

    #[test]
    fn the_command_keeps_its_other_arguments() {
        assert_eq!(
            fixed(&["logs", "web", "-n", "50", "-p", "docsite"], "docsite").unwrap(),
            "lpm logs web -n 50 -p docs-site"
        );
        assert_eq!(
            fixed(&["start", "docsite"], "docsite").unwrap(),
            "lpm start docs-site"
        );
        assert_eq!(
            fixed(&["service", "web", "stop", "--project=web"], "web").unwrap(),
            "lpm service web stop --project=docs-site"
        );
        assert_eq!(
            fixed(&["run", "web", "-p", "web"], "web").unwrap(),
            "lpm run web -p docs-site"
        );
        assert_eq!(
            fixed(&["todo", "add", "Don't stop", "-p", "docsite"], "docsite").unwrap(),
            r"lpm todo add 'Don'\''t stop' -p docs-site"
        );
        assert_eq!(fixed(&["list"], "docsite"), None);
    }
}
