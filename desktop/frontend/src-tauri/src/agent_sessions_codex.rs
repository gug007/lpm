//! Reading codex's thread database: one indexed row per conversation, so a
//! project's page is a single query — scoped to its directory, ordered by
//! recency, searched in SQL. Column sets differ across codex versions, so every
//! optional column is probed before it appears in a statement.
use crate::agent_session_titles::{
    codex_state_databases, compact_fallback, compact_title, threads_columns,
};
use crate::agent_sessions::{escape_like, AgentSessionSummary, StorePage};
use crate::codex_accounts::CodexHome;
use rusqlite::{Connection, OpenFlags};
use std::collections::HashSet;
use std::path::Path;
use std::time::Duration;

/// The project's newest threads over every login folder in `homes`.
pub(crate) fn page(homes: &[CodexHome], cwd: &str, needle: &str, limit: usize) -> StorePage {
    let rows: Vec<_> = homes
        .iter()
        .flat_map(|home| of_home(home, cwd, needle, limit))
        .collect();
    // Each folder stops at the page size with no way to tell a full page from
    // an exhausted store.
    StorePage {
        more: rows.len() >= limit,
        rows,
    }
}

/// `summaries` of one login, each naming it.
pub(crate) fn of_home(
    home: &CodexHome,
    cwd: &str,
    needle: &str,
    limit: usize,
) -> Vec<AgentSessionSummary> {
    let mut rows = summaries(&home.dir, cwd, needle, limit);
    for row in &mut rows {
        row.account = Some(home.id.clone());
    }
    rows
}

/// Every resumable thread this project has, newest first.
pub(crate) fn summaries(
    home: &Path,
    cwd: &str,
    needle: &str,
    limit: usize,
) -> Vec<AgentSessionSummary> {
    for path in codex_state_databases(home) {
        let Ok(connection) = Connection::open_with_flags(
            &path,
            OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
        ) else {
            continue;
        };
        let _ = connection.busy_timeout(Duration::from_millis(200));
        let Ok(columns) = threads_columns(home, &path, &connection) else {
            continue;
        };
        if !columns.contains("id") || !columns.contains("cwd") {
            continue;
        }

        let has = |name: &str| columns.contains(name);
        let text = |name: &str| {
            if has(name) {
                format!("CAST({name} AS TEXT)")
            } else {
                "NULL".to_string()
            }
        };
        let recency = recency_sql(&columns);
        let lower = crate::agent_sessions_fold::lower_fn(&connection);

        let mut filters = vec![CWD_FILTER.to_string()];
        if has("archived") {
            filters.push("COALESCE(archived,0) = 0".into());
        }
        // `exec` threads are one-shot `codex exec` runs (lpm's own commit-message
        // and summary generators among them) and `{"subagent":…}` threads belong
        // to a parent conversation; neither is something to resume into. Older
        // schemas without the column keep everything. A plain `codex` that goes
        // through Codex's shared background server is saved as `vscode`, and
        // `codex resume` lists those along with the editor's own.
        if has("source") {
            filters.push("COALESCE(source,'cli') IN ('cli','vscode','')".into());
        }
        let base = filters.join(" AND ");

        let searchable = [
            "name",
            "title",
            "preview",
            "first_user_message",
            "git_branch",
        ]
        .iter()
        .filter(|name| has(name))
        .map(|name| format!("{lower}(COALESCE({name},'')) LIKE ?2 ESCAPE '\\'"))
        .collect::<Vec<_>>();
        let where_clause = if needle.is_empty() || searchable.is_empty() {
            base.clone()
        } else {
            format!("{base} AND ({})", searchable.join(" OR "))
        };

        let sql = format!(
            "SELECT CAST(id AS TEXT), {}, {}, {}, {}, {}, {recency} FROM threads \
             WHERE {where_clause} ORDER BY {recency} DESC LIMIT {limit}",
            text("name"),
            text("title"),
            text("preview"),
            text("first_user_message"),
            text("git_branch"),
        );
        let Ok(mut statement) = connection.prepare(&sql) else {
            continue;
        };
        let pattern = format!("%{}%", escape_like(needle));
        let cwd = query_cwd(cwd);
        let params: Vec<&dyn rusqlite::ToSql> = if needle.is_empty() || searchable.is_empty() {
            vec![&cwd]
        } else {
            vec![&cwd, &pattern]
        };
        let Ok(rows) = statement.query_map(params.as_slice(), |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, Option<String>>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, Option<String>>(5)?,
                row.get::<_, i64>(6)?,
            ))
        }) else {
            continue;
        };

        return rows
            .flatten()
            .filter(|row| crate::socketsrv::valid_session_id(&row.0))
            .map(
                |(id, name, title, preview, first_message, branch, updated_at)| {
                    AgentSessionSummary {
                        provider: "codex",
                        title: name.as_deref().and_then(compact_title),
                        preview: [preview, title, first_message]
                            .into_iter()
                            .flatten()
                            .find_map(|value| compact_fallback(&value)),
                        session_id: id,
                        updated_at,
                        git_branch: branch.filter(|b| !b.is_empty()),
                        account: None,
                    }
                },
            )
            .filter(|summary| summary.title.is_some() || summary.preview.is_some())
            .collect();
    }
    Vec::new()
}

