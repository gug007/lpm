// Which project a message counts toward under "This project": the original a
// duplicate was made from. An original and every copy of it, plain copy or Git
// worktree, read as one history, and a copy's prompts stay with its original
// after the copy is removed. Kept without any paired computer's marker, so a
// project's history also reads as one across computers.
use rusqlite::types::Value as SqlValue;
use rusqlite::{params, Connection};

use crate::message_history_machines::{raw_name, split_peer_name};

/// `given` is the original as the UI names it, which it knows for a paired
/// computer's projects too; without it the project's own config says.
pub(crate) fn original_of(project_name: &str, given: &str) -> String {
    resolve(
        project_name,
        given,
        crate::session_memory_scope::memory_owner,
    )
}

fn resolve(project_name: &str, given: &str, owner: impl Fn(&str) -> String) -> String {
    if !given.is_empty() {
        return raw_name(given).to_string();
    }
    match split_peer_name(project_name) {
        Some((_, raw)) => raw.to_string(),
        None => owner(project_name),
    }
}

/// The "This project" predicate, shared by the list query and the clear DELETE
/// so they can't drift. Pushes its bind param; "" for the "all" scope.
pub(crate) fn scope_clause(
    scope: &str,
    project_name: &str,
    given: &str,
    args: &mut Vec<SqlValue>,
) -> &'static str {
    if scope != "project" {
        return "";
    }
    args.push(original_of(project_name, given).into());
    " AND original_project = ?"
}

pub(crate) fn migrate(conn: &Connection) -> Result<(), String> {
    let _ = conn.execute_batch(
        "ALTER TABLE message_history ADD COLUMN original_project TEXT NOT NULL DEFAULT '';",
    );
    conn.execute_batch(
        "CREATE INDEX IF NOT EXISTS idx_mh_original ON message_history(original_project);
         DROP INDEX IF EXISTS idx_mh_project;",
    )
    .map_err(|e| e.to_string())?;
    backfill(conn, |name| original_of(name, ""))
}

/// Rows written before messages carried their original take it from each
/// project's config as it is now. A copy removed before then can't say, so its
/// rows stay under its own name.
fn backfill(conn: &Connection, original: impl Fn(&str) -> String) -> Result<(), String> {
    let names = {
        let mut stmt = conn
            .prepare(
                "SELECT DISTINCT project_name FROM message_history WHERE original_project = ''",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?
    };
    if names.is_empty() {
        return Ok(());
    }
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    for name in names {
        tx.execute(
            "UPDATE message_history SET original_project = ?1 \
             WHERE original_project = '' AND project_name = ?2",
            params![original(&name), name],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn owner(name: &str) -> String {
        match name {
            "web-ab12cd" | "web-ef34gh" => "web".into(),
            other => other.into(),
        }
    }

    #[test]
    fn a_copy_counts_toward_its_original() {
        assert_eq!(resolve("web-ab12cd", "", owner), "web");
        assert_eq!(resolve("web", "", owner), "web");
        assert_eq!(resolve("api", "", owner), "api");
    }

    #[test]
    fn the_ui_names_a_paired_computers_original_without_its_marker() {
        assert_eq!(
            resolve("peer-0a1b2c3d-web-ab12cd", "peer-0a1b2c3d-web", owner),
            "web"
        );
        assert_eq!(resolve("peer-0a1b2c3d-web-ab12cd", "", owner), "web-ab12cd");
        assert_eq!(resolve("peer-0a1b2c3d-web", "", owner), "web");
    }

    #[test]
    fn backfills_rows_written_before_originals_were_kept() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE message_history (seq INTEGER PRIMARY KEY, project_name TEXT NOT NULL);
             INSERT INTO message_history (project_name) VALUES
               ('web'), ('web-ab12cd'), ('peer-0a1b2c3d-web'), ('web-gone00'), ('api');",
        )
        .unwrap();
        let _ = conn.execute_batch(
            "ALTER TABLE message_history ADD COLUMN original_project TEXT NOT NULL DEFAULT '';",
        );
        backfill(&conn, |name| resolve(name, "", owner)).unwrap();
        let originals: Vec<(String, String)> = conn
            .prepare("SELECT project_name, original_project FROM message_history ORDER BY seq")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap()
            .map(Result::unwrap)
            .collect();
        let want = [
            ("web", "web"),
            ("web-ab12cd", "web"),
            ("peer-0a1b2c3d-web", "web"),
            ("web-gone00", "web-gone00"),
            ("api", "api"),
        ];
        assert_eq!(
            originals,
            want.map(|(a, b)| (a.to_string(), b.to_string())).to_vec()
        );
    }
}
