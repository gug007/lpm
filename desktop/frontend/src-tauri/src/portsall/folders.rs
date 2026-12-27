//! The folder a program outside lpm runs in, which tells one `node` from the
//! next. Read once per process: the Ports page asks again every few seconds.
use super::ListeningPort;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};

/// A process: its pid and when it started, as pids are used again.
type Key = (i64, i64);

static KNOWN: LazyLock<Mutex<HashMap<Key, String>>> = LazyLock::new(Default::default);

pub(super) fn add(rows: &mut [ListeningPort]) {
    let mut known = KNOWN.lock().unwrap();
    let home = dirs::home_dir().unwrap_or_default();
    fill(rows, &mut known, &home.to_string_lossy(), |pids| {
        crate::procinfo::cwds(pids)
    });
}

/// The same for a single program, as when it holds a port you want to start on.
pub(crate) fn folder_of(pid: i64) -> String {
    let home = dirs::home_dir().unwrap_or_default();
    crate::procinfo::cwds(&[pid as i32])
        .get(&(pid as i32))
        .map_or(String::new(), |f| label(f, &home.to_string_lossy()))
}

fn fill(
    rows: &mut [ListeningPort],
    known: &mut HashMap<Key, String>,
    home: &str,
    read: impl FnOnce(&[i32]) -> HashMap<i32, String>,
) {
    let outside = |row: &ListeningPort| row.project.is_empty() && !row.own && row.pid > 0;
    let key = |row: &ListeningPort| (row.pid, row.started_at);
    let mut asked: Vec<Key> = rows
        .iter()
        .filter(|row| outside(row) && !known.contains_key(&key(row)))
        .map(key)
        .collect();
    asked.sort_unstable();
    asked.dedup();
    if !asked.is_empty() {
        let pids: Vec<i32> = asked.iter().map(|&(pid, _)| pid as i32).collect();
        let found = read(&pids);
        for process in asked {
            let folder = found.get(&(process.0 as i32)).map(String::as_str);
            known.insert(process, folder.map_or(String::new(), |f| label(f, home)));
        }
    }
    known.retain(|process, _| rows.iter().any(|row| key(row) == *process));
    for row in rows.iter_mut().filter(|row| outside(row)) {
        row.folder = known.get(&key(row)).cloned().unwrap_or_default();
    }
}

/// `~/code/old-blog`, or nothing for a folder that says only that the system
/// started the program.
fn label(folder: &str, home: &str) -> String {
    const SYSTEM: [&str; 9] = [
        "/System/",
        "/Library/",
        "/usr/",
        "/var/lib/",
        "/var/db/",
        "/private/var/",
        "/run/",
        "/proc/",
        "~/Library/",
    ];
    let short = crate::agentmentions::place_path(folder, home);
    let within = format!("{short}/");
    if short == "/" || SYSTEM.iter().any(|root| within.starts_with(root)) {
        return String::new();
    }
    short
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(pid: i64, project: &str) -> ListeningPort {
        ListeningPort {
            pid,
            project: project.into(),
            started_at: 5,
            ..Default::default()
        }
    }

    #[test]
    fn only_a_program_outside_lpm_says_its_folder() {
        let mut rows = [row(1, ""), row(2, "shop"), row(3, "")];
        rows[2].own = true;
        fill(&mut rows, &mut HashMap::new(), "/Users/me", |pids| {
            assert_eq!(pids, [1]);
            HashMap::from([(1, "/Users/me/code/old-blog".to_string())])
        });
        assert_eq!(rows.map(|r| r.folder), ["~/code/old-blog", "", ""]);
    }

    #[test]
    fn a_process_is_read_once_until_it_is_gone() {
        let mut known = HashMap::new();
        let read = |_: &[i32]| HashMap::from([(1, "/srv/app".to_string())]);
        fill(&mut [row(1, "")], &mut known, "", read);
        let mut again = [row(1, "")];
        fill(&mut again, &mut known, "", |_| panic!("read again"));
        assert_eq!(again[0].folder, "/srv/app");

        // The same pid, started later, is another program.
        let mut reused = [row(1, "")];
        reused[0].started_at = 9;
        fill(&mut reused, &mut known, "", |_| {
            HashMap::from([(1, "/srv/new".to_string())])
        });
        assert_eq!(reused[0].folder, "/srv/new");
        assert_eq!(known.len(), 1);
    }

    #[test]
    fn system_folders_are_left_out() {
        for folder in [
            "/",
            "/usr/libexec",
            "/var/lib/redis",
            "/private/var/db",
            "/Users/me/Library/Containers/com.example/Data",
        ] {
            assert_eq!(label(folder, "/Users/me"), "", "{folder}");
        }
        assert_eq!(label("/Users/me", "/Users/me"), "~");
        assert_eq!(label("/var/www/app", "/home/me"), "/var/www/app");
    }
}