/// Whichever timestamp this schema has, normalized to milliseconds.
fn recency_sql(columns: &HashSet<String>) -> String {
    let recency = ["updated_at_ms", "recency_at", "updated_at", "created_at"]
        .iter()
        .filter(|name| columns.contains(**name))
        .map(|name| {
            if name.ends_with("_ms") {
                format!("NULLIF({name},0)")
            } else {
                format!("NULLIF({name},0)*1000")
            }
        })
        .collect::<Vec<_>>();
    if recency.is_empty() {
        "0".to_string()
    } else {
        format!("COALESCE({},0)", recency.join(","))
    }
}

/// Every folder a person's Codex threads ran in, with the newest thread's time
/// in milliseconds. One-shot `codex exec` runs and subagent threads don't count.
pub(crate) fn recent_cwds(home: &Path) -> Vec<(String, i64)> {
    let mut out = Vec::new();
    for path in codex_state_databases(home) {
        let Ok(connection) = Connection::open_with_flags(
            &path,
            OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
        ) else {
            continue;
        };
        let _ = connection.busy_timeout(Duration::from_millis(200));
        let Ok(columns) = threads_columns(home, &path, &connection) else {
            continue;
        };
        if !columns.contains("cwd") {
            continue;
        }
        let filter = if columns.contains("source") {
            " WHERE COALESCE(source,'') <> 'exec' AND COALESCE(source,'') NOT LIKE '{%'"
        } else {
            ""
        };
        let sql = format!(
            "SELECT CAST(cwd AS TEXT), MAX({}) FROM threads{filter} GROUP BY cwd",
            recency_sql(&columns)
        );
        let Ok(mut statement) = connection.prepare(&sql) else {
            continue;
        };
        let Ok(rows) = statement.query_map([], |row| {
            Ok((
                row.get::<_, Option<String>>(0)?,
                row.get::<_, Option<i64>>(1)?,
            ))
        }) else {
            continue;
        };
        out.extend(
            rows.flatten()
                .filter_map(|(cwd, at)| Some((cwd.filter(|c| !c.is_empty())?, at.unwrap_or(0)))),
        );
    }
    out
}

/// Codex records a thread's cwd as its OS spelled it. On Windows the same
/// directory can reach lpm with the other separator or drive-letter case, so
/// the match there ignores both.
const CWD_FILTER: &str = if cfg!(windows) {
    WINDOWS_CWD_FILTER
} else {
    "cwd = ?1"
};
const WINDOWS_CWD_FILTER: &str = r"REPLACE(cwd,'/','\') = ?1 COLLATE NOCASE";

fn query_cwd(cwd: &str) -> String {
    if cfg!(windows) {
        windows_query_cwd(cwd)
    } else {
        cwd.to_string()
    }
}

fn windows_query_cwd(cwd: &str) -> String {
    cwd.trim_start_matches(r"\\?\").replace('/', r"\")
}

#[cfg(test)]
#[path = "agent_sessions_codex_tests.rs"]
mod tests;
