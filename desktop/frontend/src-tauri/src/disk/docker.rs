//! What Docker keeps from earlier builds, so the next one is faster. Docker's own
//! command deletes it and leaves images, containers and volumes, databases
//! included: all of it for someone who picks it, and only what no build used for a
//! while when lpm cleans up by itself. Only a Docker that already runs on this
//! computer is asked, never one it's set to use on a server. On Windows its disk
//! doesn't shrink again.
use super::auto::UNUSED_DAYS;
use super::tools::{output_within, ToolError};
use super::{unix, Aged, Group, Item, Look, Place, DAY};
use crate::ttl_cache::TtlCache;
use crate::{osproc, sys};
use serde_json::Value;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

pub(super) const PLACE: &str = "docker";
const SOON: Duration = Duration::from_secs(20);
const LONG: Duration = Duration::from_secs(120);
const QUICK: Duration = Duration::from_secs(5);

fn docker(args: &[&str], patience: Duration) -> Result<String, ToolError> {
    let mut ask = osproc::command("docker");
    ask.args(args);
    output_within(ask, patience)
}

/// Where the Docker it's set to use listens.
fn endpoint() -> Option<String> {
    let set = std::env::var("DOCKER_HOST").ok().filter(|v| !v.is_empty());
    set.or_else(|| {
        let format = "{{.Endpoints.docker.Host}}";
        let said = docker(&["context", "inspect", "--format", format], SOON).ok()?;
        Some(said.trim().to_string())
    })
}

/// The socket of one on this computer; none for `ssh://` or `tcp://`.
fn socket(endpoint: &str) -> Option<&Path> {
    endpoint.strip_prefix("unix://").map(Path::new)
}

fn is_here() -> bool {
    !cfg!(windows)
        && sys::which("docker")
        && endpoint().is_some_and(|e| socket(&e).is_some_and(|socket| socket.exists()))
}

pub(super) fn places() -> Vec<Place> {
    let place = || Place::new(PLACE, "Docker");
    is_here().then(place).into_iter().collect()
}

/// One step of an earlier build.
#[derive(Debug, PartialEq)]
struct Record {
    id: String,
    /// What it was built on.
    parents: Vec<String>,
    bytes: u64,
    used: Option<SystemTime>,
    /// Deleting it frees what it takes: no build or image needs it.
    is_free: bool,
}

fn records() -> Result<Option<Vec<Record>>, String> {
    let format = "{{json .BuildCache}}";
    match docker(&["system", "df", "-v", "--format", format], LONG) {
        Ok(said) => Ok(records_in(&said)),
        Err(why @ ToolError::Silent(_)) => Err(why.into()),
        Err(_) => Ok(None),
    }
}

/// None from a Docker that doesn't say this much.
fn records_in(said: &str) -> Option<Vec<Record>> {
    let all: Vec<Value> = serde_json::from_str(said.trim()).ok()?;
    let read = |record: &Value| {
        let text = |key: &str| record[key].as_str();
        let used = text("LastUsedAt").filter(|at| !at.is_empty());
        Some(Record {
            id: text("ID")?.into(),
            parents: text("Parent")
                .into_iter()
                .flat_map(|ids| ids.split(", "))
                .filter(|id| !id.is_empty())
                .map(str::to_string)
                .collect(),
            bytes: size(text("Size")?)?,
            used: time(used.or_else(|| text("CreatedAt"))?),
            is_free: text("InUse")? == "false" && text("Shared")? == "false",
        })
    };
    all.iter().map(read).collect()
}

/// "2026-12-26 08:18:44.048624045 +0000 UTC"
fn time(said: &str) -> Option<SystemTime> {
    let said: Vec<&str> = said.split_whitespace().take(3).collect();
    chrono::DateTime::parse_from_str(&said.join(" "), "%Y-%m-%d %H:%M:%S%.f %z")
        .ok()
        .map(SystemTime::from)
}

/// What goes when Docker deletes only what no build used since `since`. It keeps
/// an old step, too, when a newer one was built on it.
fn unused_since(records: &[Record], since: SystemTime) -> u64 {
    let is_new = |record: &&Record| record.used.is_none_or(|used| used >= since);
    let mut stays: HashSet<&str> = HashSet::new();
    let mut left: Vec<&Record> = records.iter().filter(is_new).collect();
    while let Some(record) = left.pop() {
        if stays.insert(&record.id) {
            let is_parent = |one: &&Record| record.parents.contains(&one.id);
            left.extend(records.iter().filter(is_parent));
        }
    }
    let goes = |record: &&Record| record.is_free && !stays.contains(record.id.as_str());
    records.iter().filter(goes).map(|record| record.bytes).sum()
}

fn item(records: &[Record], now: SystemTime) -> Item {
    let aged = |days: &u64| Aged {
        days: *days,
        bytes: unused_since(records, now - Duration::from_secs(days * DAY.as_secs())),
    };
    let free = || records.iter().filter(|record| record.is_free);
    Item {
        used_at: free().filter_map(|record| record.used).max().and_then(unix),
        aged: UNUSED_DAYS.iter().map(aged).collect(),
        ..whole(free().map(|record| record.bytes).sum())
    }
}

/// Whether one runs on this computer, and not in a machine kept under one of
/// `machines`.
pub(super) fn is_running_outside(machines: &[PathBuf]) -> bool {
    if !sys::which("docker") {
        return false;
    }
    let is_outside = endpoint().is_some_and(|endpoint| match socket(&endpoint) {
        Some(at) => dunce::canonicalize(at)
            .is_ok_and(|at| !machines.iter().any(|m| dunce::canonicalize(m).is_ok_and(|m| at.starts_with(m)))),
        // Docker Desktop on Windows.
        None => endpoint.starts_with("npipe:////./pipe/"),
    });
    is_outside && docker(&["version", "--format", "{{.Server.Version}}"], QUICK).is_ok()
}

/// What it last said of what it keeps, so the line and its parts are of one answer.
static STORED: TtlCache<(), Vec<(&'static str, u64)>> = TtlCache::new(Duration::from_secs(60));

/// What its images, volumes and containers take, as `docker system df` says.
pub(super) fn stored() -> Result<Vec<(&'static str, u64)>, String> {
    STORED.try_get_or((), || {
        let said = docker(&["system", "df", "--format", "{{json .}}"], LONG)?;
        Ok(stored_in(&said))
    })
}

fn stored_in(said: &str) -> Vec<(&'static str, u64)> {
    let lines: Vec<Value> = said.lines().filter_map(|l| serde_json::from_str(l).ok()).collect();
    let kinds = [("Images", "images"), ("Local Volumes", "volumes"), ("Containers", "containers")];
    let of = |kind: &str| {
        let line = lines.iter().find(|line| line["Type"] == kind)?;
        size(line["Size"].as_str()?).filter(|bytes| *bytes > 0)
    };
    kinds.iter().filter_map(|(kind, name)| Some((*name, of(kind)?))).collect()
}

fn whole(bytes: u64) -> Item {
    Item::new(PLACE.into(), Group::Docker, "Docker build cache", bytes)
}

fn reclaimable() -> Result<u64, ToolError> {
    let said = docker(&["system", "df", "--format", "{{json .}}"], LONG)?;
    Ok(build_cache(&said))
}

/// The build cache's line of `docker system df`, and what of it nothing uses.
fn build_cache(said: &str) -> u64 {
    said.lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .find(|line| line["Type"] == "Build Cache")
        .and_then(|line| size(line["Reclaimable"].as_str()?))
        .unwrap_or(0)
}

/// "11.2GB" or "512MB (40%)", as Docker writes a size.
fn size(said: &str) -> Option<u64> {
    let said = said.split_whitespace().next()?;
    let digits = said.find(|c: char| c.is_ascii_alphabetic())?;
    let (number, unit) = said.split_at(digits);
    let times = match unit {
        "B" => 1.0,
        "kB" | "KB" => 1e3,
        "MB" => 1e6,
        "GB" => 1e9,
        "TB" => 1e12,
        _ => return None,
    };
    Some((number.parse::<f64>().ok()? * times) as u64)
}

pub(super) fn look() -> Result<Look, String> {
    if !is_here() {
        return Ok(Look::default());
    }
    if let Some(records) = records()? {
        return Ok(Look::of([item(&records, SystemTime::now())]));
    }
    match reclaimable() {
        Ok(bytes) => Ok(Look::of([whole(bytes)])),
        Err(why @ ToolError::Silent(_)) => Err(why.into()),
        // One that says it can't isn't running.
        Err(_) => Ok(Look::default()),
    }
}

pub(super) fn clean() -> Result<u64, String> {
    prune(None)
}

/// Deletes what no build used for so many days.
pub(super) fn clean_unused(days: u64) -> Result<u64, String> {
    prune(Some(format!("until={}h", days * 24)))
}

fn prune(filter: Option<String>) -> Result<u64, String> {
    if !is_here() {
        return Err("Docker isn't running here any more.".into());
    }
    let mut args = vec!["builder", "prune", "--all", "--force"];
    args.extend(filter.iter().flat_map(|filter| ["--filter", filter]));
    Ok(freed(&docker(&args, Duration::from_secs(15 * 60))?))
}

/// From its last line: "Total reclaimed space: 11.2GB", or "Total: 11.2GB".
fn freed(said: &str) -> u64 {
    said.lines()
        .rev()
        .filter_map(|line| line.strip_prefix("Total")?.rsplit_once(':'))
        .find_map(|(_, size_said)| size(size_said))
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_the_build_cache_could_free() {
        let said = r#"{"Active":"2","Reclaimable":"3.1GB (80%)","Size":"3.9GB","TotalCount":"9","Type":"Images"}
{"Active":"0","Reclaimable":"0B","Size":"0B","TotalCount":"0","Type":"Local Volumes"}
{"Active":"0","Reclaimable":"11.2GB","Size":"12GB","TotalCount":"140","Type":"Build Cache"}"#;
        assert_eq!(build_cache(said), 11_200_000_000);
        assert_eq!(build_cache("Cannot connect to the Docker daemon"), 0);
        assert_eq!(stored_in(said), [("images", 3_900_000_000)]);
    }

    #[test]
    fn says_what_images_volumes_and_containers_take() {
        let said = r#"{"Active":"2","Reclaimable":"3.1GB (80%)","Size":"24.1GB","TotalCount":"9","Type":"Images"}
{"Active":"3","Reclaimable":"0B (0%)","Size":"1.3GB","TotalCount":"3","Type":"Containers"}
{"Active":"0","Reclaimable":"0B","Size":"12.6GB","TotalCount":"4","Type":"Local Volumes"}
{"Active":"0","Reclaimable":"11.2GB","Size":"12GB","TotalCount":"140","Type":"Build Cache"}"#;
        let gb = 1_000_000_000;
        assert_eq!(
            stored_in(said),
            [("images", 24_100_000_000), ("volumes", 12_600_000_000), ("containers", 13 * gb / 10)]
        );
        assert!(stored_in("Cannot connect to the Docker daemon").is_empty());
    }

    /// As Docker 29 wrote it, with two builds on the same image.
    const SAID: &str = r#"[
        {"CacheType":"regular","CreatedAt":"2026-12-26 08:18:42.9 +0000 UTC","ID":"two","InUse":"false","LastUsedAt":"2026-12-26 08:18:44.048624045 +0000 UTC","Parent":"one","Shared":"false","Size":"42MB"},
        {"CacheType":"regular","CreatedAt":"2026-12-26 08:18:42.6 +0000 UTC","ID":"one","InUse":"false","LastUsedAt":"2026-12-26 08:18:44.0 +0000 UTC","Parent":"base","Shared":"false","Size":"62.9MB"},
        {"CacheType":"regular","CreatedAt":"2026-12-26 08:18:41.7 +0000 UTC","ID":"base","InUse":"false","LastUsedAt":"2026-12-26 08:19:05.2 +0000 UTC","Parent":"","Shared":"false","Size":"6.22MB"},
        {"CacheType":"regular","CreatedAt":"2026-12-29 08:18:41.7 +0000 UTC","ID":"three","InUse":"false","LastUsedAt":"2026-12-29 08:18:41.7 +0000 UTC","Parent":"base","Shared":"false","Size":"83.9MB"},
        {"CacheType":"source.local","CreatedAt":"2026-12-20 08:18:41.7 +0000 UTC","ID":"image","InUse":"false","LastUsedAt":"","Parent":"","Shared":"true","Size":"500MB"}
    ]"#;

    #[test]
    fn says_how_much_no_build_used_for_a_while() {
        let records = records_in(SAID).unwrap();
        let day = |day: u32| time(&format!("2026-12-{day} 12:00:00 +0000 UTC")).unwrap();
        let mb = |bytes: u64| bytes as f64 / 1e6;
        assert_eq!(mb(unused_since(&records, day(25))), 0.0);
        // The newer build still needs the image both started from.
        assert_eq!(mb(unused_since(&records, day(28))), 104.9);
        assert_eq!(mb(unused_since(&records, day(30))), 195.02);

        let item = item(&records, day(30));
        assert_eq!(mb(item.bytes), 195.02);
        let aged: Vec<(u64, f64)> = item.aged.iter().map(|a| (a.days, mb(a.bytes))).collect();
        assert_eq!(aged, [(1, 195.02), (3, 104.9), (7, 0.0), (30, 0.0)]);
        assert_eq!(item.used_at, records[3].used.and_then(unix));
    }

    #[test]
    fn a_docker_that_does_not_say_when_gives_only_the_total() {
        assert_eq!(records_in("Cannot connect to the Docker daemon"), None);
        let without = r#"[{"ID":"a","Size":"1GB","InUse":"false","Shared":"false"}]"#;
        assert_eq!(records_in(without), None);
        assert_eq!(records_in("[]"), Some(Vec::new()));
    }

    #[test]
    fn reads_what_docker_freed() {
        assert_eq!(
            freed("ID\tRECLAIMABLE\nabc\ttrue\nTotal:\t512MB\n"),
            512_000_000
        );
        assert_eq!(freed("Total reclaimed space: 1.5GB\n"), 1_500_000_000);
        assert_eq!(freed("nothing"), 0);
    }

    #[test]
    fn a_docker_on_a_server_is_not_this_computers() {
        assert!(socket("ssh://me@server").is_none());
        assert!(socket("tcp://10.0.0.2:2376").is_none());
        assert_eq!(
            socket("unix:///var/run/docker.sock"),
            Some(Path::new("/var/run/docker.sock"))
        );
    }
}
